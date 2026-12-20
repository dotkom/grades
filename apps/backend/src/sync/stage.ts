import { stageDbhCourses } from "./stage/dbh-courses"
import { stageDbhGrades } from "./stage/dbh-grades"
import { stageNtnuCourses } from "./stage/ntnu-courses"
import type { SyncContext } from "./sync"

export async function stage(context: SyncContext) {
  const dbhGrades = await stageDbhGrades(context)
  const dbhCourses = await stageDbhCourses(context)

  await stageNtnuCourses(context, dbhCourses, dbhGrades)
}
