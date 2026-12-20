import type { Course } from "../../modules/course/course-types"
import type { GradeDistribution } from "../../modules/grade-distribution/grade-distribution-types"
import type { DbhSemesterGrade } from "../dbh/dbh-types"
import { parseDbhGradesToGradeDistributionWrites, selectDbhGradesToWrite } from "../resolve/grade-distributions"
import type { SyncContext } from "../sync"

export async function commitGradeDistributions(
  context: SyncContext,
  dbhGradesForCourse: DbhSemesterGrade[],
  existingGradeDistributions: GradeDistribution[],
  syncedCourse: Course
) {
  const dbhGradesToWrite = selectDbhGradesToWrite(dbhGradesForCourse, existingGradeDistributions)
  const gradeDistributionWrites = parseDbhGradesToGradeDistributionWrites(dbhGradesToWrite, syncedCourse.id)

  if (gradeDistributionWrites.length === 0) {
    return existingGradeDistributions
  }

  const createdGradeDistributions = await context.gradeDistributionService.createMany(
    context.dbHandle,
    gradeDistributionWrites
  )
  return [...existingGradeDistributions, ...createdGradeDistributions]
}
