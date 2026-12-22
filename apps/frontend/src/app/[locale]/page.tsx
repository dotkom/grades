import { Link } from "@/i18n/navigation"
import { server } from "@/utils/trpc/server"
import { CourseListView, pickLocalized, type CourseListItem } from "@grades/backend/course"
import { cn, Heading, Paragraph, Typography } from "@heroui/react"
import { IconArrowRight } from "@tabler/icons-react"
import { getLocale, getTranslations } from "next-intl/server"
import { getAuthSession } from "../lib/get-auth-session"
import { CourseCard } from "./components/CourseCard/CourseCard"
import { CourseAutocomplete } from "./components/course-autocomplete/CourseAutocomplete"
import { serializeCourseFilterQuery } from "./emner/course-filter-parsers"
import { FrontpageLoginHint } from "./frontpage-login-hint"

export default async function App() {
  const t = await getTranslations()
  const authSession = await getAuthSession()
  const locale = await getLocale()
  const isLoggedIn = authSession !== null

  let courseSections = <></>
  if (isLoggedIn) {
    const [userCourses, recommended] = await Promise.all([
      server.course.findCourses.query({ filter: { view: CourseListView.MINE }, limit: 4 }),
      server.course.findRecommendedCourses.query({ limit: 6 }),
    ])

    let recommendedDescription = t("Frontpage.recommendedSubtitleGeneric")
    if (recommended.orgUnit !== null) {
      recommendedDescription = t("Frontpage.recommendedSubtitle", {
        orgUnit:
          pickLocalized(locale, recommended.orgUnit.nameNo, recommended.orgUnit.nameEn) ?? recommended.orgUnit.nameNo,
      })
    }

    courseSections = (
      <>
        <CourseSection
          courses={userCourses.items}
          title={t("Frontpage.myCourses")}
          seeMoreHref={`/emner${serializeCourseFilterQuery({ view: CourseListView.MINE })}`}
          seeMoreAriaLabel={t("Frontpage.viewAllAriaLabel.myCourses")}
        />
        {userCourses.items.length > 0 && <SectionDivider />}
        <CourseSection
          courses={recommended.courses}
          title={t("Frontpage.recommendedTitle")}
          description={recommendedDescription}
          seeMoreHref={`/emner${serializeCourseFilterQuery({ view: CourseListView.RECOMMENDED })}`}
          seeMoreAriaLabel={t("Frontpage.viewAllAriaLabel.recommended")}
          shouldShowMetadata
        />
      </>
    )
  } else {
    const featured = await server.course.findFeaturedCourses.query({ limit: 6 })

    courseSections = (
      <>
        <CourseSection
          courses={featured.semesterCourses}
          title={t(`Frontpage.semesterCoursesTitle.${featured.semester}`)}
          seeMoreHref={`/emner${serializeCourseFilterQuery({ bySemester: [featured.semester] })}`}
          seeMoreAriaLabel={t(`Frontpage.viewAllAriaLabel.${featured.semester}`)}
          shouldShowMetadata
        />
        {featured.semesterCourses.length > 0 && <SectionDivider />}
        <CourseSection
          courses={featured.popularCourses}
          title={t("Frontpage.popularCoursesTitle")}
          seeMoreHref={`/emner${serializeCourseFilterQuery({})}`}
          seeMoreAriaLabel={t("Frontpage.viewAllAriaLabel.popular")}
          shouldShowMetadata
        />
      </>
    )
  }

  return (
    <div className="mt-0 flex flex-col gap-10 sm:mt-4 sm:gap-16">
      <HeroSection isLoggedIn={isLoggedIn} />

      <div className="flex flex-col">{courseSections}</div>
    </div>
  )
}

const HeroSection = async ({ isLoggedIn }: { isLoggedIn: boolean }) => {
  const t = await getTranslations()

  return (
    <div className="flex flex-col gap-5 sm:gap-7">
      <div className="flex flex-col gap-2 sm:gap-2.5">
        <Heading
          level={1}
          className="text-3xl font-bold leading-[1.12] tracking-tight text-balance text-neutral-800 dark:text-foreground sm:text-5xl"
        >
          {t.rich("Frontpage.heading", { accent: (chunks) => <span className="text-accent-soft">{chunks}</span> })}
        </Heading>
        <Paragraph size="base" className="max-w-xl text-muted text-pretty text-sm sm:text-lg leading-normal">
          {t("Frontpage.subtitle")}
        </Paragraph>
      </div>

      <div className="flex w-full max-w-[46rem] flex-col gap-2.5">
        <CourseAutocomplete
          defaultValues={{}}
          placeholder={t("Frontpage.searchPlaceholder")}
          className="w-full"
          size="lg"
        />
        {isLoggedIn === false && <FrontpageLoginHint />}
      </div>
    </div>
  )
}

const SectionDivider = () => {
  return <div aria-hidden className="my-6 h-px bg-neutral-950/10 dark:bg-white/8" />
}

interface CourseSectionProps {
  courses: CourseListItem[]
  title: string
  description?: string
  seeMoreHref: string
  seeMoreAriaLabel: string
  shouldShowMetadata?: boolean
}

const CourseSection = async ({
  courses,
  title,
  description,
  seeMoreHref,
  seeMoreAriaLabel,
  shouldShowMetadata = false,
}: CourseSectionProps) => {
  const t = await getTranslations()
  if (courses.length === 0) {
    return null
  }

  const hasDescription = description !== undefined && description !== ""

  return (
    <section className="flex flex-col gap-3">
      <div
        className={cn(
          "flex flex-row justify-between gap-3",
          hasDescription ? "items-start sm:items-end" : "items-center"
        )}
      >
        <div className="flex min-w-0 flex-col gap-0.5">
          <Typography type="h2" className="text-xl font-semibold">
            {title}
          </Typography>
          {hasDescription && (
            <Paragraph size="sm" color="muted" className="text-xs leading-4 sm:text-sm sm:leading-5">
              {description}
            </Paragraph>
          )}
        </div>
        <Link
          href={seeMoreHref}
          aria-label={seeMoreAriaLabel}
          className="p-1 rounded-lg group flex shrink-0 whitespace-nowrap items-center gap-1 text-sm font-medium text-neutral-600 hover:text-neutral-900 focus:text-neutral-900 dark:text-stone-400 dark:hover:text-stone-200 dark:focus:text-stone-200 transition-colors"
        >
          {t("Frontpage.viewAll")}
          <IconArrowRight
            size={16}
            aria-hidden
            className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1 motion-safe:group-focus:translate-x-1"
          />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-4">
        {courses.map((course) => (
          <CourseCard key={course.id} course={course} size="sm" showMetadata={shouldShowMetadata} />
        ))}
      </div>
    </section>
  )
}
