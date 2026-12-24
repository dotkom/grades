import { type DBHandle, sql } from "@grades/db"
import { parseOrReport } from "../../invariant"
import { type CourseDetail, CourseDetailSchema } from "./course-detail"
import {
  type Course,
  type CourseCreditReductionWrite,
  type CourseFilterQuery,
  type CourseId,
  type CourseIdCode,
  CourseIdCodeSchema,
  type CourseListItem,
  CourseListItemSchema,
  type CourseOffering,
  CourseOfferingSchema,
  type CourseOfferingWrite,
  type CourseRow,
  CourseRowSchema,
  type CourseRowWrite,
  CourseSchema,
  type CourseSitemapEntry,
  CourseSitemapEntrySchema,
  type CreditReduction,
  CreditReductionSchema,
  type Department,
  DepartmentSchema,
  type DepartmentWrite,
  type Faculty,
  FacultySchema,
  type FacultyWrite,
  mapLetterGradeFilterToMinAverageGrade,
} from "./course-types"
import { IllegalStateError } from "../../error"

export interface CourseRepository {
  findMany(handle: DBHandle, query: CourseFilterQuery, offset: number, limit: number): Promise<CourseListItem[]>
  findAll(handle: DBHandle): Promise<Course[]>
  findAllCourseOfferings(handle: DBHandle): Promise<CourseOffering[]>
  find(handle: DBHandle, code: string): Promise<CourseDetail | null>
  findIdsByCodes(handle: DBHandle, codes: string[]): Promise<CourseIdCode[]>
  findCourseIdsWithReducedCreditsForUser(handle: DBHandle, userId: string): Promise<CourseId[]>
  create(handle: DBHandle, data: CourseRowWrite): Promise<CourseRow>
  update(handle: DBHandle, id: CourseId, data: Partial<CourseRowWrite>): Promise<CourseRow>
  upsertCourseOffering(handle: DBHandle, courseId: CourseId, data: CourseOfferingWrite): Promise<CourseOffering>
  findManyFaculties(handle: DBHandle): Promise<Faculty[]>
  findManyDepartments(handle: DBHandle): Promise<Department[]>
  findManySitemapEntries(handle: DBHandle): Promise<CourseSitemapEntry[]>
  upsertCreditReduction(handle: DBHandle, data: CourseCreditReductionWrite): Promise<CreditReduction>
  upsertDepartment(handle: DBHandle, data: DepartmentWrite): Promise<Department>
  upsertFaculty(handle: DBHandle, data: FacultyWrite): Promise<Faculty>
}

export function getCourseRepository(): CourseRepository {
  return {
    async findMany(handle, query, offset, limit) {
      const sortOrder = query.orderBy ?? "desc"
      const sortBy = query.sortBy ?? []

      const bySearch = query.bySearch?.trim()
      const searchContains = bySearch ? `%${bySearch}%` : undefined

      const bySemester = query.bySemester ?? []
      const byTeachingLanguage = query.byTeachingLanguage ?? []
      const byCampus = query.byCampus ?? []
      const byMinGrade = query.byMinGrade
      const minAverageGrade = byMinGrade != null ? mapLetterGradeFilterToMinAverageGrade(byMinGrade) : null
      const byIsStillTaught = query.byIsStillTaught ?? null
      const byEnrollmentUserId = query.byUserEnrollment?.userId ?? null
      const byEnrollmentRelation = query.byUserEnrollment?.relation ?? null
      const byFacultyId = query.byFacultyId ?? []
      const byDepartmentId = query.byDepartmentId ?? []
      const byExcludedCourseId = query.byExcludedCourseId ?? []

      const rows = await handle.$queryRawTyped(
        sql.findManyCourses(
          offset,
          limit,
          bySearch || null,
          searchContains ?? null,
          bySemester,
          byTeachingLanguage,
          byCampus,
          minAverageGrade,
          sortOrder,
          sortBy[0] ?? null,
          sortBy[1] ?? null,
          sortBy[2] ?? null,
          byIsStillTaught,
          byEnrollmentUserId,
          byEnrollmentRelation,
          byFacultyId,
          byDepartmentId,
          byExcludedCourseId
        )
      )

      return parseOrReport(CourseListItemSchema.array(), rows)
    },

    async findAll(handle) {
      const courses = await handle.course.findMany({
        include: {
          courseOfferings: LATEST_COURSE_OFFERING_INCLUDE,
        },
      })

      return parseOrReport(
        CourseSchema.array(),
        courses.map((course) => flattenCourseWithLatestOffering(course, course.courseOfferings[0]))
      )
    },

    async findAllCourseOfferings(handle) {
      const courseOfferings = await handle.courseOffering.findMany()

      return parseOrReport(CourseOfferingSchema.array(), courseOfferings)
    },

    async find(handle, code) {
      const course = await handle.course.findUnique({
        where: { code: code.toUpperCase() },
        include: {
          courseOfferings: {
            ...LATEST_COURSE_OFFERING_INCLUDE,
            include: {
              faculty: true,
              department: true,
            },
          },
          gradeDistributions: true,
          creditReductions: {
            orderBy: [{ reductionAmount: "desc" }, { overlapCourse: { code: "asc" } }],
            include: {
              overlapCourse: {
                include: {
                  courseOfferings: LATEST_COURSE_OFFERING_INCLUDE,
                },
              },
            },
          },
          aliases: {
            orderBy: {
              alias: "asc",
            },
          },
        },
      })

      if (course === null) {
        return parseOrReport(CourseDetailSchema.nullable(), null)
      }

      const latestOffering = course.courseOfferings[0]
      return parseOrReport(CourseDetailSchema.nullable(), {
        ...flattenCourseWithLatestOffering(course, latestOffering),
        faculty: latestOffering?.faculty ?? null,
        department: latestOffering?.department ?? null,
        gradeDistributions: course.gradeDistributions,
        aliases: course.aliases,
        creditReductions: course.creditReductions.map((creditReduction) => ({
          ...creditReduction,
          overlapCourse: flattenCourseWithLatestOffering(
            creditReduction.overlapCourse,
            creditReduction.overlapCourse.courseOfferings[0]
          ),
        })),
      })
    },

    async findIdsByCodes(handle, codes) {
      if (codes.length === 0) {
        return []
      }

      const courses = await handle.course.findMany({
        where: { code: { in: codes.map((code) => code.toUpperCase()) } },
        select: { id: true, code: true },
      })

      return parseOrReport(CourseIdCodeSchema.array(), courses)
    },

    async findCourseIdsWithReducedCreditsForUser(handle, userId) {
      const courses = await handle.course.findMany({
        where: {
          creditReductions: {
            some: {
              overlapCourse: {
                userCourses: {
                  some: {
                    userId,
                  },
                },
              },
            },
          },
        },
        select: {
          id: true,
        },
      })

      const courseIds = parseOrReport(CourseSchema.pick({ id: true }).array(), courses)

      return courseIds.map((course) => course.id)
    },

    async create(handle, data) {
      const course = await handle.course.create({
        data,
      })

      return parseOrReport(CourseRowSchema, course)
    },

    async update(handle, id, data) {
      const course = await handle.course.update({
        where: { id },
        data,
      })

      return parseOrReport(CourseRowSchema, course)
    },

    async upsertCourseOffering(handle, courseId, data) {
      const courseOffering = await handle.courseOffering.upsert({
        where: {
          courseId_academicYear: {
            courseId,
            academicYear: data.academicYear,
          },
        },
        create: {
          courseId,
          ...data,
        },
        update: {
          ...data,
        },
      })

      return parseOrReport(CourseOfferingSchema, courseOffering)
    },

    async findManyFaculties(handle) {
      const faculties = await handle.faculty.findMany()

      return parseOrReport(FacultySchema.array(), faculties)
    },

    async findManyDepartments(handle) {
      const departments = await handle.department.findMany()

      return parseOrReport(DepartmentSchema.array(), departments)
    },

    async findManySitemapEntries(handle) {
      const courses = await handle.course.findMany({
        select: {
          code: true,
          updatedAt: true,
          courseOfferings: {
            ...LATEST_COURSE_OFFERING_INCLUDE,
            select: { nameEn: true },
          },
        },
        orderBy: { code: "asc" },
      })

      return parseOrReport(
        CourseSitemapEntrySchema.array(),
        courses.map((course) => ({
          code: course.code,
          updatedAt: course.updatedAt,
          nameEn: course.courseOfferings[0]?.nameEn ?? null,
        }))
      )
    },

    async upsertCreditReduction(handle, data) {
      const creditReduction = await handle.creditReduction.upsert({
        where: {
          courseId_overlapCourseId: {
            courseId: data.courseId,
            overlapCourseId: data.overlapCourseId,
          },
        },
        create: {
          courseId: data.courseId,
          overlapCourseId: data.overlapCourseId,
          reductionAmount: data.reductionAmount,
        },
        update: {
          reductionAmount: data.reductionAmount,
        },
      })

      return parseOrReport(CreditReductionSchema, creditReduction)
    },

    async upsertDepartment(handle, data) {
      const department = await handle.department.upsert({
        where: {
          code: data.code,
        },
        create: data,
        update: data,
      })

      return parseOrReport(DepartmentSchema, department)
    },

    async upsertFaculty(handle, data) {
      const faculty = await handle.faculty.upsert({
        where: {
          code: data.code,
        },
        create: data,
        update: data,
      })

      return parseOrReport(FacultySchema, faculty)
    },
  }
}

const LATEST_COURSE_OFFERING_INCLUDE = {
  orderBy: { academicYear: "desc" as const },
  take: 1,
}

function flattenCourseWithLatestOffering(course: CourseRow, latestOffering: CourseOffering | undefined): Course {
  if (latestOffering === undefined) {
    throw new IllegalStateError(`Course ${course.code} has no offerings`)
  }

  const {
    id: _offeringId,
    courseId: _courseId,
    createdAt: _offeringCreatedAt,
    updatedAt: _offeringUpdatedAt,
    ...latestOfferingFields
  } = latestOffering

  return {
    ...course,
    ...latestOfferingFields,
    courseOfferings: [latestOffering],
  }
}
