import type { Course } from "../../modules/course/course-types"
import {
  calculateCourseGradeType,
  calculateCourseStatistics,
  getLastThreeYearsGradeDistributions,
  type GradeDistribution,
} from "../../modules/grade-distribution/grade-distribution-types"
import type { SyncContext } from "../sync"

export async function commitCourseStatistics(
  context: SyncContext,
  syncedCourse: Course,
  gradeDistributionsForCourse: GradeDistribution[]
) {
  const courseStatisticsAllYears = calculateCourseStatistics(gradeDistributionsForCourse)
  const courseStatisticsLastThreeYears = calculateCourseStatistics(
    getLastThreeYearsGradeDistributions(gradeDistributionsForCourse)
  )
  const gradeType = calculateCourseGradeType(gradeDistributionsForCourse)

  await context.courseService.update(context.dbHandle, syncedCourse.id, {
    candidateCount: courseStatisticsAllYears.candidateCount,
    averageGradeLastThreeYears: courseStatisticsLastThreeYears.averageGrade,
    passRateLastThreeYears: courseStatisticsLastThreeYears.passRate,
    gradeType,
  })
}
