import * as z from "zod"
import { buildLevelFilter, filterSchema, institutionFilter, taskFilter } from "./dbh-filters"
import {
  DbhCourseRecordSchema,
  DbhOrgUnitSchema,
  ParsedDbhSemesterGradeSchema,
  type DbhCourseRecord,
  type DbhOrgUnit,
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

const DBH_TABLE_IDS = {
  course: 208,
  grades: 308,
  faculties: 210,
  departments: 210,
} as const

type DbhTable = keyof typeof DBH_TABLE_IDS

/**
API documentation can be found at:
https://dbh.hkdir.no/static/files/dokumenter/api/api_dokumentasjon.pdf

Or table documentation found at:
https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon
*/
export interface DbhService {
  getAllDbhGrades: () => Promise<DbhSemesterGrade[]>
  getAllCourseRecords: () => Promise<DbhCourseRecord[]>
  getAllFaculties: () => Promise<DbhOrgUnit[]>
  getAllDepartments: () => Promise<DbhOrgUnit[]>
}

export function getDbhService(): DbhService {
  return {
    async getAllDbhGrades() {
      const groupBy = ["Institusjonskode", "Emnekode", "Karakter", "Årstall", "Semester", "Avdelingskode"]
      const sortBy = ["Emnekode", "Årstall", "Semester"]
      const filters = [institutionFilter]

      const dbhGrades = await fetchData("grades", sortBy, { groupBy, filters })
      const parsedDbhGrades = z.array(ParsedDbhSemesterGradeSchema).parse(dbhGrades)

      return parsedDbhGrades.filter(isValidDbhGrade)
    },
    async getAllCourseRecords() {
      const sortBy = ["Emnekode", "Årstall", "Semester"]
      const filters = [institutionFilter, taskFilter]

      const courses = await fetchData("course", sortBy, { filters })

      return z.array(DbhCourseRecordSchema).parse(courses)
    },
    async getAllFaculties() {
      const sortBy = ["Gyldig til"]
      const filters = [
        institutionFilter,
        buildLevelFilter({
          values: ["2"],
          exclude: [],
        }),
      ]

      const rawFaculties = await fetchData("faculties", sortBy, { filters })
      return z.array(DbhOrgUnitSchema).parse(rawFaculties)
    },
    async getAllDepartments() {
      const sortBy = ["Gyldig til"]
      const filters = [
        institutionFilter,
        buildLevelFilter({
          values: ["3"],
          exclude: [],
        }),
      ]

      const rawDepartments = await fetchData("departments", sortBy, { filters })
      return z.array(DbhOrgUnitSchema).parse(rawDepartments)
    },
  }

  async function fetchData(
    dataSource: DbhTable,
    sortBy: string[],
    options?: {
      groupBy?: string[]
      filters?: z.infer<typeof filterSchema>[]
    }
  ) {
    const tableId = DBH_TABLE_IDS[dataSource]

    const query = QuerySchema.parse({
      tabell_id: tableId,
      sortBy,
      ...(options?.filters !== undefined ? { filter: options.filters } : {}),
      ...(options?.groupBy !== undefined ? { groupBy: options.groupBy } : {}),
      ...(options?.groupBy === undefined || options?.groupBy.length === 0 ? { variabler: ["*"] } : {}),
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
