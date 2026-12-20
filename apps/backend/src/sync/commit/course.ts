import type { Course, Department, Faculty } from "../../modules/course/course-types"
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
  existingGradeDistributionsForCourse: GradeDistribution[],
  faculties: Faculty[],
  departments: Department[]
): Promise<CommitCourseResult> {
  const courseDbhView = getCourseDbhView(courseCode, dbhCourses, dbhGrades)
  if (courseDbhView === null) {
    return { success: false }
  }

  const { faculty, department } = findFacultyAndDepartment(courseDbhView.dbhCourseRecords, faculties, departments)

  const courseSyncData: CourseSyncData = {
    code: courseCode,
    dbhCourseRecords: courseDbhView.dbhCourseRecords,
    ntnuCourse: ntnuScrapeResult,
    taughtFrom: courseDbhView.taughtFrom,
    taughtTo: courseDbhView.taughtTo,
    faculty,
    department,
    gradeType: courseDbhView.gradeType,
  }

  const syncedCourse = await upsertCourse(context, existingCourse, courseSyncData)
  if (syncedCourse === null) {
    return { success: false }
  }

  const creditReductions = combineNorwegianAndEnglishNtnuCreditReductions(
    ntnuScrapeResult.no?.creditReductions ?? [],
    ntnuScrapeResult.en?.creditReductions ?? []
  )

  // TODO: Temporarily disabled until the heuristic is improved
  /*
  const ntnuTaughtSemesters = getPreferredNtnuTaughtSemesters(ntnuScrapeResult)
  const mappedDbhGradesForCourse = courseDbhView.dbhGradesForCourse.map((dbhGrade) => ({
    ...dbhGrade,
    semester: mapDbhSemesterToSummer(dbhGrade, existingGradeDistributionsForCourse, ntnuTaughtSemesters),
  }))
  */

  const gradeDistributionsForCourse = await commitGradeDistributions(
    context,
    courseDbhView.dbhGradesForCourse,
    existingGradeDistributionsForCourse,
    syncedCourse
  )
  await commitCourseStatistics(context, syncedCourse, gradeDistributionsForCourse)

  return { success: true, creditReductions }
}

function findFacultyAndDepartment(
  dbhCourseRecords: DbhCourseRecord[],
  faculties: Faculty[],
  departments: Department[]
) {
  const mostRecentDbhCourseRecord = dbhCourseRecords.at(-1)
  if (mostRecentDbhCourseRecord === undefined) {
    return { faculty: undefined, department: undefined }
  }

  return {
    faculty: faculties.find((faculty) => faculty.code === mostRecentDbhCourseRecord.facultyCode),
    department: departments.find((department) => department.code === mostRecentDbhCourseRecord.departmentCode),
  }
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
