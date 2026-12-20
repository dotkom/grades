import type { DbhSemesterGrade } from "../dbh/dbh-types"

const COURSE_CODE_REGEX = /^[a-zA-Z0-9_æøåÆØÅ-]+$/

export function isCourseCodeValid(code: string) {
  return COURSE_CODE_REGEX.test(code)
}

export function listCourseCodesToSync(dbhGrades: DbhSemesterGrade[]): string[] {
  const codes = new Set<string>()

  for (const dbhGrade of dbhGrades) {
    if (!isCourseCodeValid(dbhGrade.courseCode)) {
      continue
    }

    if (dbhGrade.count <= 0) {
      continue
    }

    codes.add(dbhGrade.courseCode)
  }

  return [...codes]
}
