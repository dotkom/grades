import {
  CourseCampusSchema,
  CourseFilterSort,
  CourseFilterSortSchema,
  CourseListView,
  CourseListViewSchema,
  isDefaultCourseListSort,
  MinLetterGradeFilterSchema,
  PublicCourseFilterQuerySchema,
  resolvePublicCourseFilter,
  SemesterSchema,
  TeachingLanguageSchema,
  type PublicCourseFilterQuery,
} from "@grades/backend/course"
import { createSerializer, parseAsArrayOf, parseAsBoolean, parseAsString } from "nuqs/server"
import { parseAsStringEnumLowercase } from "../../lib/nuqs"

export type CourseFilterSortValue = `${CourseFilterSort}:${"asc" | "desc"}`

type CourseFilterSortOption = { value: CourseFilterSortValue; labelKey: string }

export const EMPTY_COURSE_FILTER_QUERY = {
  bySearch: "",
  bySemester: [],
  byTeachingLanguage: [],
  byCampus: [],
  byMinGrade: null,
  view: CourseListView.ALL,
} as const satisfies PublicCourseFilterQuery

export const CURRENT_FIRST_SORT_OPTION = {
  value: "ENROLLMENT_END:desc",
  labelKey: "currentFirst",
} as const satisfies CourseFilterSortOption

export const COURSE_FILTER_SORT_OPTIONS = [
  { value: "CANDIDATE_COUNT:desc", labelKey: "mostCandidates" },
  { value: "AVERAGE_GRADE:desc", labelKey: "highestGrade" },
  { value: "PASS_RATE:desc", labelKey: "highestPassRate" },
  { value: "CANDIDATE_COUNT:asc", labelKey: "leastCandidates" },
  { value: "AVERAGE_GRADE:asc", labelKey: "lowestGrade" },
  { value: "PASS_RATE:asc", labelKey: "lowestPassRate" },
] as const satisfies ReadonlyArray<CourseFilterSortOption>

const ALL_COURSE_FILTER_SORT_OPTIONS = [CURRENT_FIRST_SORT_OPTION, ...COURSE_FILTER_SORT_OPTIONS]

export function toCourseFilterSortValue(
  sortBy: PublicCourseFilterQuery["sortBy"],
  orderBy: PublicCourseFilterQuery["orderBy"]
): CourseFilterSortValue {
  return `${sortBy?.[0] ?? CourseFilterSort.CANDIDATE_COUNT}:${orderBy ?? "desc"}`
}

export function parseCourseFilterSortValue(value: string): {
  sortBy: CourseFilterSort[]
  orderBy: "asc" | "desc"
} | null {
  const [sortBy, orderBy] = value.split(":")
  const parsedSort = CourseFilterSortSchema.safeParse(sortBy)
  if (parsedSort.success === false || (orderBy !== "asc" && orderBy !== "desc")) {
    return null
  }

  return {
    sortBy: [parsedSort.data],
    orderBy,
  }
}

export function findCourseFilterSortOption(value: CourseFilterSortValue) {
  return ALL_COURSE_FILTER_SORT_OPTIONS.find((option) => option.value === value) ?? COURSE_FILTER_SORT_OPTIONS[0]
}

export const CourseFilterParsers = {
  bySearch: parseAsString.withDefault(""),
  sortBy: parseAsArrayOf(parseAsStringEnumLowercase(CourseFilterSortSchema.options)),
  orderBy: parseAsStringEnumLowercase(["asc", "desc"] as const).withDefault("desc"),
  bySemester: parseAsArrayOf(parseAsStringEnumLowercase(SemesterSchema.options)).withDefault([]),
  byTeachingLanguage: parseAsArrayOf(parseAsStringEnumLowercase(TeachingLanguageSchema.options)).withDefault([]),
  byCampus: parseAsArrayOf(parseAsStringEnumLowercase(CourseCampusSchema.options)).withDefault([]),
  byMinGrade: parseAsStringEnumLowercase(MinLetterGradeFilterSchema.options),
  byIsStillTaught: parseAsBoolean,
  byFacultyId: parseAsArrayOf(parseAsString).withDefault([]),
  byDepartmentId: parseAsArrayOf(parseAsString).withDefault([]),
  view: parseAsStringEnumLowercase(CourseListViewSchema.options).withDefault(CourseListView.ALL),
} satisfies Record<keyof PublicCourseFilterQuery, unknown>

const serializeCourseFilterSearchParams = createSerializer(CourseFilterParsers)

export function parseCourseFilterSearchParams(parsed: Record<string, unknown>): PublicCourseFilterQuery {
  return resolvePublicCourseFilter(
    PublicCourseFilterQuerySchema.parse({
      ...parsed,
      sortBy: parsed.sortBy ?? undefined,
      orderBy: parsed.orderBy ?? undefined,
    })
  )
}

export function serializeCourseFilterQuery(filter: PublicCourseFilterQuery): string {
  if (isDefaultCourseListSort(filter)) {
    return serializeCourseFilterSearchParams({ ...filter, sortBy: null, orderBy: null })
  }

  return serializeCourseFilterSearchParams(filter)
}
