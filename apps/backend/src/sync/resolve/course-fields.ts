import { getCurrentAcademicYear } from "@grades/utils"
import type { CourseCampus, StudyLevel, TeachingLanguage } from "@grades/backend/course"
import type {
  CourseCode,
  CourseOffering,
  CourseOfferingWrite,
  CourseWrite,
  Department,
  Faculty,
  GradeType,
  Semester,
} from "../../modules/course/course-types"
import { SemesterSchema, StudyLevelSchema } from "../../modules/course/course-types"
import type { DbhCourseRecord } from "../dbh/dbh-types"
import type { NtnuCourse } from "../ntnu/course-page-parser"
import type { NtnuCourseAcademicYearPageScrapeResult, NtnuCourseScrapeResult } from "../ntnu/ntnu-course-page-scraper"

export type CourseSyncData = {
  code: CourseCode
  dbhCourseRecords: DbhCourseRecord[]
  ntnuCourse: NtnuCourseScrapeResult
  taughtFrom: number
  taughtTo: number | null
  faculties: Faculty[]
  departments: Department[]
  gradeType: GradeType
  existingOfferings: CourseOffering[]
}

export function buildCourseUpdatePatch(data: CourseSyncData): Partial<CourseWrite> {
  const courseOfferings = buildCourseOfferingWrites(data)

  const updatePatch: Partial<CourseWrite> = {
    firstYearTaught: data.taughtFrom > 0 ? data.taughtFrom : undefined,
    lastYearTaught: data.taughtTo,
    gradeType: data.gradeType,
  }

  if (courseOfferings.length > 0) {
    updatePatch.courseOfferings = courseOfferings
  }

  if (data.ntnuCourse.latestYearCheckedForNtnuData !== undefined) {
    updatePatch.latestYearCheckedForNtnuData = data.ntnuCourse.latestYearCheckedForNtnuData
  }

  return updatePatch
}

export function buildCourseCreateWrite(data: CourseSyncData): CourseWrite | null {
  const courseOfferings = buildCourseOfferingWrites(data)
  const fallbackOffering = courseOfferings.length === 0 ? buildFallbackCourseOfferingWrite(data) : null
  const offeringsToCreate = fallbackOffering === null ? courseOfferings : [fallbackOffering]
  const latestOffering = offeringsToCreate.toSorted((left, right) => right.academicYear - left.academicYear).at(0)

  if (latestOffering === undefined || latestOffering.nameNo === "") {
    return null
  }

  return {
    code: data.code,
    firstYearTaught: data.taughtFrom,
    lastYearTaught: data.taughtTo,
    gradeType: data.gradeType,
    averageGradeLastThreeYears: 0,
    passRateLastThreeYears: 0,
    candidateCount: 0,
    latestYearCheckedForNtnuData: data.ntnuCourse.latestYearCheckedForNtnuData ?? null,
    courseOfferings: offeringsToCreate,
  }
}

function buildCourseOfferingWrites(data: CourseSyncData): CourseOfferingWrite[] {
  return data.ntnuCourse.academicYearPageScrapeResults.flatMap((scrapeResult) => {
    const offering = buildCourseOfferingWrite(data, scrapeResult)
    if (offering === null) {
      return []
    }

    return [offering]
  })
}

function buildCourseOfferingWrite(
  data: CourseSyncData,
  scrapeResult: NtnuCourseAcademicYearPageScrapeResult
): CourseOfferingWrite | null {
  const existingOffering = data.existingOfferings.find(
    (offering) => offering.academicYear === scrapeResult.academicYear
  )
  const dbhCourseRecordsForYear = getDbhCourseRecordsForAcademicYear(data.dbhCourseRecords, scrapeResult.academicYear)
  const latestDbhCourseRecordForYear = getLatestDbhCourseRecord(dbhCourseRecordsForYear)
  const latestDbhCourseRecord = getLatestDbhCourseRecord(data.dbhCourseRecords)
  const resolved = resolveOfferingSourceData(
    scrapeResult.no,
    scrapeResult.en,
    latestDbhCourseRecordForYear ?? latestDbhCourseRecord,
    dbhCourseRecordsForYear,
    existingOffering
  )

  const { faculty, department } = findFacultyAndDepartment(
    latestDbhCourseRecordForYear ?? latestDbhCourseRecord,
    data.faculties,
    data.departments
  )

  return toCourseOfferingWrite(scrapeResult.academicYear, resolved, faculty, department, existingOffering)
}

function buildFallbackCourseOfferingWrite(data: CourseSyncData): CourseOfferingWrite | null {
  const latestDbhCourseRecord = getLatestDbhCourseRecord(data.dbhCourseRecords)
  const academicYear =
    latestDbhCourseRecord === undefined
      ? (data.taughtTo ?? getCurrentAcademicYear())
      : getAcademicYearForDbhRecord(latestDbhCourseRecord)
  const dbhCourseRecordsForYear = getDbhCourseRecordsForAcademicYear(data.dbhCourseRecords, academicYear)
  const resolved = resolveOfferingSourceData(null, null, latestDbhCourseRecord, dbhCourseRecordsForYear, undefined)

  const { faculty, department } = findFacultyAndDepartment(latestDbhCourseRecord, data.faculties, data.departments)

  return toCourseOfferingWrite(academicYear, resolved, faculty, department)
}

function toCourseOfferingWrite(
  academicYear: number,
  resolved: ResolvedOfferingSourceData,
  faculty: Faculty | undefined,
  department: Department | undefined,
  existingOffering?: CourseOffering
): CourseOfferingWrite | null {
  if (resolved.nameNo === undefined || resolved.nameNo === "") {
    return null
  }

  return {
    academicYear,
    nameNo: resolved.nameNo,
    nameEn: resolved.nameEn ?? existingOffering?.nameEn ?? null,
    credits: resolved.credits ?? existingOffering?.credits ?? null,
    studyLevel: resolved.studyLevel ?? existingOffering?.studyLevel ?? StudyLevelSchema.enum.UNKNOWN,
    taughtSemesters: resolved.taughtSemesters ?? existingOffering?.taughtSemesters ?? [],
    teachingLanguages: resolved.teachingLanguages ?? existingOffering?.teachingLanguages ?? [],
    campuses: resolved.campuses ?? existingOffering?.campuses ?? [],
    contentNo: resolved.contentNo ?? existingOffering?.contentNo ?? null,
    contentEn: resolved.contentEn ?? existingOffering?.contentEn ?? null,
    learningOutcomesNo: resolved.learningOutcomesNo ?? existingOffering?.learningOutcomesNo ?? null,
    learningOutcomesEn: resolved.learningOutcomesEn ?? existingOffering?.learningOutcomesEn ?? null,
    teachingMethodsNo: resolved.teachingMethodsNo ?? existingOffering?.teachingMethodsNo ?? null,
    teachingMethodsEn: resolved.teachingMethodsEn ?? existingOffering?.teachingMethodsEn ?? null,
    examTypeNo: resolved.examTypeNo ?? existingOffering?.examTypeNo ?? null,
    examTypeEn: resolved.examTypeEn ?? existingOffering?.examTypeEn ?? null,
    facultyId: faculty?.id ?? existingOffering?.facultyId ?? null,
    departmentId: department?.id ?? existingOffering?.departmentId ?? null,
  }
}

type ResolvedOfferingSourceData = Partial<
  Pick<
    CourseOfferingWrite,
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
function resolveOfferingSourceData(
  no: NtnuCourse | null,
  en: NtnuCourse | null,
  dbh: DbhCourseRecord | undefined,
  dbhCourseRecordsForYear: DbhCourseRecord[],
  existingOffering: CourseOffering | undefined
): ResolvedOfferingSourceData {
  const dbhSemesters = getDbhSemesters(dbhCourseRecordsForYear)
  const dbhTeachingLanguage = dbh?.teachingLanguage

  let studyLevel: StudyLevel | undefined

  if (no !== null && no.studyLevel !== StudyLevelSchema.enum.UNKNOWN) {
    studyLevel = no.studyLevel
  } else if (en !== null && en.studyLevel !== StudyLevelSchema.enum.UNKNOWN) {
    studyLevel = en.studyLevel
  } else if (dbh !== undefined && dbh.studyLevel !== StudyLevelSchema.enum.UNKNOWN) {
    studyLevel = dbh.studyLevel
  }

  let taughtSemesters: Semester[] | undefined
  const ntnuTaughtSemesters = getPreferredNtnuTaughtSemesters(no, en)

  if (ntnuTaughtSemesters.length > 0) {
    taughtSemesters = ntnuTaughtSemesters
  } else if (dbhSemesters.length > 0) {
    taughtSemesters = dbhSemesters
  }

  // Summer is only for grades. A course is never officially taught in the summer
  taughtSemesters = taughtSemesters?.filter((semester) => semester !== SemesterSchema.enum.SUMMER)

  let teachingLanguages: TeachingLanguage[] | undefined

  if (no !== null && no.teachingLanguages.length > 0) {
    teachingLanguages = no.teachingLanguages
  } else if (en !== null && en.teachingLanguages.length > 0) {
    teachingLanguages = en.teachingLanguages
  } else if (dbhTeachingLanguage != null) {
    teachingLanguages = [dbhTeachingLanguage]
  }

  let campuses: CourseCampus[] | undefined

  if (no !== null && no.campuses.length > 0) {
    campuses = no.campuses
  } else if (en !== null && en.campuses.length > 0) {
    campuses = en.campuses
  }

  return {
    nameNo: no?.name || dbh?.nameNo || existingOffering?.nameNo || undefined,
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

function getPreferredNtnuTaughtSemesters(no: NtnuCourse | null, en: NtnuCourse | null): Semester[] {
  const taughtSemestersNo = no?.taughtSemesters ?? []
  const taughtSemestersEn = en?.taughtSemesters ?? []

  if (taughtSemestersNo.length > 0) {
    return taughtSemestersNo
  } else if (taughtSemestersEn.length > 0) {
    return taughtSemestersEn
  }

  return []
}

function getDbhCourseRecordsForAcademicYear(dbhCourseRecords: DbhCourseRecord[], academicYear: number) {
  return dbhCourseRecords.filter((record) => getAcademicYearForDbhRecord(record) === academicYear)
}

function getAcademicYearForDbhRecord(record: DbhCourseRecord): number {
  if (record.semester === SemesterSchema.enum.SPRING) {
    return record.year - 1
  }

  return record.year
}

function getLatestDbhCourseRecord(dbhCourseRecords: DbhCourseRecord[]): DbhCourseRecord | undefined {
  return dbhCourseRecords.toSorted(compareDbhCourseRecords).at(-1)
}

function compareDbhCourseRecords(left: DbhCourseRecord, right: DbhCourseRecord): number {
  if (left.year !== right.year) {
    return left.year - right.year
  }

  return getSemesterSortValue(left.semester) - getSemesterSortValue(right.semester)
}

function getSemesterSortValue(semester: DbhCourseRecord["semester"]): number {
  if (semester === SemesterSchema.enum.SPRING) {
    return 1
  }

  if (semester === SemesterSchema.enum.SUMMER) {
    return 2
  }

  if (semester === SemesterSchema.enum.AUTUMN) {
    return 3
  }

  return 0
}

function getDbhSemesters(dbhCourseRecords: DbhCourseRecord[]): Semester[] {
  const semesters = dbhCourseRecords.flatMap((record) => {
    if (record.semester === null) {
      return []
    }

    return [record.semester]
  })

  return Array.from(new Set(semesters))
}

function findFacultyAndDepartment(
  dbhCourseRecord: DbhCourseRecord | undefined,
  faculties: Faculty[],
  departments: Department[]
) {
  if (dbhCourseRecord === undefined) {
    return { faculty: undefined, department: undefined }
  }

  return {
    faculty: faculties.find((faculty) => faculty.code === dbhCourseRecord.facultyCode),
    department: departments.find((department) => department.code === dbhCourseRecord.departmentCode),
  }
}
