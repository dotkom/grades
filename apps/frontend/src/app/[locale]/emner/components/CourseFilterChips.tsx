"use client"

import {
  isDefaultCourseListSort,
  resolvePublicCourseFilter,
  type PublicCourseFilterQuery,
} from "@grades/backend/course"
import { Button, cn, Separator } from "@heroui/react"
import { IconX } from "@tabler/icons-react"
import { useTranslations } from "next-intl"
import { useFormContext, useWatch } from "react-hook-form"
import {
  EMPTY_COURSE_FILTER_QUERY,
  findCourseFilterSortOption,
  toCourseFilterSortValue,
} from "../course-filter-parsers"

type ChipFilterKey = Exclude<
  keyof PublicCourseFilterQuery,
  "orderBy" | "view" | "byIsStillTaught" | "byFacultyId" | "byDepartmentId"
>
type Chip = { key: string; label: string; onClear: () => void }
type Filters = Partial<PublicCourseFilterQuery>

function removeChips<T extends string>(
  values: T[] | undefined,
  field: string,
  labelOf: (value: T) => string,
  clear: (next: T[]) => void
): Chip[] {
  const list = values ?? []

  return list.map((value) => ({
    key: `${field}-${value}`,
    label: labelOf(value),
    onClear: () => clear(list.filter((v) => v !== value)),
  }))
}

export const CourseFilterChips = () => {
  const t = useTranslations()
  const { control, setValue, reset, getValues } = useFormContext<PublicCourseFilterQuery>()
  const filters = useWatch({ control })

  const chipSources = {
    bySearch: (p) =>
      p.bySearch?.trim()
        ? [{ key: "bySearch", label: `'${p.bySearch}'`, onClear: () => setValue("bySearch", "") }]
        : [],
    bySemester: (p) =>
      removeChips(
        p.bySemester,
        "bySemester",
        (semester) => t(`Enums.Semester.${semester}`),
        (next) => setValue("bySemester", next)
      ),
    byTeachingLanguage: (p) =>
      removeChips(
        p.byTeachingLanguage,
        "byTeachingLanguage",
        (language) => t(`Enums.TeachingLanguage.${language}`),
        (next) => setValue("byTeachingLanguage", next)
      ),
    byCampus: (p) =>
      removeChips(
        p.byCampus,
        "byCampus",
        (campus) => t(`Enums.Campus.${campus}`),
        (next) => setValue("byCampus", next)
      ),
    byMinGrade: (p) =>
      p.byMinGrade
        ? [
            {
              key: "byMinGrade",
              label: t(`CourseFilters.minGradeOptions.${p.byMinGrade}`),
              onClear: () => setValue("byMinGrade", null),
            },
          ]
        : [],
    sortBy: (p) => {
      if (isDefaultCourseListSort(p)) {
        return []
      }

      const value = toCourseFilterSortValue(p.sortBy, p.orderBy)
      const option = findCourseFilterSortOption(value)

      return [
        {
          key: "sortBy",
          label: t(`CourseListToolbar.sortOptions.${option.labelKey}`),
          onClear: () => reset(resolvePublicCourseFilter({ ...getValues(), sortBy: undefined, orderBy: undefined })),
        },
      ]
    },
  } satisfies Record<ChipFilterKey, (p: Filters) => Chip[]>

  const chips = (Object.keys(chipSources) as ChipFilterKey[]).flatMap((key) => chipSources[key](filters))

  if (chips.length === 0) {
    return null
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 transition duration-500">
      {chips.map((chip) => (
        <FilterChip key={chip.key} onPress={chip.onClear} label={chip.label} />
      ))}

      <Separator orientation="vertical" className="mx-1 h-4 self-center bg-separator" aria-hidden />

      <FilterChip
        onPress={() => reset(resolvePublicCourseFilter({ ...EMPTY_COURSE_FILTER_QUERY, view: getValues().view }))}
        label={t("CourseFilters.clearAll")}
        isClearAll
      />
    </div>
  )
}

type FilterChipProps = {
  onPress: () => void
  label: string
  isClearAll?: boolean
}

const FilterChip = ({ onPress, label, isClearAll = false }: FilterChipProps) => {
  return (
    <Button
      variant="ghost"
      onPress={onPress}
      className={cn(
        "group h-6 min-h-6 max-w-full min-w-0 shrink gap-1 rounded-md",
        "px-2 text-xs font-normal whitespace-normal wrap-break-word text-left",
        "bg-default text-neutral-700 hover:bg-default-hover data-[hovered=true]:bg-default-hover",
        "dark:bg-field dark:text-stone-200 dark:hover:bg-default dark:data-[hovered=true]:bg-default"
      )}
    >
      <span className="min-w-0 wrap-break-word">{label}</span>
      {isClearAll === false && <IconX className="size-3 shrink-0 opacity-50 group-hover:opacity-100" aria-hidden />}
    </Button>
  )
}
