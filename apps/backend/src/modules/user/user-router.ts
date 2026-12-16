import { withAuthentication } from "../../middlewares"
import { procedure, t } from "../../trpc"

const findMyCurrentStudyProgrammeProcedure = procedure.use(withAuthentication()).query(async ({ ctx }) => {
  return ctx.userService.findCurrentUserStudyProgramme(ctx.prisma, ctx.principal.subject)
})

export const userRouter = t.router({
  findMyCurrentStudyProgramme: findMyCurrentStudyProgrammeProcedure,
})
