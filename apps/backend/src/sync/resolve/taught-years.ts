import type { DbhCourseRecord, DbhSemesterGrade } from "../dbh/dbh-types"

/**
 * Calculates the first year a course was taught based on the first year it had either a grade or a course record in DBH
 */
export function calculateTaughtFrom(
  dbhGradesForCourse: DbhSemesterGrade[],
  dbhCourseRecords: DbhCourseRecord[]
): number {
  if (dbhGradesForCourse.length === 0 && dbhCourseRecords.length === 0) {
    return 0
  }

  const yearsWithGrades = dbhGradesForCourse.map((dbhGrade) => dbhGrade.year)
  const yearsWithCourseRecords = dbhCourseRecords.map((course) => course.year)

  const firstGradeYear = Math.min(...yearsWithGrades)
  const firstCourseYear = Math.min(...yearsWithCourseRecords)

  return Math.min(firstGradeYear, firstCourseYear)
}

/**
 * Calculates the last year a course was taught based on the last year it had either a grade or a course record in DBH,
 * taking into account if the course has been discontinued and not reintroduced according to DBH data.
 * Returns null if the course is currently taught or if there is not enough data to determine this
 */
export function calculateTaughtTo(
  dbhCourseRecords: DbhCourseRecord[],
  dbhGradesForCourse: DbhSemesterGrade[]
): number | null {
  const discontinuedCourseRecords = dbhCourseRecords.filter((course) => course.status === "DISCONTINUED")

  if (discontinuedCourseRecords.length === 0) {
    return null
  }

  const discontinuedYear = Math.max(...discontinuedCourseRecords.map((course) => course.year))
  const latestCourseYear = Math.max(...dbhCourseRecords.map((course) => course.year))
  const latestGradeYear = Math.max(...dbhGradesForCourse.map((dbhGrade) => dbhGrade.year))

  // If there has been activity (course records or grades) after the discontinued year, the course has been reintroduced
  if (Math.max(latestCourseYear, latestGradeYear) > discontinuedYear) {
    return null
  }

  // DBH marks a course as discontinued the year after the last year it was taught
  return discontinuedYear - 1
}
