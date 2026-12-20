import type { Course, CourseCreditReductionWrite } from "../../modules/course/course-types"
import type { CreditsReduction } from "../ntnu/course-page-parser"
import type { SyncContext } from "../sync"

export async function commitCreditReductions(
  context: SyncContext,
  creditReductionsByCourseCode: Record<string, CreditsReduction[]>,
  courses: Course[]
) {
  const coursesByCode = new Map(courses.map((course) => [course.code, course]))

  const creditReductionWrites: CourseCreditReductionWrite[] = Object.entries(creditReductionsByCourseCode).flatMap(
    ([courseCode, creditReductions]) => {
      const course = coursesByCode.get(courseCode)
      if (course === undefined) {
        return []
      }

      return creditReductions
        .map((creditReduction) => {
          const overlapCourse = coursesByCode.get(creditReduction.overlapCourseCode)
          if (overlapCourse === undefined) {
            return null
          }

          return {
            courseId: course.id,
            overlapCourseId: overlapCourse.id,
            reductionAmount: creditReduction.reductionCredits,
          }
        })
        .filter((write) => write !== null)
    }
  )

  for (const write of creditReductionWrites) {
    await context.courseService.upsertCreditReduction(context.dbHandle, write)
  }
}
