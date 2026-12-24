import type { Course, CourseOffering, Department, Faculty } from "../../modules/course/course-types"
import type { GradeDistribution } from "../../modules/grade-distribution/grade-distribution-types"
import type { DbhCourseRecord, DbhSemesterGrade } from "../dbh/dbh-types"
import type { CreditsReduction } from "../ntnu/course-page-parser"
import type { NtnuCourseScrapeResult } from "../ntnu/ntnu-course-page-scraper"
import { getCourseDbhView } from "../resolve/course-dbh-view"
import { buildCourseCreateWrite, buildCourseUpdatePatch, type CourseSyncData } from "../resolve/course-fields"
import { combineNorwegianAndEnglishNtnuCreditReductions } from "../resolve/credit-reductions"
import type { SyncContext } from "../sync"
import { commitCourseStatistics } from "./course-statistics"
import { commitGradeDistributions } from "./grade-distributions"

export type CommitCourseResult =
  | {
      success: false
    }
  | {
      success: true
      creditReductions: CreditsReduction[]
    }

export async function commitCourse(
  context: SyncContext,
  courseCode: string,
  dbhCourses: DbhCourseRecord[],
  dbhGrades: DbhSemesterGrade[],
  ntnuScrapeResult: NtnuCourseScrapeResult,
  existingCourse: Course | undefined,
  existingOfferings: CourseOffering[],
  existingGradeDistributionsForCourse: GradeDistribution[],
  faculties: Faculty[],
  departments: Department[]
): Promise<CommitCourseResult> {
  const courseDbhView = getCourseDbhView(courseCode, dbhCourses, dbhGrades)
  if (courseDbhView === null) {
    return { success: false }
  }

  const courseSyncData: CourseSyncData = {
    code: courseCode,
    dbhCourseRecords: courseDbhView.dbhCourseRecords,
    ntnuCourse: ntnuScrapeResult,
    taughtFrom: courseDbhView.taughtFrom,
    taughtTo: courseDbhView.taughtTo,
    faculties,
    departments,
    gradeType: courseDbhView.gradeType,
    existingOfferings,
  }

  const syncedCourse = await upsertCourse(context, existingCourse, courseSyncData)
  if (syncedCourse === null) {
    return { success: false }
  }

  const latestNtnuAcademicYearData = ntnuScrapeResult.academicYearPageScrapeResults
    .toSorted((a, b) => b.academicYear - a.academicYear)
    .at(0)

  const creditReductions = combineNorwegianAndEnglishNtnuCreditReductions(
    latestNtnuAcademicYearData?.no?.creditReductions ?? [],
    latestNtnuAcademicYearData?.en?.creditReductions ?? []
  )

  const gradeDistributionsForCourse = await commitGradeDistributions(
    context,
    courseDbhView.dbhGradesForCourse,
    existingGradeDistributionsForCourse,
    syncedCourse
  )
  await commitCourseStatistics(context, syncedCourse, gradeDistributionsForCourse)

  return { success: true, creditReductions }
}

async function upsertCourse(context: SyncContext, existingCourse: Course | undefined, courseSyncData: CourseSyncData) {
  if (existingCourse !== undefined) {
    const patch = buildCourseUpdatePatch(courseSyncData)
    return await context.courseService.update(context.dbHandle, existingCourse.id, patch)
  }

  const write = buildCourseCreateWrite(courseSyncData)
  if (write === null) {
    return null
  }

  return await context.courseService.create(context.dbHandle, write)
}
