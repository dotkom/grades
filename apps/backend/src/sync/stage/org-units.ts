import * as z from "zod"
import type { DbhOrgUnit } from "../dbh/dbh-types"
import { ORG_UNITS_FILENAME, writeJson } from "../files"
import type { NtnuOrgUnit } from "../ntnu/ntnu-organizations-parser"
import type { NtnuOrganizationsScraper, NtnuOrganizationsScrapeResult } from "../ntnu/ntnu-organizations-scraper"
import type { SyncContext } from "../sync"

export async function stageOrgUnits(context: SyncContext) {
  const dbhDepartments = await context.dbhService.getAllDepartments()
  const dbhFaculties = await context.dbhService.getAllFaculties()

  const ntnuOrganizations = await context.ntnuOrganizationsPageScraper.scrape()

  const orgUnitsToStage: StagedOrgUnit[] = []
  for (const dbhDepartment of dbhDepartments) {
    const nameNo = dbhDepartment.departmentName
    const nameEn = await findEnglishOrgUnitName(nameNo, ntnuOrganizations, context.ntnuOrganizationsPageScraper)

    orgUnitsToStage.push({
      type: OrgUnitType.DEPARTMENT,
      nameNo,
      nameEn,
      code: dbhDepartment.departmentCode,
      lastValidYear: getLastValidYear(dbhDepartment),
      facultyCode: dbhDepartment.facultyCode,
    })
  }

  for (const dbhFaculty of dbhFaculties) {
    const nameNo = dbhFaculty.facultyName
    const nameEn = await findEnglishOrgUnitName(nameNo, ntnuOrganizations, context.ntnuOrganizationsPageScraper)

    orgUnitsToStage.push({
      type: OrgUnitType.FACULTY,
      nameNo,
      nameEn,
      lastValidYear: getLastValidYear(dbhFaculty),
      code: dbhFaculty.facultyCode,
    })
  }

  writeJson(ORG_UNITS_FILENAME, orgUnitsToStage)
  return orgUnitsToStage
}

/**
 * DBH only provides norwegian names for organizations. So we scrape ntnu for a list of organizations,
 * and compare ntnu's norwegian organization names with dbh's to get the ntnu organization url slug.
 * If we can't find an english organization with the same slug, we scrape the norwegian organization page to find the english url.
 */
async function findEnglishOrgUnitName(
  norwegianName: string,
  ntnuOrganizations: NtnuOrganizationsScrapeResult,
  ntnuOrganizationsPageScraper: NtnuOrganizationsScraper
): Promise<string | null> {
  const matchingNo = ntnuOrganizations.no.find(
    (ntnuOrgUnitNo) => ntnuOrgUnitNo.name.toLowerCase() === norwegianName.toLowerCase()
  )
  if (matchingNo === undefined) {
    return null
  }

  const matchingEnBySlug = ntnuOrganizations.en.find(
    (ntnuOrgUnitEn) => getNtnuOrgUnitId(ntnuOrgUnitEn) === getNtnuOrgUnitId(matchingNo)
  )
  if (matchingEnBySlug !== undefined) {
    return matchingEnBySlug.name
  }

  const englishUrl = await ntnuOrganizationsPageScraper.findEnglishUrl(matchingNo.url)
  if (englishUrl === null) {
    return null
  }

  const matchingEnByUrl = ntnuOrganizations.en.find(
    (ntnuOrgUnitEn) => getNtnuOrgUnitId(ntnuOrgUnitEn) === getNtnuOrgUnitId({ url: englishUrl })
  )
  if (matchingEnByUrl === undefined) {
    return null
  }

  return matchingEnByUrl.name
}

/**
 * Extracts the org unit id from the url.
 * `https://www.ntnu.no/kit` => `kit`
 * `https://www.ntnu.edu/kit` => `kit`
 */
function getNtnuOrgUnitId(orgUnit: Pick<NtnuOrgUnit, "url">) {
  const id = orgUnit.url.split("/").at(-1)
  if (id === undefined) {
    throw new Error(`Could not extract id from org unit url ${orgUnit.url}`)
  }

  return id
}

/**
 * DBH logs `validTo` using both year and semester. We don't need that much granularity,
 * so we only store the last year it is valid for
 */
function getLastValidYear(dbhOrgUnit: DbhOrgUnit) {
  if (dbhOrgUnit.validTo === null) {
    return null
  }

  return dbhOrgUnit.validTo.year
}

export const OrgUnitType = {
  FACULTY: "FACULTY",
  DEPARTMENT: "DEPARTMENT",
} as const

const StagedFacultySchema = z.object({
  type: z.literal(OrgUnitType.FACULTY),
  code: z.number(),
  nameNo: z.string(),
  nameEn: z.string().nullable(),
  lastValidYear: z.int().nullable(),
})

const StagedDepartmentSchema = z.object({
  type: z.literal(OrgUnitType.DEPARTMENT),
  code: z.number(),
  nameNo: z.string(),
  nameEn: z.string().nullable(),
  lastValidYear: z.int().nullable(),
  facultyCode: z.number(),
})

export const StagedOrgUnitSchema = z.discriminatedUnion("type", [StagedFacultySchema, StagedDepartmentSchema])
export type StagedOrgUnit = z.infer<typeof StagedOrgUnitSchema>
