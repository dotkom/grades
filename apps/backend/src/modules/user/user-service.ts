import type { DBHandle } from "@grades/db"
import type { CourseService } from "../course/course-service"
import type { FeideGroupsRepository, FeideStudyProgramme, NTNUGroup } from "../feide/feide-groups-repository"
import type { UserRepository } from "./user-repository"

export interface UserService {
  syncFeideGroups(handle: DBHandle, userId: string, accessToken: string): Promise<void>
  syncUserCourses(handle: DBHandle, userId: string, courses: NTNUGroup[]): Promise<void>
  syncUserStudyProgrammes(handle: DBHandle, userId: string, programmes: FeideStudyProgramme[]): Promise<void>
}

export function getUserService(
  userRepository: UserRepository,
  feideGroupsRepository: FeideGroupsRepository,
  courseService: CourseService
): UserService {
  return {
    async syncFeideGroups(handle, userId, accessToken) {
      const studentInformation = await feideGroupsRepository.findStudentInformation(accessToken)
      if (studentInformation === null) {
        throw new Error("Failed to fetch student information")
      }

      await Promise.all([
        this.syncUserCourses(handle, userId, studentInformation.courses),
        this.syncUserStudyProgrammes(handle, userId, studentInformation.studyProgrammes),
      ])
    },

    async syncUserCourses(handle, userId, courses) {
      const storedCourses = await courseService.findIdsByCodes(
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
}
