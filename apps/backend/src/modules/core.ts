import { createPrisma } from "@grades/db"
import type { Configuration } from "../configuration"
import { getCourseRepository } from "./course/course-repository"
import { getCourseService } from "./course/course-service"
import { getFeideGroupsRepository } from "./feide/feide-groups-repository"
import { getGradeDistributionRepository } from "./grade-distribution/grade-distribution-repository"
import { getGradeDistributionService } from "./grade-distribution/grade-distribution-service"
import { getUserRepository } from "./user/user-repository"
import { getUserService } from "./user/user-service"

export type ServiceLayer = Awaited<ReturnType<typeof createServiceLayer>>

export function createThirdPartyClients(configuration: Configuration) {
  const prisma = createPrisma(configuration.DATABASE_URL)
  const feideGroupsRepository = getFeideGroupsRepository()

  return { prisma, feideGroupsRepository }
}

export async function createServiceLayer(clients: ReturnType<typeof createThirdPartyClients>) {
  const courseRepository = getCourseRepository()
  const gradeDistributionRepository = getGradeDistributionRepository()
  const gradeDistributionService = getGradeDistributionService(gradeDistributionRepository)

  const userRepository = getUserRepository()
  const userService = getUserService(userRepository, clients.feideGroupsRepository, courseRepository)
  const courseService = getCourseService(courseRepository, userService)

  return {
    courseService,
    gradeDistributionService,
    userService,
    executeTransaction: clients.prisma.$transaction.bind(clients.prisma),
    // Do not use this directly, it is here for repl/script purposes only
    prisma: clients.prisma,
  }
}
