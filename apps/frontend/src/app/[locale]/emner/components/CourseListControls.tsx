"use client"

import { serializeCourseFilterQuery } from "@/app/[locale]/emner/course-filter-parsers"
import { useRouter } from "@/i18n/navigation"
import { useTRPC } from "@/utils/trpc/client"
import type { CourseRouter } from "@grades/backend"
import { CourseListView, doesCourseListViewRequireLogin, type PublicCourseFilterQuery } from "@grades/backend/course"
import { Typography } from "@heroui/react"
import { useInfiniteQuery } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useMemo, useRef } from "react"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { useDebounce, useDebouncedCallback } from "use-debounce"
import { CourseFilterChips } from "./CourseFilterChips"
import { CourseFilters } from "./CourseFilters"
import { CourseList } from "./CourseList"
import { CourseListLoginPrompt } from "./CourseListLoginPrompt"
import { CourseListTabs } from "./CourseListTabs"
import { CourseListToolbar } from "./CourseListToolbar"

type FindCoursesOutput = CourseRouter.FindCoursesOutput

type Props = {
  defaultValues: PublicCourseFilterQuery
  initialPage: FindCoursesOutput
  isLoggedIn: boolean
}

export function CourseListControls({ defaultValues, initialPage, isLoggedIn }: Props) {
  const t = useTranslations("CourseListPage")
  const router = useRouter()
  const form = useForm<PublicCourseFilterQuery>({ defaultValues })
  const lastUrlRef = useRef(`/emner${serializeCourseFilterQuery(defaultValues)}`)
  const skipUrlPushRef = useRef(false)
  const trpc = useTRPC()

  const values = useWatch({ control: form.control })
  const [debouncedSearch] = useDebounce(values.bySearch ?? "", 200)

  const filter = useMemo(
    () => ({
      ...values,
      bySearch: debouncedSearch,
    }),
    [values, debouncedSearch]
  )

  const pushUrl = useDebouncedCallback((next: PublicCourseFilterQuery) => {
    const url = `/emner${serializeCourseFilterQuery(next)}`
    if (lastUrlRef.current === url) {
      return
    }
    lastUrlRef.current = url
    router.push(url, { scroll: false })
  }, 200)

  // Sync form when URL changes externally
  useEffect(() => {
    const url = `/emner${serializeCourseFilterQuery(defaultValues)}`
    if (lastUrlRef.current === url) {
      return
    }
    lastUrlRef.current = url
    skipUrlPushRef.current = true
    pushUrl.cancel()
    form.reset(defaultValues)
  }, [defaultValues, form, pushUrl])

  // Push form changes to the URL
  useEffect(() => {
    const subscription = form.watch(() => {
      if (skipUrlPushRef.current) {
        skipUrlPushRef.current = false
        return
      }
      pushUrl(form.getValues())
    })
    return () => subscription.unsubscribe()
  }, [form, pushUrl])

  // If the filter is the same as the default values, we can use the initial page data.
  const isServerFilter = serializeCourseFilterQuery(filter) === serializeCourseFilterQuery(defaultValues)

  const view = values.view ?? CourseListView.ALL
  const loginRequiredView = isLoggedIn === false && doesCourseListViewRequireLogin(view) ? view : null

  const { data, fetchNextPage, isFetchingNextPage, hasNextPage, isFetching } = useInfiniteQuery(
    trpc.course.findCourses.infiniteQueryOptions(
      { filter, cursor: 0, limit: 20 },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
        placeholderData: (previousData) => previousData,
        initialData: isServerFilter ? { pages: [initialPage], pageParams: [0] } : undefined,
        enabled: loginRequiredView === null,
      }
    )
  )

  const courses = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data])
  const isInitialPageEmpty = isServerFilter === true && initialPage.items.length === 0

  return (
    <FormProvider {...form}>
      <div className="flex w-full max-w-[calc(16rem+1.5rem+36rem)] flex-col gap-5 sm:gap-6">
        <div className="flex flex-col gap-3">
          <Typography type="h1" className="text-xl font-bold tracking-tight sm:text-2xl">
            {t(`title.${view}`)}
          </Typography>
          <CourseListTabs />
        </div>
        {loginRequiredView !== null ? (
          <CourseListLoginPrompt view={loginRequiredView} />
        ) : (
          <div className="flex w-full flex-col gap-6 md:flex-row md:items-start">
            <div className="hidden md:block md:w-64 md:shrink-0">
              <CourseFilters />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-5">
              <div className="flex flex-col gap-2.5">
                <CourseListToolbar />
                <CourseFilterChips />
              </div>
              <CourseList
                courses={courses}
                fetchNextPage={fetchNextPage}
                isFetchingNextPage={isFetchingNextPage}
                hasNextPage={hasNextPage}
                isFetching={isFetching}
                isInitialPageEmpty={isInitialPageEmpty}
              />
            </div>
          </div>
        )}
      </div>
    </FormProvider>
  )
}
