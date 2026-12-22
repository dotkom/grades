import { z } from "zod"
import {
  SemesterSchema,
  stripOrgUnitNameSuffix,
  StudyLevelSchema,
  TeachingLanguageSchema,
} from "../../modules/course/course-types"
import {
  DbhDepartmentCodeSchema,
  DbhFacultyCodeSchema,
  OrgUnitValidToSchema,
  parseGradeString,
  parseSemester,
  parseStatus,
  parseStudyLevel,
  parseTeachingLanguage,
} from "./dbh-parsers"

export const DbhCourseStatusSchema = z.enum(["ACTIVE", "NEW", "DISCONTINUED"])
export type DbhCourseStatus = z.infer<typeof DbhCourseStatusSchema>

export const DbhGradeSchema = z.enum(["A", "B", "C", "D", "E", "F", "PASSED", "FAILED", "BLANK", "ABSENT"])
export type DbhGrade = z.infer<typeof DbhGradeSchema>

// Table field information avaiable at
// https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon/208
const ApiCourseSchema = z.object({
  Avdelingskode: z.coerce.number(),
  Årstall: z.coerce.number(),
  Semester: z.coerce.number(),
  Emnekode: z.coerce.string(),
  Emnenavn: z.coerce.string(),
  Nivåkode: z.coerce.string(), // Is sometimes a number for old timey courses where level is null
  Studiepoeng: z.coerce.number(),
  Status: z.coerce.number(),
  "Underv.språk": z.coerce.string(),
})

export const DbhCourseRecordSchema = ApiCourseSchema.transform((input) => {
  return {
    year: input.Årstall,
    semester: parseSemester(input.Semester),
    code: normalizeDbhCourseCode(input.Emnekode),
    nameNo: input.Emnenavn,
    studyLevel: parseStudyLevel(input.Nivåkode),
    teachingLanguage: parseTeachingLanguage(input["Underv.språk"]),
    status: parseStatus(input.Status),
    facultyCode: DbhFacultyCodeSchema.parse(input.Avdelingskode),
    departmentCode: DbhDepartmentCodeSchema.parse(input.Avdelingskode),
    credits: input.Studiepoeng,
  }
})

export type DbhCourseRecord = z.infer<typeof DbhCourseRecordSchema>

export const StoredDbhCourseRecordSchema = z.object({
  year: z.number(),
  semester: SemesterSchema.nullable(),
  code: z.string(),
  nameNo: z.string(),
  studyLevel: StudyLevelSchema,
  teachingLanguage: TeachingLanguageSchema.nullable(),
  status: DbhCourseStatusSchema.nullable(),
  facultyCode: z.number(),
  departmentCode: z.number(),
  credits: z.number(),
})

// Table field information avaiable at
// https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon/308
const ApiGradeSchema = z.object({
  Emnekode: z.coerce.string(),
  Karakter: z.coerce.string(),
  Årstall: z.coerce.number(),
  Semester: z.coerce.number(),
  Avdelingskode: z.coerce.number(),
  "Antall kandidater totalt": z.coerce.number(),
})

export const ParsedDbhSemesterGradeSchema = ApiGradeSchema.transform((input) => {
  return {
    courseCode: normalizeDbhCourseCode(input.Emnekode),
    year: input.Årstall,
    grade: parseGradeString(input.Karakter),
    semester: parseSemester(input.Semester),
    count: input["Antall kandidater totalt"],
  }
})
export type ParsedDbhSemesterGrade = z.infer<typeof ParsedDbhSemesterGradeSchema>

export const DbhSemesterGradeSchema = z.object({
  courseCode: z.string(),
  year: z.number(),
  count: z.number(),
  semester: SemesterSchema,
  grade: DbhGradeSchema.exclude(["BLANK", "ABSENT"]),
})
export type DbhSemesterGrade = z.infer<typeof DbhSemesterGradeSchema>

export const DbhOrgUnitSchema = z
  .object({
    Avdelingskode: z.coerce.number(),
    Avdelingsnavn: z.string(),
    "fagkode avdeling": z.string(),
    Fakultetskode: z.coerce.number(),
    Fakultetsnavn: z.string(),
    "Gyldig til": z.coerce.number(),
  })
  .transform((input) => {
    return {
      departmentCode: input.Avdelingskode,
      departmentName: stripOrgUnitNameSuffix(input.Avdelingsnavn),
      subjectCode: input["fagkode avdeling"],
      facultyCode: DbhFacultyCodeSchema.parse(input.Fakultetskode),
      facultyName: stripOrgUnitNameSuffix(input.Fakultetsnavn),
      validTo: OrgUnitValidToSchema.parse(input["Gyldig til"]),
    }
  })
export type DbhOrgUnit = z.infer<typeof DbhOrgUnitSchema>

/**
 * Removes versioning from DBH course codes, e.g. "TDT4100-1" becomes "TDT4100"
 */
export function normalizeDbhCourseCode(code: string): string {
  const lastDashIndex = code.lastIndexOf("-")
  if (lastDashIndex === -1) {
    return code
  }

  return code.slice(0, lastDashIndex)
}
