import pLimit from "p-limit"
import type { Course, CourseOffering } from "../../modules/course/course-types"
import type { DbhCourseRecord, DbhSemesterGrade } from "../dbh/dbh-types"
import { createAppendWriter, NTNU_COURSES_FILENAME, readJsonLines } from "../files"
import { NtnuCourseScrapeRecordSchema, type NtnuCourseScrapeResult } from "../ntnu/ntnu-course-page-scraper"
import { listCourseCodesToSync } from "../resolve/course-codes"
import { getCourseDbhView } from "../resolve/course-dbh-view"
import type { SyncContext } from "../sync"

const SCRAPE_CONCURRENCY = 4

export async function stageNtnuCourses(
  context: SyncContext,
  dbhCourses: DbhCourseRecord[],
  dbhGrades: DbhSemesterGrade[]
) {
  const scrapedCourseRecords = readJsonLines(NTNU_COURSES_FILENAME, NtnuCourseScrapeRecordSchema)
  // A finished scrape always records latestYearCheckedForNtnuData. Failed fetches omit it,
  // so those courses are scraped again on the next stage run.
  const finishedCourseCodes = new Set(
    scrapedCourseRecords
      .filter((scrapeRecord) => isNtnuScrapeFinished(scrapeRecord.ntnuScrapeResult))
      .map((scrapeRecord) => scrapeRecord.code)
  )

  // Only scrape courses that are not already scraped, so the stage can be restarted without re-scraping all courses.
  const courseCodesToScrape = listCourseCodesToSync(dbhGrades).filter(
    (courseCode) => !finishedCourseCodes.has(courseCode)
  )

  const existingCourses = await context.courseService.findAll(context.dbHandle)
  const existingCourseOfferings = await context.courseService.findAllCourseOfferings(context.dbHandle)
  const existingCourseByCode = new Map(existingCourses.map((course) => [course.code, course]))
  const existingCourseOfferingsByCourseId = Object.groupBy(
    existingCourseOfferings,
    (courseOffering) => courseOffering.courseId
  )

  const appendNtnuCourse = createAppendWriter(NTNU_COURSES_FILENAME)
  const limit = pLimit(SCRAPE_CONCURRENCY)

  await Promise.all(
    courseCodesToScrape.map((courseCode) =>
      limit(async () => {
        try {
          await scrapeAndStoreCourse(
            context,
            courseCode,
            dbhCourses,
            dbhGrades,
            existingCourseByCode,
            existingCourseOfferingsByCourseId,
            appendNtnuCourse
          )
        } catch (error) {
          console.error(`Failed syncing course ${courseCode}`, error)
        }
      })
    )
  )
}

async function scrapeAndStoreCourse(
  context: SyncContext,
  courseCode: string,
  dbhCourses: DbhCourseRecord[],
  dbhGrades: DbhSemesterGrade[],
  existingCourseByCode: Map<string, Course>,
  existingCourseOfferingsByCourseId: Partial<Record<string, CourseOffering[]>>,
  appendNtnuCourse: (record: unknown) => Promise<void>
) {
  const courseDbhView = getCourseDbhView(courseCode, dbhCourses, dbhGrades)
  if (courseDbhView === null) {
    return
  }

  const existingCourse = existingCourseByCode.get(courseCode)
  const ntnuScrapeResult = await context.ntnuCoursePageScraper.scrape(
    courseCode,
    existingCourse?.latestYearCheckedForNtnuData ?? undefined,
    courseDbhView.taughtTo ?? undefined,
    existingCourse === undefined
      ? []
      : (existingCourseOfferingsByCourseId[existingCourse.id] ?? []).map((offering) => offering.academicYear)
  )

  await appendNtnuCourse({
    code: courseCode,
    ntnuScrapeResult,
  })

  if (!isNtnuScrapeFinished(ntnuScrapeResult)) {
    console.error(`NTNU scrape for ${courseCode} did not finish. It will be retried on the next stage run.`)
  }
}

function isNtnuScrapeFinished(ntnuScrapeResult: NtnuCourseScrapeResult) {
  return ntnuScrapeResult.latestYearCheckedForNtnuData !== undefined
}
