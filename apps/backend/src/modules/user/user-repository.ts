import type { DBHandle } from "@grades/db"
import { parseOrReport } from "../../invariant"
import { type Department, DepartmentSchema, type Faculty, FacultySchema } from "../course/course-types"
import {
  type StudyProgramme,
  StudyProgrammeSchema,
  type StudyProgrammeWrite,
  type StudySpecialization,
  StudySpecializationSchema,
  type StudySpecializationWrite,
  type UserCourseWrite,
  type UserStudyProgramme,
  UserStudyProgrammeSchema,
  type UserStudyProgrammeWrite,
  type UserUpdate,
} from "./user-types"

export interface UserRepository {
  updateUser(handle: DBHandle, userId: string, data: UserUpdate): Promise<void>
  findManyUserStudyProgrammes(handle: DBHandle, userId: string): Promise<UserStudyProgramme[]>
  findUserPrimaryDepartment(handle: DBHandle, userId: string): Promise<Department | null>
  findUserPrimaryFaculty(handle: DBHandle, userId: string): Promise<Faculty | null>
  upsertUserCourse(handle: DBHandle, userId: string, data: UserCourseWrite): Promise<void>
  upsertUserStudyProgramme(handle: DBHandle, userId: string, data: UserStudyProgrammeWrite): Promise<void>
  upsertStudyProgramme(handle: DBHandle, data: StudyProgrammeWrite): Promise<StudyProgramme>
  upsertStudySpecialization(handle: DBHandle, data: StudySpecializationWrite): Promise<StudySpecialization>
}

export function getUserRepository(): UserRepository {
  return {
    updateUser: async (handle, userId, data) => {
      await handle.user.update({
        where: { id: userId },
        data,
      })
    },
    findManyUserStudyProgrammes: async (handle, userId) => {
      const programmes = await handle.userStudyProgramme.findMany({
        where: { userId },
        include: { studyProgramme: true, studySpecialization: true },
        orderBy: {
          endDate: { sort: "desc", nulls: "first" },
        },
      })

      return parseOrReport(UserStudyProgrammeSchema.array(), programmes)
    },
    findUserPrimaryDepartment: async (handle, userId) => {
      const result = await handle.user.findUnique({
        where: { id: userId },
        include: { primaryDepartment: true },
      })

      return parseOrReport(DepartmentSchema.nullable(), result?.primaryDepartment)
    },
    findUserPrimaryFaculty: async (handle, userId) => {
      const result = await handle.user.findUnique({
        where: { id: userId },
        include: { primaryFaculty: true },
      })

      return parseOrReport(FacultySchema.nullable(), result?.primaryFaculty)
    },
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
