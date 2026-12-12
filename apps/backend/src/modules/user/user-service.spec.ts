import type { DBHandle } from "@grades/db"
import { describe, expect, it, vi } from "vitest"
import type { CourseService } from "../course/course-service"
import type { FeideGroupsRepository, FeideStudyProgramme, NTNUGroup } from "../feide/feide-groups-repository"
import type { UserRepository } from "./user-repository"
import { getUserService } from "./user-service"

const handle = {} as DBHandle
const userId = "user-1"

const course = (code: string, extras: Partial<NTNUGroup> = {}): NTNUGroup => ({
  code,
  name: code,
  active: true,
  ...extras,
})

const group = (code: string, extras: Partial<NTNUGroup> = {}): NTNUGroup => ({
  code,
  name: code,
  active: false,
  ...extras,
})

const programme = (
  code: string,
  extras: Partial<NTNUGroup> = {},
  specializations: NTNUGroup[] = []
): FeideStudyProgramme => ({
  ...group(code, extras),
  specializations,
})

function createService(overrides?: {
  userRepository?: Partial<UserRepository>
  feideGroupsRepository?: Partial<FeideGroupsRepository>
  courseService?: Partial<CourseService>
}) {
  const userRepository = {
    upsertUserCourse: vi.fn().mockResolvedValue(undefined),
    upsertUserStudyProgramme: vi.fn().mockResolvedValue(undefined),
    upsertStudyProgramme: vi.fn().mockImplementation(async (_handle, data) => ({
      id: `programme-${data.code}`,
      name: data.name,
      code: data.code,
    })),
    upsertStudySpecialization: vi.fn().mockImplementation(async (_handle, data) => ({
      id: `spec-${data.code}`,
      name: data.name,
      code: data.code,
      studyProgrammeId: data.studyProgrammeId,
    })),
    ...overrides?.userRepository,
  } as UserRepository

  const feideGroupsRepository = {
    findStudentInformation: vi.fn(),
    ...overrides?.feideGroupsRepository,
  } as FeideGroupsRepository

  const courseService = {
    findIdsByCodes: vi.fn().mockResolvedValue([]),
    ...overrides?.courseService,
  } as unknown as CourseService

  return {
    userRepository,
    feideGroupsRepository,
    courseService,
    userService: getUserService(userRepository, feideGroupsRepository, courseService),
  }
}

describe("syncFeideGroups", () => {
  it("throws when Groups returns null (expired token)", async () => {
    const { userService, feideGroupsRepository } = createService({
      feideGroupsRepository: { findStudentInformation: vi.fn().mockResolvedValue(null) },
    })

    await expect(userService.syncFeideGroups(handle, userId, "token")).rejects.toThrow(
      "Failed to fetch student information"
    )
    expect(feideGroupsRepository.findStudentInformation).toHaveBeenCalledWith("token")
  })

  it("syncs courses and programmes from Groups in one call", async () => {
    const { userService, userRepository, courseService } = createService({
      feideGroupsRepository: {
        findStudentInformation: vi.fn().mockResolvedValue({
          courses: [course("TDT4100")],
          studyProgrammes: [
            programme("MSIT", { name: "Informatikk", active: true }, [
              group("MSIT-SWE", { name: "Software", active: true }),
            ]),
          ],
        }),
      },
      courseService: {
        findIdsByCodes: vi.fn().mockResolvedValue([{ id: "course-tdt4100", code: "TDT4100" }]),
      },
    })

    await userService.syncFeideGroups(handle, userId, "token")

    expect(courseService.findIdsByCodes).toHaveBeenCalledWith(handle, ["TDT4100"])
    expect(userRepository.upsertUserCourse).toHaveBeenCalledWith(handle, userId, {
      courseId: "course-tdt4100",
      startDate: null,
      endDate: null,
    })
    expect(userRepository.upsertStudyProgramme).toHaveBeenCalledWith(handle, {
      name: "Informatikk",
      code: "MSIT",
    })
    expect(userRepository.upsertStudySpecialization).toHaveBeenCalledWith(handle, {
      name: "Software",
      code: "MSIT-SWE",
      studyProgrammeId: "programme-MSIT",
    })
    expect(userRepository.upsertUserStudyProgramme).toHaveBeenCalledWith(handle, userId, {
      studyProgrammeId: "programme-MSIT",
      studySpecializationId: "spec-MSIT-SWE",
      startDate: null,
      endDate: null,
    })
  })
})

describe("syncUserCourses", () => {
  it("upserts only courses that already exist in the catalog", async () => {
    const { userService, userRepository, courseService } = createService({
      courseService: {
        findIdsByCodes: vi.fn().mockResolvedValue([{ id: "course-tdt4100", code: "TDT4100" }]),
      },
    })

    await userService.syncUserCourses(handle, userId, [
      course("TDT4100", { startDate: new Date("2024-08-15T00:00:00Z") }),
      course("TMA4100"),
    ])

    expect(courseService.findIdsByCodes).toHaveBeenCalledWith(handle, ["TDT4100", "TMA4100"])
    expect(userRepository.upsertUserCourse).toHaveBeenCalledTimes(1)
    expect(userRepository.upsertUserCourse).toHaveBeenCalledWith(handle, userId, {
      courseId: "course-tdt4100",
      startDate: new Date("2024-08-15T00:00:00Z"),
      endDate: null,
    })
  })

  it("matches catalog codes case-insensitively", async () => {
    const { userService, userRepository } = createService({
      courseService: {
        findIdsByCodes: vi.fn().mockResolvedValue([{ id: "course-tdt4100", code: "TDT4100" }]),
      },
    })

    await userService.syncUserCourses(handle, userId, [course("tdt4100")])

    expect(userRepository.upsertUserCourse).toHaveBeenCalledWith(
      handle,
      userId,
      expect.objectContaining({ courseId: "course-tdt4100" })
    )
  })

  it("does nothing when the student has no courses", async () => {
    const { userService, userRepository, courseService } = createService()

    await userService.syncUserCourses(handle, userId, [])

    expect(courseService.findIdsByCodes).toHaveBeenCalledWith(handle, [])
    expect(userRepository.upsertUserCourse).not.toHaveBeenCalled()
  })
})

describe("syncUserStudyProgrammes", () => {
  it("creates every specialization under the matching programme, not only the first", async () => {
    const { userService, userRepository } = createService()

    await userService.syncUserStudyProgrammes(handle, userId, [
      programme("MSIT", { name: "Informatikk", active: true }, [
        group("MSIT-SWE", { name: "Software", active: false }),
        group("MSIT-AI", { name: "AI", active: true }),
      ]),
    ])

    expect(userRepository.upsertStudySpecialization).toHaveBeenCalledTimes(2)
    expect(userRepository.upsertStudySpecialization).toHaveBeenCalledWith(
      handle,
      expect.objectContaining({ code: "MSIT-SWE", studyProgrammeId: "programme-MSIT" })
    )
    expect(userRepository.upsertStudySpecialization).toHaveBeenCalledWith(
      handle,
      expect.objectContaining({ code: "MSIT-AI", studyProgrammeId: "programme-MSIT" })
    )
    expect(userRepository.upsertUserStudyProgramme).toHaveBeenCalledWith(
      handle,
      userId,
      expect.objectContaining({
        studyProgrammeId: "programme-MSIT",
        studySpecializationId: "spec-MSIT-AI",
      })
    )
  })

  it("does not attach a specialization from another programme", async () => {
    const { userService, userRepository } = createService()

    await userService.syncUserStudyProgrammes(handle, userId, [programme("BIT", { name: "Bachelor", active: true })])

    expect(userRepository.upsertStudySpecialization).not.toHaveBeenCalled()
    expect(userRepository.upsertUserStudyProgramme).toHaveBeenCalledWith(
      handle,
      userId,
      expect.objectContaining({
        studyProgrammeId: "programme-BIT",
        studySpecializationId: null,
      })
    )
  })

  it("falls back to the first specialization when none are active", async () => {
    const { userService, userRepository } = createService()

    await userService.syncUserStudyProgrammes(handle, userId, [
      programme("MSIT", {}, [group("MSIT-SWE"), group("MSIT-AI")]),
    ])

    expect(userRepository.upsertUserStudyProgramme).toHaveBeenCalledWith(
      handle,
      userId,
      expect.objectContaining({ studySpecializationId: "spec-MSIT-SWE" })
    )
  })
})
