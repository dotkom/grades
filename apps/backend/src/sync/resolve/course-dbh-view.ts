import type { GradeType } from "../../modules/course/course-types"
import type { DbhCourseRecord, DbhSemesterGrade } from "../dbh/dbh-types"
import { getDbhGradeType } from "./grade-distributions"
import { calculateTaughtFrom, calculateTaughtTo } from "./taught-years"

export type CourseDbhView = {
  dbhCourseRecords: DbhCourseRecord[]
  dbhGradesForCourse: DbhSemesterGrade[]
  taughtFrom: number
  taughtTo: number | null
  gradeType: GradeType
}

export function getCourseDbhView(
  courseCode: string,
  dbhCourses: DbhCourseRecord[],
  dbhGrades: DbhSemesterGrade[]
): CourseDbhView | null {
  const dbhCourseRecords = dbhCourses.filter((course) => course.code === courseCode)
  // Only sync grades with candidates
  const dbhGradesForCourse = dbhGrades.filter((dbhGrade) => dbhGrade.courseCode === courseCode && dbhGrade.count > 0)

  // Don't sync courses that have no grade data
  if (dbhGradesForCourse.length === 0) {
    return null
  }

  return {
    dbhCourseRecords,
    dbhGradesForCourse,
    taughtFrom: calculateTaughtFrom(dbhGradesForCourse, dbhCourseRecords),
    taughtTo: calculateTaughtTo(dbhCourseRecords, dbhGradesForCourse),
    gradeType: getDbhGradeType(dbhGradesForCourse),
  }
}
