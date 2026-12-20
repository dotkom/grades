import { DBH_COURSES_FILENAME, writeJson } from "../files"
import type { SyncContext } from "../sync"

export async function stageDbhCourses(context: SyncContext) {
  const dbhCourses = await context.dbhService.getAllCourseRecords()
  writeJson(DBH_COURSES_FILENAME, dbhCourses)

  return dbhCourses
}
