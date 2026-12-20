import type { CourseId, GradeType } from "src/modules/course/course-types"
import {
  getPreferredGradeType,
  type GradeDistribution,
  type GradeDistributionWrite,
} from "src/modules/grade-distribution/grade-distribution-types"
import type { DbhSemesterGrade } from "../dbh/dbh-types"

export function parseDbhGradesToGradeDistributionWrites(
  dbhGrades: DbhSemesterGrade[],
  courseId: CourseId
): GradeDistributionWrite[] {
  const dbhGradesBySemester = Object.groupBy(dbhGrades, (dbhGrade) => `${dbhGrade.year}-${dbhGrade.semester}`)

  const writes: GradeDistributionWrite[] = []

  // DBH returns one grade record per grade type ("A", "B", "PASSED", "FAILED" etc) per semester,
  // so we group by semester and then aggregate the counts to create write objects
  for (const dbhGradesForSemester of Object.values(dbhGradesBySemester)) {
    if (dbhGradesForSemester === undefined || dbhGradesForSemester.length === 0) {
      continue
    }

    const first = dbhGradesForSemester[0]

    const gradeDistributionWrite: GradeDistributionWrite = {
      courseId,
      year: first.year,
      semester: first.semester,
      gradeACount: 0,
      gradeBCount: 0,
      gradeCCount: 0,
      gradeDCount: 0,
      gradeECount: 0,
      gradeFCount: 0,
      failedCount: 0,
      passedCount: 0,
    }

    for (const dbhGrade of dbhGradesForSemester) {
      switch (dbhGrade.grade) {
        case "A":
          gradeDistributionWrite.gradeACount += dbhGrade.count
          break
        case "B":
          gradeDistributionWrite.gradeBCount += dbhGrade.count
          break
        case "C":
          gradeDistributionWrite.gradeCCount += dbhGrade.count
          break
        case "D":
          gradeDistributionWrite.gradeDCount += dbhGrade.count
          break
        case "E":
          gradeDistributionWrite.gradeECount += dbhGrade.count
          break
        case "F":
          gradeDistributionWrite.gradeFCount += dbhGrade.count
          break
        case "PASSED":
          gradeDistributionWrite.passedCount += dbhGrade.count
          break
        case "FAILED":
          gradeDistributionWrite.failedCount += dbhGrade.count
          break
      }
    }

    writes.push(gradeDistributionWrite)
  }

  return writes
}

export function selectDbhGradesToWrite(
  dbhGradesForCourse: DbhSemesterGrade[],
  existingGradeDistributions: GradeDistribution[]
): DbhSemesterGrade[] {
  const yearsWithExistingGradeDistributions = new Set(
    existingGradeDistributions.map((gradeDistribution) => gradeDistribution.year)
  )

  return dbhGradesForCourse.filter((dbhGrade) => {
    // Only sync grades with candidates
    if (dbhGrade.count <= 0) {
      return false
    }

    // Up until 2021, we got grade data from an internal api `karstat`, which had more accurate data than DBH.
    // For years after 2021, we sync grades normally.
    // For years up to and including 2021, we avoid mixing DBH data into years that
    // already have stored grades, since those grades may originate from Karstat.
    if (dbhGrade.year <= 2021 && yearsWithExistingGradeDistributions.has(dbhGrade.year)) {
      return false
    }

    // Don't sync grades for a year and semester that already has a grade distribution
    return !existingGradeDistributions.some(
      (existingGradeDistribution) =>
        existingGradeDistribution.year === dbhGrade.year && existingGradeDistribution.semester === dbhGrade.semester
    )
  })
}

export function getDbhGradeType(dbhGrades: DbhSemesterGrade[]): GradeType {
  const hasLetterGrades = dbhGrades.some((dbhGrade) => ["A", "B", "C", "D", "E", "F"].includes(dbhGrade.grade))
  const hasPassFailGrades = dbhGrades.some((dbhGrade) => ["PASSED", "FAILED"].includes(dbhGrade.grade))

  return getPreferredGradeType(hasLetterGrades, hasPassFailGrades)
}
