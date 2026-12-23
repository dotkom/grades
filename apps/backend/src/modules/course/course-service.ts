import type { DBHandle } from "@grades/db"
import { getCurrentUTC } from "@grades/utils"
import invariant from "tiny-invariant"
import { InvalidArgumentError, UnauthorizedError } from "../../error"
import type { UserService } from "../user/user-service"
import type { CourseDetail } from "./course-detail"
import type { CourseRepository } from "./course-repository"
import {
  type Course,
  type CourseCreditReductionWrite,
  type CourseFilterQuery,
  CourseFilterSort,
  type CourseId,
  type CourseIdCode,
  type CourseListItem,
  CourseListView,
  type CourseOffering,
  type CourseSitemapEntry,
  type CourseWrite,
  type CreditReduction,
  type Department,
  type DepartmentWrite,
  type Faculty,
  type FacultyWrite,
  type OrdinarySemester,
  OrdinarySemesterSchema,
  type PublicCourseFilterQuery,
  PublicUserEnrollmentRelationSchema,
  resolvePublicCourseFilter,
} from "./course-types"

const PublicUserEnrollmentRelationEnum = PublicUserEnrollmentRelationSchema.enum

export interface CourseService {
  resolveFindManyQuery(
    handle: DBHandle,
    filter: PublicCourseFilterQuery | undefined,
    userId: string | null
  ): Promise<CourseFilterQuery>
  findMany(handle: DBHandle, query: CourseFilterQuery, offset: number, limit: number): Promise<CourseListItem[]>
  findAll(handle: DBHandle): Promise<Course[]>
  findAllCourseOfferings(handle: DBHandle): Promise<CourseOffering[]>
  find(handle: DBHandle, code: string): Promise<CourseDetail | null>
  findIdsByCodes(handle: DBHandle, codes: string[]): Promise<CourseIdCode[]>
  findFeaturedCourses(
    handle: DBHandle,
    limit: number
  ): Promise<{
    semesterCourses: CourseListItem[]
    popularCourses: CourseListItem[]
    semester: OrdinarySemester
  }>
  findRecommendedCourses(
    handle: DBHandle,
    userId: string,
    limit: number
  ): Promise<{
    courses: CourseListItem[]
    orgUnit: { nameNo: string; nameEn: string | null } | null
    semester: OrdinarySemester
  }>
  create(handle: DBHandle, data: CourseWrite): Promise<Course>
  update(handle: DBHandle, id: CourseId, data: Partial<CourseWrite>): Promise<Course>
  findManyFaculties(handle: DBHandle): Promise<Faculty[]>
  findManyDepartments(handle: DBHandle): Promise<Department[]>
  findManySitemapEntries(handle: DBHandle): Promise<CourseSitemapEntry[]>
  upsertCreditReduction(handle: DBHandle, data: CourseCreditReductionWrite): Promise<CreditReduction>
  upsertDepartment(handle: DBHandle, data: DepartmentWrite): Promise<Department>
  upsertFaculty(handle: DBHandle, data: FacultyWrite): Promise<Faculty>
}

export function getCourseService(courseRepository: CourseRepository, userService: UserService): CourseService {
  return {
    async resolveFindManyQuery(handle, filter, userId) {
      if (filter?.view !== CourseListView.RECOMMENDED) {
        return toCourseFilterQuery(filter, userId)
      }

      if (userId == null) {
        throw new UnauthorizedError("You must be logged in to view recommended courses")
      }

      const { query } = await buildRecommendedCourseFilter(handle, userId, filter)

      return query
    },

    async findMany(handle, query, offset, limit) {
      return courseRepository.findMany(handle, query, offset, limit)
    },

    async findAll(handle) {
      return courseRepository.findAll(handle)
    },

    async findAllCourseOfferings(handle) {
      return courseRepository.findAllCourseOfferings(handle)
    },

    async find(handle, code) {
      return courseRepository.find(handle, code)
    },

    async findIdsByCodes(handle, codes) {
      return courseRepository.findIdsByCodes(handle, codes)
    },

    async findFeaturedCourses(handle, limit) {
      const semester = getOrdinarySemester()

      const popularCourses = await courseRepository.findMany(
        handle,
        {
          sortBy: [CourseFilterSort.CANDIDATE_COUNT],
        },
        0,
        limit
      )

      const semesterCourses = await courseRepository.findMany(
        handle,
        {
          bySemester: [semester],
          sortBy: [CourseFilterSort.CANDIDATE_COUNT],
          byExcludedCourseId: popularCourses.map((course) => course.id),
        },
        0,
        limit
      )

      return {
        semesterCourses,
        popularCourses,
        semester,
      }
    },

    async findRecommendedCourses(handle, userId, limit) {
      // TODO: scrape prerequisites and compare against user's study programme to only show courses they are eligible for
      const { query, department, faculty, semester } = await buildRecommendedCourseFilter(handle, userId)
      const courses = await courseRepository.findMany(handle, query, 0, limit)
      const orgUnit = department ?? faculty

      return {
        courses,
        orgUnit: orgUnit === null ? null : { nameNo: orgUnit.nameNo, nameEn: orgUnit.nameEn },
        semester,
      }
    },

    async create(handle, data) {
      if (data.courseOfferings.length === 0) {
        throw new InvalidArgumentError("At least one course offering is required")
      }

      const { courseOfferings, ...courseRowWrite } = data
      const courseRow = await courseRepository.create(handle, courseRowWrite)
      await Promise.all(
        courseOfferings.map((offering) => courseRepository.upsertCourseOffering(handle, courseRow.id, offering))
      )

      const courseWithOfferings = await this.find(handle, courseRow.code)
      invariant(courseWithOfferings != null, "Course not found after creation")

      return courseWithOfferings
    },

    async update(handle, id, data) {
      const { courseOfferings, ...courseRowWrite } = data
      const courseRow = await courseRepository.update(handle, id, courseRowWrite)
      await Promise.all(
        courseOfferings?.map((offering) => courseRepository.upsertCourseOffering(handle, courseRow.id, offering)) ?? []
      )

      const courseWithOfferings = await this.find(handle, courseRow.code)
      invariant(courseWithOfferings != null, "Course not found after update")

      return courseWithOfferings
    },

    async findManyFaculties(handle) {
      return courseRepository.findManyFaculties(handle)
    },

    async findManyDepartments(handle) {
      return courseRepository.findManyDepartments(handle)
    },

    async findManySitemapEntries(handle) {
      return courseRepository.findManySitemapEntries(handle)
    },

    async upsertCreditReduction(handle, data) {
      return courseRepository.upsertCreditReduction(handle, data)
    },

    async upsertDepartment(handle, data) {
      return courseRepository.upsertDepartment(handle, data)
    },

    async upsertFaculty(handle, data) {
      return courseRepository.upsertFaculty(handle, data)
    },
  }

  function toCourseFilterQuery(
    filter: PublicCourseFilterQuery | undefined,
    userId: string | null | undefined
  ): CourseFilterQuery {
    const { view, ...rest } = resolvePublicCourseFilter(filter ?? {})
    if (view !== CourseListView.MINE) {
      return { ...rest, byUserEnrollment: undefined }
    }

    if (userId == null) {
      throw new UnauthorizedError("You must be logged in to view your own courses")
    }

    return {
      ...rest,
      byUserEnrollment: {
        userId,
        relation: PublicUserEnrollmentRelationSchema.enum.ANY,
      },
    }
  }

  async function buildRecommendedCourseFilter(
    handle: DBHandle,
    userId: string,
    overlay?: PublicCourseFilterQuery
  ): Promise<{
    query: CourseFilterQuery
    department: Department | null
    faculty: Faculty | null
    semester: OrdinarySemester
  }> {
    const [department, faculty, excludedCourseIds] = await Promise.all([
      userService.findUserPrimaryDepartment(handle, userId),
      userService.findUserPrimaryFaculty(handle, userId),
      courseRepository.findCourseIdsWithReducedCreditsForUser(handle, userId),
    ])

    const semester = getOrdinarySemester()
    const preset = getRecommendedCourseFilterPreset(department, faculty, semester)
    const query = toCourseFilterQuery(mergeRecommendedCourseFilter(preset, overlay), userId)

    return {
      query: {
        ...query,
        byExcludedCourseId: excludedCourseIds,
        byUserEnrollment: {
          userId,
          relation: PublicUserEnrollmentRelationEnum.NONE,
        },
      },
      department,
      faculty,
      semester,
    }
  }

  function getRecommendedCourseFilterPreset(
    department: Department | null,
    faculty: Faculty | null,
    semester: OrdinarySemester
  ): PublicCourseFilterQuery {
    return {
      byIsStillTaught: true,
      sortBy: [CourseFilterSort.CANDIDATE_COUNT],
      byDepartmentId: department !== null ? [department.id] : [],
      byFacultyId: faculty !== null ? [faculty.id] : [],
      bySemester: [semester],
    }
  }

  function mergeRecommendedCourseFilter(
    preset: PublicCourseFilterQuery,
    overlay: PublicCourseFilterQuery | undefined
  ): PublicCourseFilterQuery {
    if (overlay == null) {
      return preset
    }

    const hasSemesterFilter = overlay.bySemester != null && overlay.bySemester.length > 0
    const hasDepartmentFilter = overlay.byDepartmentId != null && overlay.byDepartmentId.length > 0
    const hasFacultyFilter = overlay.byFacultyId != null && overlay.byFacultyId.length > 0
    const hasSort = overlay.sortBy != null && overlay.sortBy.length > 0

    return {
      ...overlay,
      byIsStillTaught: overlay.byIsStillTaught ?? preset.byIsStillTaught,
      byDepartmentId: hasDepartmentFilter ? overlay.byDepartmentId : preset.byDepartmentId,
      byFacultyId: hasFacultyFilter ? overlay.byFacultyId : preset.byFacultyId,
      bySemester: hasSemesterFilter ? overlay.bySemester : preset.bySemester,
      sortBy: hasSort ? overlay.sortBy : preset.sortBy,
    }
  }

  function getOrdinarySemester(): OrdinarySemester {
    const currentMonth = getCurrentUTC().getMonth()

    // May-November is autumn, December-April is spring
    return currentMonth >= 4 && currentMonth <= 10
      ? OrdinarySemesterSchema.enum.AUTUMN
      : OrdinarySemesterSchema.enum.SPRING
  }
}
