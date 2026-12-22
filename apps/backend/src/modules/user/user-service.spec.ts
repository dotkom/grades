import type { DBHandle } from "@grades/db"
import { describe, expect, it, vi } from "vitest"
import type { CourseRepository } from "../course/course-repository"
import type { Department, Faculty } from "../course/course-types"
import type {
  FeideGroupsRepository,
  FeideStudyProgramme,
  NTNUGroup,
  NTNUOrgUnitGroup,
} from "../feide/feide-groups-repository"
import type { UserRepository } from "./user-repository"
import { getUserService } from "./user-service"
import type { UserStudyProgramme } from "./user-types"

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

const department = (extras: Partial<Department> = {}): Department => ({
  id: "dept-idi",
  nameNo: "Institutt for datateknologi og informatikk",
  nameEn: "Department of Computer Science",
  code: 123,
  facultyId: "fac-1",
  lastValidYear: null,
  ...extras,
})

const faculty = (extras: Partial<Faculty> = {}): Faculty => ({
  id: "fac-ie",
  nameNo: "Fakultet for informasjonsteknologi og elektroteknikk",
  nameEn: "Faculty of Information Technology and Electrical Engineering",
  code: 273000,
  lastValidYear: null,
  ...extras,
})

const orgUnit = (name: string, extras: Partial<NTNUOrgUnitGroup> = {}): NTNUOrgUnitGroup => ({
  name,
  isPrimaryOrgUnit: false,
  ...extras,
})

function createService(overrides?: {
  userRepository?: Partial<UserRepository>
  feideGroupsRepository?: Partial<FeideGroupsRepository>
  courseRepository?: Partial<CourseRepository>
}) {
  const userRepository = {
    updateUser: vi.fn().mockResolvedValue(undefined),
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

  const courseRepository = {
    findIdsByCodes: vi.fn().mockResolvedValue([]),
    findManyDepartments: vi.fn().mockResolvedValue([]),
    findManyFaculties: vi.fn().mockResolvedValue([]),
    ...overrides?.courseRepository,
  } as CourseRepository

  return {
    userRepository,
    feideGroupsRepository,
    courseRepository,
    userService: getUserService(userRepository, feideGroupsRepository, courseRepository),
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

  it("syncs courses, programmes, and primary org unit from Groups in one call", async () => {
    const idi = department()
    const { userService, userRepository, courseRepository } = createService({
      feideGroupsRepository: {
        findStudentInformation: vi.fn().mockResolvedValue({
          courses: [course("TDT4100")],
          studyProgrammes: [
            programme("MSIT", { name: "Informatikk", active: true }, [
              group("MSIT-SWE", { name: "Software", active: true }),
            ]),
          ],
          orgUnits: [orgUnit(idi.nameNo, { isPrimaryOrgUnit: true })],
        }),
      },
      courseRepository: {
        findIdsByCodes: vi.fn().mockResolvedValue([{ id: "course-tdt4100", code: "TDT4100" }]),
        findManyDepartments: vi.fn().mockResolvedValue([idi]),
      },
    })

    await userService.syncFeideGroups(handle, userId, "token")

    expect(courseRepository.findIdsByCodes).toHaveBeenCalledWith(handle, ["TDT4100"])
    expect(userRepository.upsertUserCourse).toHaveBeenCalledWith(handle, userId, {
      courseId: "course-tdt4100",
      startDate: null,
      endDate: null,
    })
    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: idi.id,
      primaryFacultyId: null,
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
    const { userService, userRepository, courseRepository } = createService({
      courseRepository: {
        findIdsByCodes: vi.fn().mockResolvedValue([{ id: "course-tdt4100", code: "TDT4100" }]),
      },
    })

    await userService.syncUserCourses(handle, userId, [
      course("TDT4100", { startDate: new Date("2024-08-15T00:00:00Z") }),
      course("TMA4100"),
    ])

    expect(courseRepository.findIdsByCodes).toHaveBeenCalledWith(handle, ["TDT4100", "TMA4100"])
    expect(userRepository.upsertUserCourse).toHaveBeenCalledTimes(1)
    expect(userRepository.upsertUserCourse).toHaveBeenCalledWith(handle, userId, {
      courseId: "course-tdt4100",
      startDate: new Date("2024-08-15T00:00:00Z"),
      endDate: null,
    })
  })

  it("matches catalog codes case-insensitively", async () => {
    const { userService, userRepository } = createService({
      courseRepository: {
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
    const { userService, userRepository, courseRepository } = createService()

    await userService.syncUserCourses(handle, userId, [])

    expect(courseRepository.findIdsByCodes).toHaveBeenCalledWith(handle, [])
    expect(userRepository.upsertUserCourse).not.toHaveBeenCalled()
  })
})

describe("syncUserPrimaryOrgUnit", () => {
  it("stores the department whose Norwegian name matches the primary org unit", async () => {
    const idi = department()
    const { userService, userRepository } = createService({
      courseRepository: {
        findManyDepartments: vi.fn().mockResolvedValue([idi]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [
      orgUnit("Some faculty"),
      orgUnit(idi.nameNo, { isPrimaryOrgUnit: true }),
    ])

    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: idi.id,
      primaryFacultyId: null,
    })
  })

  it("matches the English department name", async () => {
    const idi = department()
    const { userService, userRepository } = createService({
      courseRepository: {
        findManyDepartments: vi.fn().mockResolvedValue([idi]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [orgUnit(idi.nameEn ?? "", { isPrimaryOrgUnit: true })])

    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: idi.id,
      primaryFacultyId: null,
    })
  })

  it("stores the faculty whose Norwegian name matches the primary org unit", async () => {
    const ie = faculty()
    const { userService, userRepository } = createService({
      courseRepository: {
        findManyFaculties: vi.fn().mockResolvedValue([ie]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [orgUnit(ie.nameNo, { isPrimaryOrgUnit: true })])

    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: null,
      primaryFacultyId: ie.id,
    })
  })

  it("matches the English faculty name", async () => {
    const ie = faculty()
    const { userService, userRepository } = createService({
      courseRepository: {
        findManyFaculties: vi.fn().mockResolvedValue([ie]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [orgUnit(ie.nameEn ?? "", { isPrimaryOrgUnit: true })])

    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: null,
      primaryFacultyId: ie.id,
    })
  })

  it("prefers a matching department over a matching faculty", async () => {
    const libraryDepartment = department({
      id: "dept-library",
      nameNo: "Universitetsbiblioteket",
      nameEn: "University Library",
      code: 120215,
    })
    const libraryFaculty = faculty({
      id: "fac-library",
      nameNo: "Universitetsbiblioteket",
      nameEn: "University Library",
      code: 310000,
    })
    const { userService, userRepository } = createService({
      courseRepository: {
        findManyDepartments: vi.fn().mockResolvedValue([libraryDepartment]),
        findManyFaculties: vi.fn().mockResolvedValue([libraryFaculty]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [
      orgUnit("Universitetsbiblioteket", { isPrimaryOrgUnit: true }),
    ])

    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: libraryDepartment.id,
      primaryFacultyId: null,
    })
  })

  it("uses the first active department when several share the same name", async () => {
    const inactiveEconomics = department({
      id: "dept-econ-old",
      nameNo: "Institutt for samfunnsøkonomi",
      nameEn: null,
      code: 210620,
      lastValidYear: 2016,
    })
    const activeEconomics = department({
      id: "dept-econ",
      nameNo: "Institutt for samfunnsøkonomi",
      nameEn: "Department of Economics",
      code: 230230,
      lastValidYear: null,
    })
    const { userService, userRepository } = createService({
      courseRepository: {
        findManyDepartments: vi.fn().mockResolvedValue([inactiveEconomics, activeEconomics]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [
      orgUnit("Institutt for samfunnsøkonomi", { isPrimaryOrgUnit: true }),
    ])

    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: activeEconomics.id,
      primaryFacultyId: null,
    })
  })

  it("uses the first primary org unit when Feide returns several", async () => {
    const idi = department()
    const math = department({
      id: "dept-math",
      nameNo: "Institutt for matematiske fag",
      nameEn: "Department of Mathematical Sciences",
    })
    const { userService, userRepository } = createService({
      courseRepository: {
        findManyDepartments: vi.fn().mockResolvedValue([idi, math]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [
      orgUnit(idi.nameNo, { isPrimaryOrgUnit: true }),
      orgUnit(math.nameNo, { isPrimaryOrgUnit: true }),
    ])

    expect(userRepository.updateUser).toHaveBeenCalledTimes(1)
    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: idi.id,
      primaryFacultyId: null,
    })
  })

  it("does nothing when there is no primary org unit", async () => {
    const { userService, userRepository, courseRepository } = createService({
      courseRepository: {
        findManyDepartments: vi.fn().mockResolvedValue([department()]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [orgUnit("Institutt for datateknologi og informatikk")])

    expect(courseRepository.findManyDepartments).toHaveBeenCalled()
    expect(userRepository.updateUser).not.toHaveBeenCalled()
  })

  it("clears the stored primary org unit when no catalog department or faculty matches the primary org unit name", async () => {
    const { userService, userRepository } = createService({
      courseRepository: {
        findManyDepartments: vi.fn().mockResolvedValue([department()]),
        findManyFaculties: vi.fn().mockResolvedValue([faculty()]),
      },
    })

    await userService.syncUserPrimaryOrgUnit(handle, userId, [orgUnit("Unknown institute", { isPrimaryOrgUnit: true })])

    expect(userRepository.updateUser).toHaveBeenCalledWith(handle, userId, {
      primaryDepartmentId: null,
      primaryFacultyId: null,
    })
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

describe("findCurrentUserStudyProgramme", () => {
  it("prefers an open-ended in-progress programme over one with an end date", async () => {
    const bachelor = userStudyProgramme("BIT", { endDate: new Date("2028-06-15T00:00:00Z") })
    const master = userStudyProgramme("MSIT")
    const { userService } = createService({
      userRepository: {
        findManyUserStudyProgrammes: vi.fn().mockResolvedValue([bachelor, master]),
      },
    })

    await expect(userService.findCurrentUserStudyProgramme(handle, userId)).resolves.toEqual(master)
  })

  it("prefers the latest start date when both programmes are in progress", async () => {
    const bachelor = userStudyProgramme("BIT", {
      startDate: new Date("2021-08-15T00:00:00Z"),
      endDate: new Date("2028-06-15T00:00:00Z"),
    })
    const master = userStudyProgramme("MSIT", {
      startDate: new Date("2024-08-15T00:00:00Z"),
      endDate: new Date("2027-06-15T00:00:00Z"),
    })
    const { userService } = createService({
      userRepository: {
        findManyUserStudyProgrammes: vi.fn().mockResolvedValue([bachelor, master]),
      },
    })

    await expect(userService.findCurrentUserStudyProgramme(handle, userId)).resolves.toEqual(master)
  })

  it("ignores completed and not-started programmes", async () => {
    const completed = userStudyProgramme("BIT", {
      startDate: new Date("2018-08-15T00:00:00Z"),
      endDate: new Date("2021-06-15T00:00:00Z"),
    })
    const upcoming = userStudyProgramme("PHD", { startDate: new Date("2099-08-15T00:00:00Z") })
    const current = userStudyProgramme("MSIT")
    const { userService } = createService({
      userRepository: {
        findManyUserStudyProgrammes: vi.fn().mockResolvedValue([completed, upcoming, current]),
      },
    })

    await expect(userService.findCurrentUserStudyProgramme(handle, userId)).resolves.toEqual(current)
  })
})

function userStudyProgramme(
  code: string,
  extras: Partial<Pick<UserStudyProgramme, "startDate" | "endDate">> = {}
): UserStudyProgramme {
  return {
    userId,
    studyProgramme: { id: `programme-${code}`, name: code, code },
    studySpecialization: null,
    startDate: extras.startDate ?? null,
    endDate: extras.endDate ?? null,
  }
}
