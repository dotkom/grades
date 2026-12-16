import z from "zod"

export const UserCourseEnrollmentStatusSchema = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED"])
export type UserCourseEnrollmentStatus = z.infer<typeof UserCourseEnrollmentStatusSchema>
