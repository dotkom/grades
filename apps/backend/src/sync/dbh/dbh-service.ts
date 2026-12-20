import * as z from "zod"
import { filterSchema, institutionFilter, taskFilter } from "./dbh-filters"
import {
  DbhCourseRecordSchema,
  ParsedDbhSemesterGradeSchema,
  type DbhCourseRecord,
  type DbhSemesterGrade,
  type ParsedDbhSemesterGrade,
} from "./dbh-types"

const BASE_URL = "https://dbh.hkdir.no"
const TABLE_BASE_URL = `${BASE_URL}/api/Tabeller/hentJSONTabellData`

const API_VERSION = 1
const STATUS_LINE = false // Should extra information about the API response be included?
const CODE_TEXT = true // Should names of related resources be included?
const DECIMAL_SEPERATOR = "."

const QuerySchema = z.object({
  tabell_id: z.number(),
  api_versjon: z.number().default(API_VERSION),
  statuslinje: z.string().default(STATUS_LINE ? "J" : "N"),
  kodetekst: z.string().default(CODE_TEXT ? "J" : "N"),
  desimal_seperator: z.string().default(DECIMAL_SEPERATOR),
  sortBy: z.array(z.string()).default([]),
  variabler: z.array(z.string()).optional(),
  filter: z.array(filterSchema).default([]),
  groupBy: z.array(z.string()).optional(),
  begrensning: z.coerce.string().optional(),
})

/**
API documentation can be found at:
https://dbh.hkdir.no/static/files/dokumenter/api/api_dokumentasjon.pdf

Or table documentation found at:
https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon
*/
export interface DbhService {
  getAllDbhGrades: () => Promise<DbhSemesterGrade[]>
  getAllCourseRecords: () => Promise<DbhCourseRecord[]>
}

export function getDbhService(): DbhService {
  return {
    async getAllDbhGrades() {
      const groupBy = ["Institusjonskode", "Emnekode", "Karakter", "Årstall", "Semester", "Avdelingskode"]
      const sortBy = ["Emnekode", "Årstall", "Semester"]
      const filters = [institutionFilter]

      const dbhGrades = await fetchData("grade", sortBy, { groupBy, filters })
      const parsedDbhGrades = z.array(ParsedDbhSemesterGradeSchema).parse(dbhGrades)

      return parsedDbhGrades.filter(isValidDbhGrade)
    },
    async getAllCourseRecords() {
      const sortBy = ["Emnekode", "Årstall", "Semester"]
      const filters = [institutionFilter, taskFilter]

      const courses = await fetchData("course", sortBy, { filters })

      return z.array(DbhCourseRecordSchema).parse(courses)
    },
  }

  async function fetchData(
    dataSource: "course" | "grade",
    sortBy: string[],
    options?: {
      groupBy?: string[]
      filters?: z.infer<typeof filterSchema>[]
    }
  ) {
    const tableId = dataSource === "course" ? 208 : 308

    const query = QuerySchema.parse({
      tabell_id: tableId,
      sortBy,
      ...(options?.filters !== undefined ? { filter: options.filters } : {}),
      ...(options?.groupBy !== undefined ? { groupBy: options.groupBy } : {}),
      ...(dataSource === "course" ? { variabler: ["*"] } : {}),
    })

    const res = await fetch(TABLE_BASE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(query),
    })

    if (res.status === 204) {
      return []
    }

    return await res.json()
  }

  function isValidDbhGrade(dbhGrade: ParsedDbhSemesterGrade): dbhGrade is DbhSemesterGrade {
    if (dbhGrade.semester === null) {
      return false
    }

    if (dbhGrade.grade === "BLANK" || dbhGrade.grade === "ABSENT") {
      return false
    }

    return true
  }
}
