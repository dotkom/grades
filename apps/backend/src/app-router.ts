import { courseRouter } from "./modules/course/course-router"
import { gradeDistributionRouter } from "./modules/grade-distribution/grade-distribution-router"
import { userRouter } from "./modules/user/user-router"
import { t } from "./trpc"

export const appRouter = t.router({
  course: courseRouter,
  gradeDistribution: gradeDistributionRouter,
  user: userRouter,
})

export type AppRouter = typeof appRouter
