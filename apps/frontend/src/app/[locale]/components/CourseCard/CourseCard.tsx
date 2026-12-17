"use client"

import { buildCourseMetaItems } from "@/app/[locale]/emner/[id]/utils"
import { roundPassRate } from "@/app/lib/format-stats"
import { Link } from "@/i18n/navigation"
import { type CourseListItem, getCourseLocalizedName, mapAverageGradeToLetterGrade } from "@grades/backend/course"
import { cn } from "@heroui/react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { LETTER_GRADE_COLOR_CLASSES } from "src/app/lib/letter-grade-styles"

export const CourseCardSize = {
  sm: "sm",
  lg: "lg",
} as const

export type CourseCardSize = (typeof CourseCardSize)[keyof typeof CourseCardSize]

type SizeClassNames = {
  card: string
  title: string
  code: string
  metadata: string
  kpi: string
  letter: string
  passRate: string
  percentSign: string
}

const SIZE_CLASSES: Record<CourseCardSize, SizeClassNames> = {
  [CourseCardSize.lg]: {
    card: "grid-cols-[2.75rem_minmax(0,1fr)] sm:grid-cols-[3.25rem_minmax(0,1fr)] gap-x-4 rounded-xl px-4 py-4 shadow-sm sm:gap-x-5 sm:px-6",
    title: "text-lg sm:text-xl",
    code: "text-sm sm:text-base",
    metadata: "mt-3 text-xs sm:text-sm leading-5 max-h-5",
    kpi: "self-start h-12 sm:h-[3.375rem]",
    letter: "text-[2.375rem] sm:text-[2.75rem]",
    passRate: "text-xl sm:text-[1.625rem]",
    percentSign: "text-[13px] sm:text-sm",
  },
  [CourseCardSize.sm]: {
    card: "grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 rounded-lg px-3.5 py-3 sm:gap-x-4 sm:px-4 sm:py-3.5",
    title: "text-base",
    code: "text-sm",
    metadata: "mt-2 text-xs leading-4 sm:leading-5 max-h-4 sm:max-h-5",
    kpi: "self-start h-11",
    letter: "text-[2rem] sm:text-[2.125rem]",
    passRate: "text-xl sm:text-[1.375rem]",
    percentSign: "text-xs",
  },
}

interface Props {
  course: CourseListItem
  size?: CourseCardSize
  showMetadata?: boolean
  className?: string
}

export const CourseCard = ({ course, size = CourseCardSize.lg, showMetadata = true, className }: Props) => {
  const t = useTranslations()
  const locale = useLocale()
  const format = useFormatter()
  const sizeClasses = SIZE_CLASSES[size]

  const isDeprecated = course.lastYearTaught !== null

  const metaItems = buildCourseMetaItems(course, t, format)

  return (
    <Link
      prefetch={false}
      href={`/emner/${encodeURIComponent(course.code)}`}
      className={cn(
        "relative isolate grid w-full overflow-hidden border border-border bg-overlay text-neutral-950 dark:text-stone-200",
        "motion-safe:transition-all motion-safe:duration-200",
        "hover:border-neutral-300 hover:bg-neutral-50 hover:shadow-md",
        "dark:hover:border-stone-600 dark:hover:bg-default",
        sizeClasses.card,
        isDeprecated && "border-dashed border-neutral-300 dark:border-border",
        className
      )}
    >
      <Kpi course={course} size={size} />

      <div className="col-start-2 row-start-1 flex min-w-0 flex-col">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <span
            className={cn("min-w-0 flex-1 font-normal leading-snug wrap-break-word hyphens-auto", sizeClasses.title)}
            lang={locale}
          >
            {getCourseLocalizedName(course, locale)}
          </span>
        </div>

        <span className={cn("font-medium text-muted", sizeClasses.code)}>{course.code}</span>
      </div>

      {showMetadata && metaItems.length > 0 && (
        <div
          className={cn(
            "col-start-2 row-start-2 flex min-w-0 flex-wrap overflow-hidden items-center gap-x-2.5 gap-y-1 text-neutral-600 dark:text-stone-300",
            sizeClasses.metadata
          )}
        >
          {metaItems.map((item, index) => (
            <div key={item} className="flex shrink-0 items-center gap-x-2.5 whitespace-nowrap">
              {index > 0 && <span className="size-1 rounded-full bg-neutral-400 dark:bg-stone-500" aria-hidden />}
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}
    </Link>
  )
}

const Kpi = ({ course, size = CourseCardSize.lg }: { course: CourseListItem; size?: CourseCardSize }) => {
  const locale = useLocale()
  const sizeClasses = SIZE_CLASSES[size]

  // If a course has an average grade of 3 the past three years, then it is no longer a letter graded course.
  const isLetterGrade = course.gradeType === "LETTER" && course.averageGradeLastThreeYears > 0

  if (isLetterGrade) {
    const letterGrade = mapAverageGradeToLetterGrade(course.averageGradeLastThreeYears)

    return (
      <span
        className={cn(
          "col-start-1 row-start-1 flex items-center justify-center font-grade leading-none tracking-tight tabular-nums text-foreground",
          "before:absolute before:inset-0 before:-z-10 before:bg-current before:opacity-8 dark:before:opacity-12",
          "before:mask-[linear-gradient(to_right,black,rgba(0,0,0,0.25)_30%,transparent_65%)]",
          "[--grade-glow-opacity:22%] dark:[--grade-glow-opacity:15%]",
          "[text-shadow:0_0_0.25em_color-mix(in_srgb,currentColor_var(--grade-glow-opacity),transparent)]",
          sizeClasses.kpi,
          sizeClasses.letter,
          letterGrade !== undefined && LETTER_GRADE_COLOR_CLASSES[letterGrade]
        )}
      >
        {letterGrade}
      </span>
    )
  }

  const roundedPassRate = roundPassRate(course.passRateLastThreeYears)
  const passRateParts = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).formatToParts(roundedPassRate / 100)

  return (
    <span
      className={cn(
        "col-start-1 row-start-1 flex items-center justify-center font-bold leading-none tracking-tight tabular-nums text-stone-700 dark:text-stone-300",
        sizeClasses.kpi,
        sizeClasses.passRate
      )}
    >
      <span className="inline-flex items-baseline whitespace-nowrap">
        {passRateParts.map((part) => {
          const isPercentSign = part.type === "percentSign" || part.type === "literal"

          return (
            <span
              key={part.type + part.value}
              className={
                isPercentSign
                  ? cn("font-medium text-neutral-400 dark:text-stone-400", sizeClasses.percentSign)
                  : undefined
              }
            >
              {part.value}
            </span>
          )
        })}
      </span>
    </span>
  )
}
