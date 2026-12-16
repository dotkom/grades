"use client"

import { SearchInput } from "@/app/[locale]/components/SearchInput"
import type { PublicCourseFilterQuery } from "@grades/backend/course"
import { cn } from "@heroui/react"
import { useTranslations } from "next-intl"
import { Controller, useFormContext } from "react-hook-form"
import { MobileCourseFilters } from "./CourseMobileFilters"
import { CourseSortSelect } from "./CourseSortSelect"

type Props = {
  className?: string
}

export function CourseListToolbar({ className }: Props) {
  const t = useTranslations()
  const { control } = useFormContext<PublicCourseFilterQuery>()

  return (
    <div className={cn("flex flex-row items-center gap-2 w-full", className)}>
      <Controller
        name="bySearch"
        control={control}
        render={({ field }) => (
          <SearchInput
            value={field.value ?? ""}
            onChange={(e) => field.onChange(e.target.value)}
            onBlur={field.onBlur}
            name={field.name}
            ref={field.ref}
            placeholder={t("CourseListToolbar.searchPlaceholder")}
            autoComplete="off"
            className="flex-1"
          />
        )}
      />

      <div className="hidden md:block w-48 shrink-0">
        <CourseSortSelect />
      </div>
      <MobileCourseFilters />
    </div>
  )
}
