import { getCurrentAcademicYear, getCurrentUTC } from "@grades/utils"
import { z } from "zod"
import type { CourseCode, Locale } from "../../modules/course/course-types"
import {
  NtnuCourseSchema,
  parseNtnuCourseAcademicYears,
  parseNtnuCoursePage,
  type NtnuCoursePageParseResult,
} from "./course-page-parser"
import { fetchPage } from "./fetch-page"

const NTNU_BASE_URL_NO = "https://www.ntnu.no/studier/emner"
const NTNU_BASE_URL_EN = "https://www.ntnu.edu/studies/courses"

/**
 * After a course already has offerings, re-check NTNU for this many of the newest stored academic years.
 * Older stored years are left unchanged unless NTNU lists a year we don't have yet.
 */
const NEWEST_EXISTING_ACADEMIC_YEARS_TO_REFRESH = 2

export const NtnuCourseAcademicYearPageScrapeResultSchema = z.object({
  academicYear: z.number(),
  no: NtnuCourseSchema.nullable(),
  en: NtnuCourseSchema.nullable(),
})
export type NtnuCourseAcademicYearPageScrapeResult = z.infer<typeof NtnuCourseAcademicYearPageScrapeResultSchema>

export const NtnuCourseScrapeResultSchema = z.object({
  academicYearPageScrapeResults: z.array(NtnuCourseAcademicYearPageScrapeResultSchema),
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
    lastYearTaught?: number,
    existingAcademicYears?: number[]
  ) => Promise<NtnuCourseScrapeResult>
}

export function getNtnuCoursePageScraper(): NtnuCoursePageScraper {
  return {
    async scrape(
      courseCode: CourseCode,
      latestYearCheckedForNtnuData?: number,
      lastYearTaught?: number,
      existingAcademicYears: number[] = []
    ): Promise<NtnuCourseScrapeResult> {
      const currentYear = getCurrentUTC().getUTCFullYear()

      try {
        const probeResult = await probeForAcademicYears(
          courseCode,
          latestYearCheckedForNtnuData,
          lastYearTaught,
          existingAcademicYears
        )
        if (probeResult === null) {
          return {
            academicYearPageScrapeResults: [],
            latestYearCheckedForNtnuData: currentYear,
          }
        }

        const academicYearPageScrapeResults: NtnuCourseAcademicYearPageScrapeResult[] = []
        let didAnyYearFetchFail = false
        const academicYearsToScrape = getAcademicYearsToScrape(probeResult.academicYears, existingAcademicYears)

        for (const academicYear of academicYearsToScrape) {
          try {
            const result = await scrapeCourseForYear(
              courseCode,
              academicYear,
              academicYear === probeResult.hit?.academicYear ? probeResult.hit.htmlNo : undefined
            )
            if (result === null) {
              continue
            }

            academicYearPageScrapeResults.push({
              academicYear,
              no: result.no.course,
              en: result.en?.course ?? null,
            })
          } catch (error) {
            didAnyYearFetchFail = true
            console.error(`Failed scraping Norwegian course page for ${courseCode} (${academicYear}):`, error)
          }
        }

        if (didAnyYearFetchFail) {
          return {
            academicYearPageScrapeResults,
          }
        }

        return {
          academicYearPageScrapeResults,
          latestYearCheckedForNtnuData: currentYear,
        }
      } catch (error) {
        console.error(`Failed scraping NTNU course pages for ${courseCode}:`, error)
        return {
          academicYearPageScrapeResults: [],
        }
      }
    },
  }

  async function probeForAcademicYears(
    courseCode: CourseCode,
    latestYearCheckedForNtnuData?: number,
    lastYearTaught?: number,
    existingAcademicYears: number[] = []
  ): Promise<{
    academicYears: number[]
    hit: {
      academicYear: number
      htmlNo: string
    } | null
  } | null> {
    const yearsToTry = getYearsToTry(existingAcademicYears, latestYearCheckedForNtnuData, lastYearTaught)

    for (const year of yearsToTry) {
      const html = await fetchPage(buildNtnuCoursePageUrl(courseCode, year, "no"))
      const academicYears = html !== null ? parseNtnuCourseAcademicYears(html) : null
      if (html === null || academicYears === null) {
        continue
      }

      return {
        academicYears,
        hit: {
          academicYear: resolveProbeAcademicYear(courseCode, year, html, academicYears),
          htmlNo: html,
        },
      }
    }

    return null
  }

  async function scrapeCourseForYear(
    courseCode: CourseCode,
    year: number | null,
    alreadyScrapedNoHtml: string | undefined
  ) {
    const noHtml =
      alreadyScrapedNoHtml !== undefined
        ? alreadyScrapedNoHtml
        : await fetchPage(buildNtnuCoursePageUrl(courseCode, year, "no"))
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

  /**
   * Choose which NTNU dropdown years to scrape.
   * With no stored offerings, scrape every dropdown year.
   * Otherwise scrape missing years, the newest stored years, and any dropdown year newer than those.
   */
  function getAcademicYearsToScrape(ntnuAcademicYears: number[], existingAcademicYears: number[]): number[] {
    if (existingAcademicYears.length === 0) {
      return ntnuAcademicYears
    }

    const existingAcademicYearSet = new Set(existingAcademicYears)
    const newestExistingAcademicYears = getNewestExistingAcademicYears(existingAcademicYears)
    const newestExistingAcademicYearSet = new Set(newestExistingAcademicYears)
    const latestExistingAcademicYear = newestExistingAcademicYears[0]

    return ntnuAcademicYears.filter((academicYear) => {
      const isMissingOffering = !existingAcademicYearSet.has(academicYear)
      const isNewestExistingOffering = newestExistingAcademicYearSet.has(academicYear)
      const isNewerThanStoredOfferings =
        latestExistingAcademicYear !== undefined && academicYear > latestExistingAcademicYear

      return isMissingOffering || isNewestExistingOffering || isNewerThanStoredOfferings
    })
  }

  function getNewestExistingAcademicYears(existingAcademicYears: number[]): number[] {
    return [...existingAcademicYears]
      .sort((left, right) => right - left)
      .slice(0, NEWEST_EXISTING_ACADEMIC_YEARS_TO_REFRESH)
  }

  function resolveProbeAcademicYear(
    courseCode: CourseCode,
    year: number | null,
    html: string,
    academicYears: number[]
  ): number {
    if (year !== null) {
      return year
    }

    const parsedNo = parseNtnuCoursePage(html, courseCode, "no")
    const yearFetchedFor = parsedNo?.course?.yearFetchedFor
    if (yearFetchedFor != null) {
      return yearFetchedFor
    }

    return academicYears.at(0) ?? getCurrentAcademicYear()
  }

  function getYearsToTry(
    existingAcademicYears: number[],
    latestYearCheckedForNtnuData?: number,
    lastYearTaught?: number
  ): Array<number | null> {
    const currentAcademicYear = getCurrentAcademicYear()
    // Year NTNU started offering courses
    const oldestAcademicYearToTry = 1997

    // Most active courses match a url with no year, so we try that first.
    const yearsToTry: Array<number | null> = [null]

    yearsToTry.push(...getNewestExistingAcademicYears(existingAcademicYears))

    // Discontinued courses often have no dropdown on the current-year URL.
    // lastYearTaught is a calendar year, so also try the previous academic year for spring endings.
    if (lastYearTaught !== undefined && lastYearTaught > 0) {
      yearsToTry.push(lastYearTaught)

      if (lastYearTaught - 1 > 0) {
        yearsToTry.push(lastYearTaught - 1)
      }
    }

    yearsToTry.push(currentAcademicYear)
    yearsToTry.push(currentAcademicYear - 1)

    const hasExistingOfferings = existingAcademicYears.length > 0
    const hasCompletedNtnuCheck = latestYearCheckedForNtnuData !== undefined
    const shouldTryOlderYears = !hasExistingOfferings && !hasCompletedNtnuCheck

    if (shouldTryOlderYears) {
      for (let year = currentAcademicYear - 2; year >= oldestAcademicYearToTry; year--) {
        yearsToTry.push(year)
      }
    }

    return Array.from(new Set(yearsToTry.filter((year) => year === null || year > 0)))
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
