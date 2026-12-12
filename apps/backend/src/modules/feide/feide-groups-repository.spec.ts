import { describe, expect, it, vi, afterEach } from "vitest"
import { getFeideGroupsRepository, getStudyProgrammeCodeFromSpecializationCode } from "./feide-groups-repository"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const feideGroup = (type: string, code: string, displayName: string, membership?: Record<string, unknown>) => ({
  id: `fc:fs:fs:${type.split(":")[2]}:ntnu.no:${code}:1`,
  type,
  displayName,
  membership: membership === undefined ? undefined : { basic: "member", ...membership },
})

async function findStudentInformation(groups: unknown[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => groups,
    })
  )

  return getFeideGroupsRepository().findStudentInformation("token")
}

describe("getFeideGroupsRepository", () => {
  it("nests every matching specialization under its programme, not just the first", async () => {
    const result = await findStudentInformation([
      feideGroup("fc:fs:emne", "TDT4100", "ITGK"),
      feideGroup("fc:fs:prg", "MSIT", "Informatikk"),
      feideGroup("fc:fs:str", "MSIT-SWE", "Software"),
      feideGroup("fc:fs:str", "MSIT-AI", "AI"),
      feideGroup("fc:fs:prg", "BIT", "Bachelor i informatikk"),
    ])

    expect(result?.courses.map((group) => group.code)).toEqual(["TDT4100"])
    expect(result?.studyProgrammes.map((group) => group.code)).toEqual(["MSIT", "BIT"])
    expect(result?.studyProgrammes[0]?.specializations.map((group) => group.code)).toEqual(["MSIT-SWE", "MSIT-AI"])
    expect(result?.studyProgrammes[1]?.specializations).toEqual([])
    expect(result?.orgUnits).toEqual([])
  })

  it("reads membership dates and active from Feide", async () => {
    const result = await findStudentInformation([
      feideGroup("fc:fs:prg", "MSIT", "Informatikk", {
        active: true,
        notBefore: "2024-08-15T00:00:00Z",
        notAfter: "2026-06-15T00:00:00Z",
      }),
    ])

    expect(result?.studyProgrammes[0]).toMatchObject({
      code: "MSIT",
      active: true,
      startDate: new Date("2024-08-15T00:00:00Z"),
      endDate: new Date("2026-06-15T00:00:00Z"),
    })
  })

  it("treats missing membership.active as inactive", async () => {
    const result = await findStudentInformation([feideGroup("fc:fs:prg", "MSIT", "Informatikk")])

    expect(result?.studyProgrammes[0]?.active).toBe(false)
  })

  it("drops groups whose Feide id has no NTNU code segment", async () => {
    const result = await findStudentInformation([
      { id: "fc:fs:emne", type: "fc:fs:emne", displayName: "Broken" },
      feideGroup("fc:fs:emne", "TDT4100", "ITGK"),
    ])

    expect(result?.courses.map((group) => group.code)).toEqual(["TDT4100"])
  })

  it("reads primary organizational units from membership", async () => {
    const result = await findStudentInformation([
      {
        id: "fc:org:ntnu.no:unit:167",
        type: "fc:orgunit",
        displayName: "Institutt for datateknologi og informatikk",
        membership: { basic: "member", primaryOrgUnit: true },
      },
      {
        id: "fc:org:ntnu.no:unit:168",
        type: "fc:orgunit",
        displayName: "Fakultet for informasjonsteknologi og elektroteknikk",
        membership: { basic: "member" },
      },
    ])

    expect(result?.orgUnits).toEqual([
      { name: "Institutt for datateknologi og informatikk", isPrimaryOrgUnit: true },
      { name: "Fakultet for informasjonsteknologi og elektroteknikk", isPrimaryOrgUnit: false },
    ])
  })

  it("ignores unrelated Feide group types", async () => {
    const result = await findStudentInformation([
      { id: "fc:org:ntnu.no:unit:123", type: "fc:org", displayName: "NTNU" },
    ])

    expect(result).toEqual({ courses: [], studyProgrammes: [], orgUnits: [] })
  })

  it("returns null on 401 so the caller can re-authenticate", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => "expired",
      })
    )

    const result = await getFeideGroupsRepository().findStudentInformation("token")

    expect(result).toBeNull()
  })

  it("throws on other Groups API failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "boom",
      })
    )

    await expect(getFeideGroupsRepository().findStudentInformation("token")).rejects.toThrow(/HTTP response 500/)
  })
})

describe("getStudyProgrammeCodeFromSpecializationCode", () => {
  it("uses the prefix before the first hyphen", () => {
    expect(getStudyProgrammeCodeFromSpecializationCode("MSIT-SWE")).toBe("MSIT")
    expect(getStudyProgrammeCodeFromSpecializationCode("BIT")).toBe("BIT")
  })
})
