import type { Semester } from "../../modules/course/course-types"
import type { GradeDistribution } from "../../modules/grade-distribution/grade-distribution-types"
import type { DbhSemesterGrade } from "../dbh/dbh-types"

/**
 * DBH only reports spring and autumn semesters, but we want to support summer semesters as well.
 *
 * This tries to match DBH grade semesters to SUMMER using historical data and NTNU taughtSemesters
 *
 * Rules:
 * - Keep DBH SUMMER as SUMMER
 * - Never remap if the same year already has the exact DBH semester stored
 * - Only remap SPRING/AUTUMN to SUMMER from historical course patterns if the same year
 *   already has a SUMMER grade in the database
 * - If there is no existing SUMMER grade for that year, fall back to NTNU only when NTNU
 *   says the course is taught in exactly one semester
 * - Otherwise keep the DBH semester unchanged
 */
export function mapDbhSemesterToSummer(
  dbhGrade: DbhSemesterGrade,
  existingGradeDistributionsForCourse: GradeDistribution[],
  ntnuTaughtSemesters: Semester[]
): Semester {
  const dbhSemester = dbhGrade.semester

  if (dbhSemester === "SUMMER") {
    return "SUMMER"
  }

  const existingGradeDistributionsForSameYear = existingGradeDistributionsForCourse.filter(
    (gradeDistribution) => gradeDistribution.year === dbhGrade.year
  )

  const hasExistingSpring = existingGradeDistributionsForSameYear.some(
    (gradeDistribution) => gradeDistribution.semester === "SPRING"
  )
  const hasExistingSummer = existingGradeDistributionsForSameYear.some(
    (gradeDistribution) => gradeDistribution.semester === "SUMMER"
  )
  const hasExistingAutumn = existingGradeDistributionsForSameYear.some(
    (gradeDistribution) => gradeDistribution.semester === "AUTUMN"
  )

  // If the exact semester already exists for the same year, keep DBH as-is
  if (dbhSemester === "SPRING" && hasExistingSpring) {
    return "SPRING"
  }

  if (dbhSemester === "AUTUMN" && hasExistingAutumn) {
    return "AUTUMN"
  }

  // Only use historical mapping when the same year already has SUMMER in DB
  if (hasExistingSummer) {
    const { doesSummerRepresentSpring, doesSummerRepresentAutumn } = getHistoricalSummerMapping(
      existingGradeDistributionsForCourse
    )

    if (dbhSemester === "SPRING" && doesSummerRepresentSpring === true) {
      return "SUMMER"
    }

    if (dbhSemester === "AUTUMN" && doesSummerRepresentAutumn === true) {
      return "SUMMER"
    }

    return dbhSemester
  }

  // For new years without an existing SUMMER grade, use NTNU as a fallback signal
  if (ntnuTaughtSemesters.length === 1) {
    const taughtSemester = ntnuTaughtSemesters[0]

    if (taughtSemester === "SPRING" && dbhSemester === "AUTUMN") {
      return "SUMMER"
    }

    if (taughtSemester === "AUTUMN" && dbhSemester === "SPRING") {
      return "SUMMER"
    }
  }

  return dbhSemester
}

type HistoricalSummerMapping = {
  doesSummerRepresentSpring: boolean | null
  doesSummerRepresentAutumn: boolean | null
}

/**
 * Tries to determine if SUMMER grades in DBH represent SPRING or AUTUMN semesters for a given course, based on existing stored grades for that course.
 * This works only because we have historical data from `Karstat`, which supported SUMMER semesters, before we switched to DBH.
 */
function getHistoricalSummerMapping(existingGradeDistributionsForCourse: GradeDistribution[]): HistoricalSummerMapping {
  const years = new Set(existingGradeDistributionsForCourse.map((gradeDistribution) => gradeDistribution.year))

  let doesSummerRepresentSpring: boolean | null = null
  let doesSummerRepresentAutumn: boolean | null = null

  for (const year of years) {
    const semesters = new Set(
      existingGradeDistributionsForCourse
        .filter((gradeDistribution) => gradeDistribution.year === year)
        .map((gradeDistribution) => gradeDistribution.semester)
    )

    const hasSpring = semesters.has("SPRING")
    const hasSummer = semesters.has("SUMMER")
    const hasAutumn = semesters.has("AUTUMN")

    if (hasSummer === false) {
      continue
    }

    // If the year has AUTUMN and SUMMER but no SPRING, it is likely that SUMMER represents SPRING
    if (hasSpring) {
      doesSummerRepresentSpring = false
    } else if (hasAutumn && doesSummerRepresentSpring === null) {
      doesSummerRepresentSpring = true
    }

    // If the year has SPRING and SUMMER but no AUTUMN, it is likely that SUMMER represents AUTUMN
    if (hasAutumn) {
      doesSummerRepresentAutumn = false
    } else if (hasSpring && doesSummerRepresentAutumn === null) {
      doesSummerRepresentAutumn = true
    }
  }

  return {
    doesSummerRepresentSpring,
    doesSummerRepresentAutumn,
  }
}
