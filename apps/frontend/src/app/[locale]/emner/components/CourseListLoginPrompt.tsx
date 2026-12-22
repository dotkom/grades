"use client"

import { signIn } from "@/app/lib/auth-client"
import type { CourseListView } from "@grades/backend/course"
import { Button, Typography } from "@heroui/react"
import { useTranslations } from "next-intl"
import { VIEW_ICON } from "./CourseListTabs"

type Props = {
  view: typeof CourseListView.MINE | typeof CourseListView.RECOMMENDED
}

export const CourseListLoginPrompt = ({ view }: Props) => {
  const t = useTranslations("CourseListPage.loginPrompt")
  const Icon = VIEW_ICON[view]

  return (
    <div className="flex flex-col items-center rounded-lg px-6 py-10 text-center" role="status">
      <div className="flex size-11 items-center justify-center rounded-full bg-border">
        <Icon className="size-5 text-neutral-600 dark:text-stone-300" stroke={1.75} aria-hidden />
      </div>

      <Typography
        type="body"
        align="center"
        className="mt-4 max-w-sm text-base font-medium text-neutral-800 dark:text-stone-100"
      >
        {t(view)}
      </Typography>

      <Button
        variant="primary"
        size="sm"
        className="mt-3"
        onPress={async () => {
          await signIn(window.location.href)
        }}
      >
        {t("login")}
      </Button>
    </div>
  )
}
