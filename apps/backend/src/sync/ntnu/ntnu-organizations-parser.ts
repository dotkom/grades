import * as cheerio from "cheerio"
import { stripOrgUnitNameSuffix, type Locale } from "../../modules/course/course-types"

export type NtnuOrgUnit = {
  type: "DEPARTMENT" | "FACULTY"
  name: string
  url: string
}

const ORGANIZATIONS_PAGE_TRANSLATIONS = {
  facultiesAndDepartments: {
    no: "Fakulteter og institutter",
    en: "Faculties and Departments",
  },
} as const

export function parseNtnuOrganizations(html: string, locale: Locale): NtnuOrgUnit[] {
  const $ = cheerio.load(html)

  const orgUnitsParent = $(`h2:contains('${ORGANIZATIONS_PAGE_TRANSLATIONS.facultiesAndDepartments[locale]}')`).parent()
  const anchorElements = orgUnitsParent.find("a")

  const orgUnits: NtnuOrgUnit[] = []
  for (const anchor of anchorElements) {
    const name = $(anchor).text().trim()
    const url = $(anchor).attr("href")
    if (url === undefined) {
      throw new Error(`Org unit ${name} missing href`)
    }

    const parent = $(anchor).parent()
    const parentTagName = $(parent).prop("tagName")

    if (parentTagName === "LI") {
      orgUnits.push({
        type: "DEPARTMENT",
        name: normalizeOrgUnitName(name),
        url,
      })
    } else if (parentTagName === "H4") {
      orgUnits.push({
        type: "FACULTY",
        name: normalizeOrgUnitName(name),
        url,
      })
    } else {
      throw new Error(`Invalid org unit parent tagName: ${parentTagName}`)
    }
  }

  return orgUnits
}

export function parseNtnuOrgUnitEnglishUrl(html: string): string | null {
  const $ = cheerio.load(html)
  const englishLink = $('a[title^="English version:"]').attr("href")
  if (englishLink !== undefined) {
    return englishLink
  }

  return null
}

function normalizeOrgUnitName(name: string) {
  return stripOrgUnitNameSuffix(name).replace(/\s+/g, " ").trim()
}
