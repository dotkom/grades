import type { inferProcedureOutput } from "@trpc/server"
import { withAuthentication } from "../../middlewares"
import z from "zod"
import { procedure, t } from "../../trpc"
import { PublicCourseFilterQuerySchema } from "./course-types"

export type FindCoursesOutput = inferProcedureOutput<typeof findCoursesProcedure>
const findCoursesProcedure = procedure
  .input(
    z.object({
      filter: PublicCourseFilterQuerySchema.optional(),
      // Tanstack InfiniteQuery expects offset to be called cursor
      cursor: z.int().min(0).default(0),
      limit: z.int().min(1).max(100).default(20),
    })
  )
  .query(async ({ input, ctx }) => {
    const filter = await ctx.courseService.resolveFindManyQuery(
      ctx.prisma,
      input.filter,
      ctx.principal?.subject ?? null
    )
    const items = await ctx.courseService.findMany(ctx.prisma, filter, input.cursor, input.limit)

    const nextCursor = items.length === input.limit ? input.cursor + input.limit : undefined

    return {
      items,
      nextCursor,
    }
  })

const findCourseProcedure = procedure.input(z.string()).query(async ({ input, ctx }) => {
  const course = await ctx.courseService.find(ctx.prisma, input)
  return course
})

const findFacultiesProcedure = procedure.query(async ({ ctx }) => {
  const faculties = await ctx.courseService.findManyFaculties(ctx.prisma)
  return faculties
})

const findDepartmentsProcedure = procedure.query(async ({ ctx }) => {
  const departments = await ctx.courseService.findManyDepartments(ctx.prisma)
  return departments
})

const findManySitemapEntriesProcedure = procedure.query(async ({ ctx }) => {
  return await ctx.courseService.findManySitemapEntries(ctx.prisma)
})

const findFeaturedCoursesProcedure = procedure
  .input(
    z.object({
      limit: z.int().min(1).max(100).default(6),
    })
  )
  .query(async ({ input, ctx }) => {
    return ctx.courseService.findFeaturedCourses(ctx.prisma, input.limit)
  })

const findRecommendedCoursesProcedure = procedure
  .input(
    z.object({
      limit: z.int().min(1).max(100).default(4),
    })
  )
  .use(withAuthentication())
  .query(async ({ input, ctx }) => {
    return ctx.courseService.findRecommendedCourses(ctx.prisma, ctx.principal.subject, input.limit)
  })

export const courseRouter = t.router({
  findCourses: findCoursesProcedure,
  findCourse: findCourseProcedure,
  findFaculties: findFacultiesProcedure,
  findDepartments: findDepartmentsProcedure,
  findManySitemapEntries: findManySitemapEntriesProcedure,
  findFeaturedCourses: findFeaturedCoursesProcedure,
  findRecommendedCourses: findRecommendedCoursesProcedure,
})
