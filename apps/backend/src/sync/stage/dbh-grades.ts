import { DBH_GRADES_FILENAME, writeJson } from "../files"
import type { SyncContext } from "../sync"

export async function stageDbhGrades(context: SyncContext) {
  const dbhGrades = await context.dbhService.getAllDbhGrades()
  writeJson(DBH_GRADES_FILENAME, dbhGrades)

  return dbhGrades
}
