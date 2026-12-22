import { fetchPage } from "./fetch-page"
import { parseNtnuOrganizations, parseNtnuOrgUnitEnglishUrl, type NtnuOrgUnit } from "./ntnu-organizations-parser"

const NTNU_ORGANIZATIONS_URL_NO = "https://i.ntnu.no/organisasjon"
const NTNU_ORGANIZATIONS_URL_EN = "https://i.ntnu.no/en/organisasjon"

export type NtnuOrganizationsScrapeResult = {
  no: NtnuOrgUnit[]
  en: NtnuOrgUnit[]
}

export interface NtnuOrganizationsScraper {
  scrape: () => Promise<NtnuOrganizationsScrapeResult>
  findEnglishUrl: (norwegianUrl: string) => Promise<string | null>
}

export function getNtnuOrganizationsScraper(): NtnuOrganizationsScraper {
  return {
    async scrape(): Promise<NtnuOrganizationsScrapeResult> {
      const noHtml = await fetchPage(NTNU_ORGANIZATIONS_URL_NO)
      const enHtml = await fetchPage(NTNU_ORGANIZATIONS_URL_EN)

      if (noHtml === null || enHtml === null) {
        throw new Error("Failed to scrape NTNU organizations")
      }

      const parsedNo = parseNtnuOrganizations(noHtml, "no")
      const parsedEn = parseNtnuOrganizations(enHtml, "en")

      return {
        no: parsedNo,
        en: parsedEn,
      }
    },
    async findEnglishUrl(norwegianUrl: string): Promise<string | null> {
      const noHtml = await fetchPage(norwegianUrl)
      if (noHtml === null) {
        return null
      }

      return parseNtnuOrgUnitEnglishUrl(noHtml)
    },
  }
}
