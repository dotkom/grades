import z from "zod"

export const UserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  feideSubject: z.string(),
  emailVerified: z.boolean(),
  image: z.string().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
})
export type User = z.infer<typeof UserSchema>

export const UserCourseWriteSchema = z.object({
  courseId: z.string(),
  startDate: z.date().nullable(),
  endDate: z.date().nullable(),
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

export const UserStudyProgrammeWriteSchema = z.object({
  studyProgrammeId: z.string(),
  studySpecializationId: z.string().nullable(),
  startDate: z.date().nullable(),
  endDate: z.date().nullable(),
})
export type UserStudyProgrammeWrite = z.infer<typeof UserStudyProgrammeWriteSchema>
