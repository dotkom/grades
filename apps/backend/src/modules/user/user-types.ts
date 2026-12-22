import z from "zod"
import { CourseSchema } from "../course/course-types"
import { UserCourseEnrollmentStatusSchema } from "./user-enrollment-status-types"

// biome-ignore lint/performance/noBarrelFile: i really want to tho
export { UserCourseEnrollmentStatusSchema, type UserCourseEnrollmentStatus } from "./user-enrollment-status-types"

export const UserCourseEnrollmentStatusEnum = UserCourseEnrollmentStatusSchema.enum

export const UserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  feideSubject: z.string(),
  emailVerified: z.boolean(),
  image: z.string().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
  primaryDepartmentId: z.string().nullable(),
  primaryFacultyId: z.string().nullable(),
})
export type User = z.infer<typeof UserSchema>

export const UserUpdateSchema = UserSchema.pick({
  primaryDepartmentId: true,
  primaryFacultyId: true,
})
export type UserUpdate = z.infer<typeof UserUpdateSchema>

export const UserCourseSchema = z.object({
  userId: UserSchema.shape.id,
  courseId: CourseSchema.shape.id,
  startDate: z.date().nullable(),
  endDate: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
})
export type UserCourse = z.infer<typeof UserCourseSchema>

export const UserCourseWriteSchema = UserCourseSchema.pick({
  courseId: true,
  startDate: true,
  endDate: true,
})
export type UserCourseWrite = z.infer<typeof UserCourseWriteSchema>

export const StudyProgrammeSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
})
export type StudyProgramme = z.infer<typeof StudyProgrammeSchema>
export const StudyProgrammeWriteSchema = StudyProgrammeSchema.omit({ id: true })
export type StudyProgrammeWrite = z.infer<typeof StudyProgrammeWriteSchema>

export const StudySpecializationSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
  studyProgrammeId: z.string(),
})
export type StudySpecialization = z.infer<typeof StudySpecializationSchema>
export const StudySpecializationWriteSchema = StudySpecializationSchema.omit({ id: true })
export type StudySpecializationWrite = z.infer<typeof StudySpecializationWriteSchema>

export const UserStudyProgrammeSchema = z.object({
  userId: UserSchema.shape.id,
  studyProgramme: StudyProgrammeSchema,
  studySpecialization: StudySpecializationSchema.nullable(),
  startDate: z.date().nullable(),
  endDate: z.date().nullable(),
})
export type UserStudyProgramme = z.infer<typeof UserStudyProgrammeSchema>

export const UserStudyProgrammeWriteSchema = z.object({
  studyProgrammeId: z.string(),
  studySpecializationId: z.string().nullable(),
  startDate: z.date().nullable(),
  endDate: z.date().nullable(),
})
export type UserStudyProgrammeWrite = z.infer<typeof UserStudyProgrammeWriteSchema>
