import type { DBHandle, Faculty } from "@grades/db"
import { getLogger } from "@grades/logger"
import { compareDesc, isFuture } from "date-fns"
import type { CourseRepository } from "../course/course-repository"
import { stripOrgUnitNameSuffix, type Department } from "../course/course-types"
import type {
  FeideGroupsRepository,
  FeideStudyProgramme,
  NTNUGroup,
  NTNUOrgUnitGroup,
} from "../feide/feide-groups-repository"
import { UserCourseEnrollmentStatusSchema } from "./user-enrollment-status-types"
import type { UserRepository } from "./user-repository"
import type { UserCourseEnrollmentStatus, UserStudyProgramme } from "./user-types"

const UserCourseEnrollmentStatusEnum = UserCourseEnrollmentStatusSchema.enum

export interface UserService {
  findCurrentUserStudyProgramme(handle: DBHandle, userId: string): Promise<UserStudyProgramme | null>
  findUserPrimaryDepartment(handle: DBHandle, userId: string): Promise<Department | null>
  findUserPrimaryFaculty(handle: DBHandle, userId: string): Promise<Faculty | null>
  syncFeideGroups(handle: DBHandle, userId: string, accessToken: string): Promise<void>
  syncUserPrimaryOrgUnit(handle: DBHandle, userId: string, orgUnits: NTNUOrgUnitGroup[]): Promise<void>
  syncUserCourses(handle: DBHandle, userId: string, courses: NTNUGroup[]): Promise<void>
  syncUserStudyProgrammes(handle: DBHandle, userId: string, programmes: FeideStudyProgramme[]): Promise<void>
}

export function getUserService(
  userRepository: UserRepository,
  feideGroupsRepository: FeideGroupsRepository,
  courseRepository: CourseRepository
): UserService {
  const logger = getLogger("user-service")

  return {
    async findCurrentUserStudyProgramme(handle, userId) {
      const userStudyProgrammes = await userRepository.findManyUserStudyProgrammes(handle, userId)
      const inProgressStudyProgrammes = userStudyProgrammes.filter(
        (userStudyProgramme) =>
          getMembershipStatus(userStudyProgramme.startDate, userStudyProgramme.endDate) ===
          UserCourseEnrollmentStatusEnum.IN_PROGRESS
      )

      inProgressStudyProgrammes.sort(compareInProgressUserStudyProgrammes)

      return inProgressStudyProgrammes.at(0) ?? null
    },
    async findUserPrimaryDepartment(handle, userId) {
      return await userRepository.findUserPrimaryDepartment(handle, userId)
    },
    async findUserPrimaryFaculty(handle, userId) {
      return await userRepository.findUserPrimaryFaculty(handle, userId)
    },
    async syncFeideGroups(handle, userId, accessToken) {
      const studentInformation = await feideGroupsRepository.findStudentInformation(accessToken)
      if (studentInformation === null) {
        logger.error("Failed to fetch student information for user %s: Feide Groups returned 401", userId)
        throw new Error("Failed to fetch student information")
      }

      await Promise.all([
        this.syncUserPrimaryOrgUnit(handle, userId, studentInformation.orgUnits),
        this.syncUserCourses(handle, userId, studentInformation.courses),
        this.syncUserStudyProgrammes(handle, userId, studentInformation.studyProgrammes),
      ])
    },

    async syncUserPrimaryOrgUnit(handle, userId, orgUnits) {
      const departments = await courseRepository.findManyDepartments(handle)
      const faculties = await courseRepository.findManyFaculties(handle)

      const primaryOrgUnits = orgUnits.filter((orgUnit) => orgUnit.isPrimaryOrgUnit)
      if (primaryOrgUnits.length > 1) {
        logger.warn(
          "Multiple primary organizational units found for user %s: %s",
          userId,
          primaryOrgUnits.map((orgUnit) => orgUnit.name).join(", ")
        )
      }

      // TODO: Maybe we should store all org units
      const primaryOrgUnit = primaryOrgUnits.at(0)
      if (primaryOrgUnit === undefined) {
        return
      }

      // Feide department ids doesn't match the department ids from DBH which is what we store in the database, so we need to match on the displayName
      const primaryDepartments = departments
        .filter(
          (department) =>
            areOrgUnitNamesEqual(department.nameNo, primaryOrgUnit.name) ||
            areOrgUnitNamesEqual(department.nameEn, primaryOrgUnit.name)
        )
        .toSorted(compareFacultiesOrDepartmentsForPrimaryMatch)

      const primaryFaculties = faculties
        .filter(
          (faculty) =>
            areOrgUnitNamesEqual(faculty.nameNo, primaryOrgUnit.name) ||
            areOrgUnitNamesEqual(faculty.nameEn, primaryOrgUnit.name)
        )
        .toSorted(compareFacultiesOrDepartmentsForPrimaryMatch)

      if (primaryDepartments.length === 0 && primaryFaculties.length === 0) {
        logger.warn(
          "No department or faculty found for primary organizational unit %s for user %s",
          primaryOrgUnit.name,
          userId
        )

        await userRepository.updateUser(handle, userId, {
          primaryDepartmentId: null,
          primaryFacultyId: null,
        })

        return
      }

      if (primaryDepartments.length + primaryFaculties.length > 1) {
        logger.warn(
          "Multiple departments or faculties found for primary organizational unit %s for user %s, departments: %s, faculties: %s. Using the first active",
          primaryOrgUnit.name,
          userId,
          primaryDepartments.map((department) => department.nameNo).join(", "),
          primaryFaculties.map((faculty) => faculty.nameNo).join(", ")
        )
      }

      const primaryDepartment = primaryDepartments.at(0)

      // Prioritize department over faculty. If there are multiple, use the first active.
      if (primaryDepartment !== undefined) {
        await userRepository.updateUser(handle, userId, {
          primaryDepartmentId: primaryDepartment.id,
          primaryFacultyId: null,
        })
        return
      }

      // Sanity check. This should never happen.
      const primaryFaculty = primaryFaculties.at(0)
      if (primaryFaculty === undefined) {
        return
      }

      await userRepository.updateUser(handle, userId, {
        primaryDepartmentId: null,
        primaryFacultyId: primaryFaculty.id,
      })
    },

    async syncUserCourses(handle, userId, courses) {
      const storedCourses = await courseRepository.findIdsByCodes(
        handle,
        courses.map((course) => course.code)
      )
      const courseIdByCode = new Map(storedCourses.map((course) => [course.code, course.id]))

      await Promise.all(
        courses.flatMap((course) => {
          const courseId = courseIdByCode.get(course.code.toUpperCase())
          if (courseId === undefined) {
            return []
          }

          return [
            userRepository.upsertUserCourse(handle, userId, {
              courseId,
              startDate: course.startDate ?? null,
              endDate: course.endDate ?? null,
            }),
          ]
        })
      )
    },

    async syncUserStudyProgrammes(handle, userId, programmes) {
      // TODO: In grades-sync, we should fetch study programmes from DBH table 347,
      // and use that to join on the ntnu group code here, so we get norwegian and english names.
      // `syncUserStudyProgrammes` should still create a study programme if not seen in DBH.

      await Promise.all(
        programmes.map(async (programme) => {
          const studyProgramme = await userRepository.upsertStudyProgramme(handle, {
            name: programme.name,
            code: programme.code,
          })

          const upsertedSpecializations = await Promise.all(
            programme.specializations.map((specialization) =>
              userRepository.upsertStudySpecialization(handle, {
                name: specialization.name,
                code: specialization.code,
                studyProgrammeId: studyProgramme.id,
              })
            )
          )

          const preferredSpecialization =
            programme.specializations.find((specialization) => specialization.active) ?? programme.specializations[0]
          const studySpecializationId =
            preferredSpecialization === undefined
              ? null
              : (upsertedSpecializations.find((specialization) => specialization.code === preferredSpecialization.code)
                  ?.id ?? null)

          await userRepository.upsertUserStudyProgramme(handle, userId, {
            studyProgrammeId: studyProgramme.id,
            studySpecializationId,
            startDate: programme.startDate ?? null,
            endDate: programme.endDate ?? null,
          })
        })
      )
    },
  }

  function getMembershipStatus(startDate: Date | null, endDate: Date | null): UserCourseEnrollmentStatus {
    if (startDate !== null && isFuture(startDate)) {
      return UserCourseEnrollmentStatusEnum.NOT_STARTED
    }

    if (endDate === null || isFuture(endDate)) {
      return UserCourseEnrollmentStatusEnum.IN_PROGRESS
    }

    return UserCourseEnrollmentStatusEnum.COMPLETED
  }

  /** Prefer open-ended, then later start, then later end. */
  function compareInProgressUserStudyProgrammes(a: UserStudyProgramme, b: UserStudyProgramme): number {
    const aHasOpenEnd = a.endDate === null
    const bHasOpenEnd = b.endDate === null

    // Open-ended membership beats one that already has a known end.
    if (aHasOpenEnd !== bHasOpenEnd) {
      return aHasOpenEnd ? -1 : 1
    }

    // Both have a start: the one that started later is the current degree.
    if (a.startDate !== null && b.startDate !== null) {
      return compareDesc(a.startDate, b.startDate)
    }

    // A known start beats a missing start (Feide often omits dates).
    if (a.startDate === null && b.startDate !== null) {
      return 1
    }

    if (a.startDate !== null && b.startDate === null) {
      return -1
    }

    // Both starts missing, both ends set: the one that lasts longer is current.
    if (a.endDate !== null && b.endDate !== null) {
      return compareDesc(a.endDate, b.endDate)
    }

    return 0
  }

  function compareFacultiesOrDepartmentsForPrimaryMatch(
    a: { lastValidYear: number | null },
    b: { lastValidYear: number | null }
  ) {
    const aIsActive = a.lastValidYear === null
    const bIsActive = b.lastValidYear === null

    if (aIsActive !== bIsActive) {
      return aIsActive ? -1 : 1
    }

    if (a.lastValidYear === null || b.lastValidYear === null) {
      return 0
    }

    return b.lastValidYear - a.lastValidYear
  }

  function areOrgUnitNamesEqual(a: string | null, b: string | null) {
    if (a === null || b === null) {
      return false
    }

    return stripOrgUnitNameSuffix(a).toLowerCase() === stripOrgUnitNameSuffix(b).toLowerCase()
  }
}
