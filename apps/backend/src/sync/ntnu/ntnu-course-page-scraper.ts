import { getCurrentUTC } from "@grades/utils"
import { z } from "zod"
import type { CourseCode, Locale } from "../../modules/course/course-types"
import { NtnuCourseSchema, parseNtnuCoursePage, type NtnuCoursePageParseResult } from "./course-page-parser"
import { fetchPage } from "./fetch-page"

const NTNU_BASE_URL_NO = "https://www.ntnu.no/studier/emner"
const NTNU_BASE_URL_EN = "https://www.ntnu.edu/studies/courses"

export const NtnuCourseScrapeResultSchema = z.object({
  no: NtnuCourseSchema.nullable(),
  en: NtnuCourseSchema.nullable(),
  /** Set only when we successfully completed a scrape attempt (found data or exhausted years without fetch errors). */
  latestYearCheckedForNtnuData: z.number().optional(),
})
export type NtnuCourseScrapeResult = z.infer<typeof NtnuCourseScrapeResultSchema>

export const NtnuCourseScrapeRecordSchema = z.object({
  code: z.string(),
  ntnuScrapeResult: NtnuCourseScrapeResultSchema,
})
export type NtnuCourseScrapeRecord = z.infer<typeof NtnuCourseScrapeRecordSchema>

export interface NtnuCoursePageScraper {
  scrape: (
    courseCode: CourseCode,
    latestYearCheckedForNtnuData?: number,
    lastYearTaught?: number
  ) => Promise<NtnuCourseScrapeResult>
}

export function getNtnuCoursePageScraper(): NtnuCoursePageScraper {
  return {
    async scrape(
      courseCode: CourseCode,
      latestYearCheckedForNtnuData?: number,
      lastYearTaught?: number
    ): Promise<NtnuCourseScrapeResult> {
      const yearsToTry = getYearsToTry(latestYearCheckedForNtnuData, lastYearTaught)
      const currentYear = getCurrentUTC().getUTCFullYear()

      let fallbackResult: NtnuCourseScrapeResult | null = null

      for (let i = 0; i < yearsToTry.length; i++) {
        const year = yearsToTry[i]

        try {
          const ntnuCourseData = await scrapeCourseForYear(courseCode, year)
          if (!ntnuCourseData) {
            continue
          }

          const currentResult: NtnuCourseScrapeResult = {
            no: ntnuCourseData.no.course,
            en: ntnuCourseData.en?.course ?? null,
            latestYearCheckedForNtnuData: currentYear,
          }

          // On discontinued courses, some years could have a "no longer taught" notice, meaning the course page could have no or very little data.
          // So if we encounter that notice, we store the current result as a fallback,
          // and keep trying up to 2 additional years to see if we can find a course page without the notice.
          // If we never find a course page without the notice, we return the fallback result, as that is the most recent data we found.
          if (!ntnuCourseData.no.hasNoLongerTaughtNotice) {
            return currentResult
          }

          if (!fallbackResult) {
            fallbackResult = currentResult

            // Only add extra years to try if we are currently checking the last or second to last year in the list, to avoid attempting too many years in total
            const shouldTryTwoMoreYears = year !== null && i >= yearsToTry.length - 2

            if (shouldTryTwoMoreYears) {
              const extraYears = [year - 1, year - 2].filter(
                (extraYear) => extraYear > 0 && !yearsToTry.includes(extraYear)
              )
              yearsToTry.push(...extraYears)
            }
          }
        } catch (error) {
          console.error(`Failed scraping Norwegian course page for ${courseCode} (${year ?? "latest"}):`, error)
          // Do not record latestYearCheckedForNtnuData on failed scrapes. Keep prior value so we retry the same years next time.
          return fallbackResult ?? { no: null, en: null }
        }
      }

      return (
        fallbackResult ?? {
          no: null,
          en: null,
          latestYearCheckedForNtnuData: currentYear,
        }
      )
    },
  }

  async function scrapeCourseForYear(courseCode: CourseCode, year: number | null) {
    const noHtml = await fetchPage(buildNtnuCoursePageUrl(courseCode, year, "no"))
    const parsedNo = noHtml ? parseNtnuCoursePage(noHtml, courseCode, "no") : null

    // Assuming that if there's no data in norwegian, there won't be any in english either.
    // So we only scrape the english page if we find data for the norwegian page.
    if (parsedNo === null) {
      return null
    }

    let parsedEn: NtnuCoursePageParseResult | null = null

    // Even if scraping the english page fails, we still want to return the norwegian page data
    try {
      const enHtml = await fetchPage(buildNtnuCoursePageUrl(courseCode, year, "en"))
      parsedEn = enHtml ? parseNtnuCoursePage(enHtml, courseCode, "en") : null
    } catch (error) {
      console.warn(`Failed scraping English course page for ${courseCode} (${year ?? "latest"}):`, error)
    }

    return {
      no: parsedNo,
      en: parsedEn,
    }
  }

  function getYearsToTry(latestYearCheckedForNtnuData?: number, lastYearTaught?: number): Array<number | null> {
    const currentYear = getCurrentUTC().getUTCFullYear()

    // 4 years is chosen as an arbitrary cutoff to avoid trying to scrape too many years back,
    // while still scraping enough years to find relevant data for most courses
    const defaultOldestYear = currentYear - 4

    let oldestYearToTry = defaultOldestYear

    if (latestYearCheckedForNtnuData !== undefined) {
      // Either try 4 years back, or stop at the oldest year we last checked
      oldestYearToTry = Math.max(defaultOldestYear, latestYearCheckedForNtnuData)
    }

    // Always try without year first, since the url without a year often returns the most recent course data
    const yearsToTry: Array<number | null> = [null]

    for (let year = currentYear; year >= oldestYearToTry; year--) {
      yearsToTry.push(year)
    }

    // If we have never scraped NTNU for this course before, also try the last year
    // the course was taught and the year before that, as those years are more likely to have data.
    if (latestYearCheckedForNtnuData === undefined && lastYearTaught && lastYearTaught > 0) {
      yearsToTry.push(lastYearTaught)

      if (lastYearTaught - 1 > 0) {
        yearsToTry.push(lastYearTaught - 1)
      }
    }

    return Array.from(new Set(yearsToTry))
  }

  function buildNtnuCoursePageUrl(courseCode: CourseCode, year: number | null, locale: Locale): string {
    const baseUrl = locale === "en" ? NTNU_BASE_URL_EN : NTNU_BASE_URL_NO
    let url = `${baseUrl}/${courseCode}`

    if (year !== null) {
      url += `/${year}`
    }

    return url
  }
}
