"use client"

import {
  CourseListView,
  CourseListViewSchema,
  applyCourseListView,
  type PublicCourseFilterQuery,
} from "@grades/backend/course"
import { Tabs } from "@heroui/react"
import { IconListDetails, IconPuzzle, IconSchool } from "@tabler/icons-react"
import { useTranslations } from "next-intl"
import { useFormContext, useWatch } from "react-hook-form"

export const VIEW_ICON = {
  [CourseListView.ALL]: IconListDetails,
  [CourseListView.MINE]: IconSchool,
  [CourseListView.RECOMMENDED]: IconPuzzle,
} as const

export function CourseListTabs() {
  const t = useTranslations("CourseListPage")
  const { control, getValues, reset } = useFormContext<PublicCourseFilterQuery>()
  const view = useWatch({ control, name: "view" }) ?? CourseListView.ALL

  return (
    <Tabs
      variant="secondary"
      className="w-full"
      selectedKey={view}
      onSelectionChange={(key) => {
        const parsed = CourseListViewSchema.safeParse(key)
        if (parsed.success === false) {
          return
        }

        reset(applyCourseListView(getValues(), parsed.data))
      }}
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label={t("scopeAriaLabel")} className="sm:gap-6">
          {CourseListViewSchema.options.map((item) => {
            const Icon = VIEW_ICON[item]

            return (
              <Tabs.Tab
                key={item}
                id={item}
                className="w-auto flex-auto justify-center gap-1.5 px-2 sm:flex-none sm:justify-start sm:px-4"
              >
                <Icon className="size-5 shrink-0" stroke={2} aria-hidden />
                {t(`scope.${item}`)}
                <Tabs.Indicator />
              </Tabs.Tab>
            )
          })}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  )
}
