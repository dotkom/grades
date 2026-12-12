import { getLogger } from "@grades/logger"
import { z } from "zod"

const SUBJECT_GROUP_TYPE = "fc:fs:emne"
const STUDY_PROGRAMME_GROUP_TYPE = "fc:fs:prg"
const STUDY_SPECIALIZATION_GROUP_TYPE = "fc:fs:str"

export interface FeideGroupsRepository {
  /**
   * Fetches student information from the Feide Groups API using the provided access token.
   *
   * @param accessToken - The OAuth2 access token for authentication.
   * @returns A promise that resolves to an object containing the student's courses, study programmes, and specializations.
   * @throws An error if the request fails or if the response is not in the expected format.
   *
   * NOTE: The access token (which is opaque) can be expired in which case we get a 401 unauthorized response. In this
   * scenario, the caller should handle the error and re-authenticate the user to get a new access token.
   *
   * @see https://docs.feide.no/reference/apis/groups_api/index.html
   */
  findStudentInformation(accessToken: string): Promise<StudentInformation | null>
}

export function getFeideGroupsRepository(): FeideGroupsRepository {
  const logger = getLogger("feide-groups-repository")

  return {
    async findStudentInformation(accessToken) {
      const response = await fetch("https://groups-api.dataporten.no/groups/me/groups?showAll=true", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      })

      if (!response.ok) {
        const output = await response.text()
        logger.error(
          "Failed to fetch student groups from Feide Groups API: %o for HTTP response %d",
          output,
          response.status
        )

        // In case of a 401, we can continue as the access token is likely expired.
        if (response.status === 401) {
          logger.warn("Access token is likely expired, returning null")
          return null
        }

        throw new Error(
          `Failed to fetch student groups from Feide Groups API: ${output} for HTTP response ${response.status}`
        )
      }

      const raw = await response.json()
      const responseGroups = z.array(FeideResponseGroupSchema).parse(raw)

      const courses = responseGroups
        .filter((group) => group.type === SUBJECT_GROUP_TYPE) //
        .map(feideGroupToNTNUGroup)
        .filter((group) => group !== null)

      const studySpecializations = responseGroups
        .filter((group) => group.type === STUDY_SPECIALIZATION_GROUP_TYPE)
        .map(feideGroupToNTNUGroup)
        .filter((group) => group !== null)

      const studyProgrammes = responseGroups
        .filter((group) => group.type === STUDY_PROGRAMME_GROUP_TYPE)
        .map((group) => {
          const studyProgramme = feideGroupToNTNUGroup(group)
          if (studyProgramme === null) {
            return null
          }

          const specializations = studySpecializations.filter(
            (specialization) => getStudyProgrammeCodeFromSpecializationCode(specialization.code) === studyProgramme.code
          )

          return {
            ...studyProgramme,
            specializations,
          }
        })
        .filter((studyProgramme) => studyProgramme !== null)

      return {
        courses,
        studyProgrammes,
      }
    },
  }
}

const feideGroupToNTNUGroup = (group: FeideResponseGroup): NTNUGroup | null => {
  // fc:fs:fs:<type>:<domain>:<id>:<version>
  //                          ^^^^
  const code = group.id.split(":")[5]
  if (code === undefined || code === "") {
    return null
  }

  return {
    code,
    name: group.displayName,
    startDate: group.membership?.notBefore !== undefined ? new Date(group.membership.notBefore) : undefined,
    endDate: group.membership?.notAfter !== undefined ? new Date(group.membership.notAfter) : undefined,
    active: group.membership?.active ?? false,
  }
}

export const getStudyProgrammeCodeFromSpecializationCode = (specializationCode: string): string => {
  // <studyProgrammeCode>-<specializationCode>
  // ^^^^^^^^^^^^^^^^^^^^
  return specializationCode.split("-")[0]
}

const FeideResponseGroupSchema = z.object({
  id: z.string(),
  type: z.string(),
  displayName: z.string(),
  parent: z.string().optional(),
  membership: z
    .object({
      basic: z.string(),
      active: z.boolean().optional(),
      displayName: z.string().optional(),
      notAfter: z.string().optional(),
      notBefore: z.string().optional(),
    })
    .optional(),
})

type FeideResponseGroup = z.infer<typeof FeideResponseGroupSchema>

export type NTNUGroup = {
  name: string
  code: string
  startDate?: Date
  endDate?: Date
  active: boolean
}

export type FeideStudyProgramme = NTNUGroup & {
  specializations: NTNUGroup[]
}

export type StudentInformation = {
  courses: NTNUGroup[]
  studyProgrammes: FeideStudyProgramme[]
}
