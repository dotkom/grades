import { commitCourse } from "./commit/course"
import { commitCreditReductions } from "./commit/credit-reductions"
import { commitOrgUnits } from "./commit/org-units"
import { DbhSemesterGradeSchema, StoredDbhCourseRecordSchema } from "./dbh/dbh-types"
import {
  DBH_COURSES_FILENAME,
  DBH_GRADES_FILENAME,
  isJsonLinesFileComplete,
  NTNU_COURSES_FILENAME,
  ORG_UNITS_FILENAME,
  readJson,
  readJsonLines,
} from "./files"
import type { CreditsReduction } from "./ntnu/course-page-parser"
import {
  NtnuCourseScrapeRecordSchema,
  type NtnuCourseScrapeRecord,
  type NtnuCourseScrapeResult,
} from "./ntnu/ntnu-course-page-scraper"
import { listCourseCodesToSync } from "./resolve/course-codes"
import { StagedOrgUnitSchema } from "./stage/org-units"
import type { SyncContext } from "./sync"

const EMPTY_NTNU_SCRAPE_RESULT: NtnuCourseScrapeResult = { academicYearPageScrapeResults: [] }

export async function commit(context: SyncContext) {
  if (!isJsonLinesFileComplete(NTNU_COURSES_FILENAME)) {
    throw new Error(`${NTNU_COURSES_FILENAME} ends with an unreadable last record. Re-run stage before commit.`)
  }

  const dbhGrades = readJson(DBH_GRADES_FILENAME, DbhSemesterGradeSchema.array())
  const dbhCourses = readJson(DBH_COURSES_FILENAME, StoredDbhCourseRecordSchema.array())
  const orgUnits = readJson(ORG_UNITS_FILENAME, StagedOrgUnitSchema.array())
  const ntnuCoursesByCode = readNtnuCoursesByCode()

  await commitOrgUnits(context, orgUnits)

  const existingCourses = await context.courseService.findAll(context.dbHandle)
  const existingCourseOfferings = await context.courseService.findAllCourseOfferings(context.dbHandle)
  const existingGradeDistributions = await context.gradeDistributionService.findMany(context.dbHandle)
  const faculties = await context.courseService.findManyFaculties(context.dbHandle)
  const departments = await context.courseService.findManyDepartments(context.dbHandle)

  const existingCoursesByCode = new Map(existingCourses.map((course) => [course.code, course]))
  const existingCourseOfferingsByCourseId = Object.groupBy(
    existingCourseOfferings,
    (courseOffering) => courseOffering.courseId
  )
  const existingGradeDistributionsByCourseId = Object.groupBy(
    existingGradeDistributions,
    (gradeDistribution) => gradeDistribution.courseId
  )
  const courseCodesToSync = listCourseCodesToSync(dbhGrades)
  const creditReductionsByCourseCode: Record<string, CreditsReduction[]> = {}

  for (const courseCode of courseCodesToSync) {
    try {
      const ntnuScrapeResult = ntnuCoursesByCode.get(courseCode)?.ntnuScrapeResult ?? EMPTY_NTNU_SCRAPE_RESULT
      const existingCourse = existingCoursesByCode.get(courseCode)
      const existingOfferingsForCourse =
        existingCourse === undefined ? [] : (existingCourseOfferingsByCourseId[existingCourse.id] ?? [])
      const existingGradeDistributionsForCourse =
        existingCourse === undefined ? [] : (existingGradeDistributionsByCourseId[existingCourse.id] ?? [])

      const commitCourseResult = await commitCourse(
        context,
        courseCode,
        dbhCourses,
        dbhGrades,
        ntnuScrapeResult,
        existingCourse,
        existingOfferingsForCourse,
        existingGradeDistributionsForCourse,
        faculties,
        departments
      )
      if (commitCourseResult.success === false) {
        continue
      }

      creditReductionsByCourseCode[courseCode] = commitCourseResult.creditReductions
    } catch (error) {
      console.error(`Failed syncing course ${courseCode}`, error)
    }
  }

  console.log("Syncing credit reductions...")

  // Credit reductions are written after every course exists, so both courses in the relation are present.
  const coursesAfterSync = await context.courseService.findAll(context.dbHandle)
  await commitCreditReductions(context, creditReductionsByCourseCode, coursesAfterSync)
}

function readNtnuCoursesByCode() {
  const scrapeRecords = readJsonLines(NTNU_COURSES_FILENAME, NtnuCourseScrapeRecordSchema)
  const ntnuCoursesByCode = new Map<string, NtnuCourseScrapeRecord>()

  for (const scrapeRecord of scrapeRecords) {
    const existingRecord = ntnuCoursesByCode.get(scrapeRecord.code)
    if (existingRecord === undefined) {
      ntnuCoursesByCode.set(scrapeRecord.code, scrapeRecord)
      continue
    }

    ntnuCoursesByCode.set(scrapeRecord.code, mergeNtnuCourseScrapeRecords(existingRecord, scrapeRecord))
  }

  return ntnuCoursesByCode
}

/**
 * Stage appends one JSONL record per scrape attempt, so a course can appear more than once.
 * That happens when an earlier attempt stored some years but omitted latestYearCheckedForNtnuData,
 * and a later stage run retried the course. Keeping only the last record would drop years that
 * only the earlier attempt scraped. This merge keeps the union of academic years, prefers the
 * later scrape for the same year, and keeps a finished marker if either attempt completed.
 */
function mergeNtnuCourseScrapeRecords(
  earlierRecord: NtnuCourseScrapeRecord,
  laterRecord: NtnuCourseScrapeRecord
): NtnuCourseScrapeRecord {
  const scrapeResultsByAcademicYear = new Map(
    earlierRecord.ntnuScrapeResult.academicYearPageScrapeResults.map((scrapeResult) => [
      scrapeResult.academicYear,
      scrapeResult,
    ])
  )

  for (const scrapeResult of laterRecord.ntnuScrapeResult.academicYearPageScrapeResults) {
    scrapeResultsByAcademicYear.set(scrapeResult.academicYear, scrapeResult)
  }

  return {
    code: laterRecord.code,
    ntnuScrapeResult: {
      academicYearPageScrapeResults: Array.from(scrapeResultsByAcademicYear.values()),
      latestYearCheckedForNtnuData:
        laterRecord.ntnuScrapeResult.latestYearCheckedForNtnuData ??
        earlierRecord.ntnuScrapeResult.latestYearCheckedForNtnuData,
    },
  }
}
