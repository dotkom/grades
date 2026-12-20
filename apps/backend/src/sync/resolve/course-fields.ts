import type { CourseCampus, StudyLevel, TeachingLanguage } from "@grades/backend/course"
import type {
  CourseCode,
  CourseWrite,
  Department,
  Faculty,
  GradeType,
  Semester,
} from "../../modules/course/course-types"
import type { DbhCourseRecord } from "../dbh/dbh-types"
import type { NtnuCourseScrapeResult } from "../ntnu/ntnu-course-page-scraper"

export type CourseSyncData = {
  code: CourseCode
  dbhCourseRecords: DbhCourseRecord[]
  ntnuCourse: NtnuCourseScrapeResult
  taughtFrom: number
  taughtTo: number | null
  faculty: Faculty | undefined
  department: Department | undefined
  gradeType: GradeType
}

export function buildCourseUpdatePatch(data: CourseSyncData): Partial<CourseWrite> {
  const resolved = resolveCourseSourceData(data.dbhCourseRecords, data.ntnuCourse)

  const updatePatch: Partial<CourseWrite> = {
    ...resolved,
    firstYearTaught: data.taughtFrom > 0 ? data.taughtFrom : undefined,
    lastYearTaught: data.taughtTo,
    facultyId: data.faculty?.id,
    departmentId: data.department?.id,
  }

  if (data.ntnuCourse.latestYearCheckedForNtnuData !== undefined) {
    updatePatch.latestYearCheckedForNtnuData = data.ntnuCourse.latestYearCheckedForNtnuData
  }

  return updatePatch
}

export function buildCourseCreateWrite(data: CourseSyncData): CourseWrite | null {
  const resolved = resolveCourseSourceData(data.dbhCourseRecords, data.ntnuCourse)

  if (!resolved.nameNo) {
    return null
  }

  return {
    code: data.code,
    nameNo: resolved.nameNo,
    nameEn: resolved.nameEn ?? null,

    facultyId: data.faculty?.id,
    departmentId: data.department?.id,

    firstYearTaught: data.taughtFrom,
    lastYearTaught: data.taughtTo,
    gradeType: data.gradeType,

    averageGradeLastThreeYears: 0,
    passRateLastThreeYears: 0,
    candidateCount: 0,

    credits: resolved.credits ?? null,
    studyLevel: resolved.studyLevel ?? "UNKNOWN",
    taughtSemesters: resolved.taughtSemesters ?? [],
    teachingLanguages: resolved.teachingLanguages ?? [],
    campuses: resolved.campuses ?? [],

    contentNo: resolved.contentNo ?? null,
    contentEn: resolved.contentEn ?? null,
    learningOutcomesNo: resolved.learningOutcomesNo ?? null,
    learningOutcomesEn: resolved.learningOutcomesEn ?? null,
    teachingMethodsNo: resolved.teachingMethodsNo ?? null,
    teachingMethodsEn: resolved.teachingMethodsEn ?? null,
    examTypeNo: resolved.examTypeNo ?? null,
    examTypeEn: resolved.examTypeEn ?? null,

    latestYearCheckedForNtnuData: data.ntnuCourse.latestYearCheckedForNtnuData ?? null,
  }
}

type ResolvedCourseSourceData = Partial<
  Pick<
    CourseWrite,
    | "nameNo"
    | "nameEn"
    | "credits"
    | "studyLevel"
    | "taughtSemesters"
    | "teachingLanguages"
    | "campuses"
    | "contentNo"
    | "contentEn"
    | "learningOutcomesNo"
    | "learningOutcomesEn"
    | "teachingMethodsNo"
    | "teachingMethodsEn"
    | "examTypeNo"
    | "examTypeEn"
  >
>

/**
 * Merges data from DBH and NTNU, prioritizing data from NTNU
 */
function resolveCourseSourceData(
  dbhCourseRecords: DbhCourseRecord[],
  ntnuCourse: NtnuCourseScrapeResult
): ResolvedCourseSourceData {
  const dbh = dbhCourseRecords.at(-1)
  const no = ntnuCourse.no
  const en = ntnuCourse.en

  // Take all semesters from DBH course records for the latest year we have course records for, as DBH only returns one course record per semester per year
  const dbhSemesters = getDbhSemestersForYear(dbh?.year, dbhCourseRecords)
  const dbhTeachingLanguage = dbh?.teachingLanguage

  let studyLevel: StudyLevel | undefined

  if (no && no.studyLevel !== "UNKNOWN") {
    studyLevel = no.studyLevel
  } else if (en && en.studyLevel !== "UNKNOWN") {
    studyLevel = en.studyLevel
  } else if (dbh && dbh.studyLevel !== "UNKNOWN") {
    studyLevel = dbh.studyLevel
  }

  let taughtSemesters: Semester[] | undefined

  const ntnuTaughtSemesters = getPreferredNtnuTaughtSemesters(ntnuCourse)

  if (ntnuTaughtSemesters.length > 0) {
    taughtSemesters = ntnuTaughtSemesters
  } else if (dbhSemesters.length > 0) {
    taughtSemesters = dbhSemesters
  }

  // Summer is only for grades. A course is never officially taught in the summer
  taughtSemesters = taughtSemesters?.filter((semester) => semester !== "SUMMER")

  let teachingLanguages: TeachingLanguage[] | undefined

  if (no?.teachingLanguages.length) {
    teachingLanguages = no.teachingLanguages
  } else if (en?.teachingLanguages.length) {
    teachingLanguages = en.teachingLanguages
  } else if (dbhTeachingLanguage) {
    teachingLanguages = [dbhTeachingLanguage]
  }

  let campuses: CourseCampus[] | undefined

  if (no?.campuses.length) {
    campuses = no.campuses
  } else if (en?.campuses.length) {
    campuses = en.campuses
  }

  return {
    nameNo: no?.name || dbh?.nameNo || undefined,
    nameEn: en?.name || undefined,
    credits: no?.credits ?? en?.credits ?? dbh?.credits ?? undefined,
    studyLevel,
    taughtSemesters,
    teachingLanguages,
    campuses,
    contentNo: no?.content || undefined,
    contentEn: en?.content || undefined,
    learningOutcomesNo: no?.learningOutcomes || undefined,
    learningOutcomesEn: en?.learningOutcomes || undefined,
    teachingMethodsNo: no?.teachingMethods || undefined,
    teachingMethodsEn: en?.teachingMethods || undefined,
    examTypeNo: no?.examType || undefined,
    examTypeEn: en?.examType || undefined,
  }
}

function getDbhSemestersForYear(year: number | undefined, dbhCourseRecords: DbhCourseRecord[]): Semester[] {
  if (!year || dbhCourseRecords.length === 0) {
    return []
  }

  const relevantCourseRecords = dbhCourseRecords.filter((record) => record.year === year && record.semester !== null)

  const semesters = relevantCourseRecords.map((record) => record.semester as Semester)

  return Array.from(new Set(semesters))
}

export function getPreferredNtnuTaughtSemesters(ntnuCourse: NtnuCourseScrapeResult): Semester[] {
  const taughtSemestersNo = ntnuCourse.no?.taughtSemesters ?? []
  const taughtSemestersEn = ntnuCourse.en?.taughtSemesters ?? []

  if (taughtSemestersNo.length > 0) {
    return taughtSemestersNo
  } else if (taughtSemestersEn.length > 0) {
    return taughtSemestersEn
  }

  return []
}
