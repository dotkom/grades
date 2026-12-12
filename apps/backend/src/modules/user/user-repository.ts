import type { DBHandle } from "@grades/db"
import { parseOrReport } from "../../invariant"
import {
  type StudyProgramme,
  StudyProgrammeSchema,
  type StudyProgrammeWrite,
  type StudySpecialization,
  StudySpecializationSchema,
  type StudySpecializationWrite,
  type UserCourseWrite,
  type UserStudyProgrammeWrite,
} from "./user-types"

export interface UserRepository {
  upsertUserCourse(handle: DBHandle, userId: string, data: UserCourseWrite): Promise<void>
  upsertUserStudyProgramme(handle: DBHandle, userId: string, data: UserStudyProgrammeWrite): Promise<void>
  upsertStudyProgramme(handle: DBHandle, data: StudyProgrammeWrite): Promise<StudyProgramme>
  upsertStudySpecialization(handle: DBHandle, data: StudySpecializationWrite): Promise<StudySpecialization>
}

export function getUserRepository(): UserRepository {
  return {
    upsertUserCourse: async (handle, userId, data) => {
      const { courseId, startDate, endDate } = data

      await handle.userCourse.upsert({
        where: { userId_courseId: { userId, courseId } },
        update: {
          startDate,
          endDate,
        },
        create: {
          userId,
          startDate,
          endDate,
          courseId,
        },
      })
    },
    upsertUserStudyProgramme: async (handle, userId, data) => {
      const { studyProgrammeId } = data

      await handle.userStudyProgramme.upsert({
        where: { userId_studyProgrammeId: { userId, studyProgrammeId } },
        update: data,
        create: {
          ...data,
          userId,
        },
      })
    },
    upsertStudyProgramme: async (handle, data) => {
      const studyProgramme = await handle.studyProgramme.upsert({
        where: { code: data.code },
        update: data,
        create: data,
      })

      return parseOrReport(StudyProgrammeSchema, studyProgramme)
    },
    upsertStudySpecialization: async (handle, data) => {
      const studySpecialization = await handle.studySpecialization.upsert({
        where: { code: data.code },
        update: data,
        create: data,
      })

      return parseOrReport(StudySpecializationSchema, studySpecialization)
    },
  }
}
