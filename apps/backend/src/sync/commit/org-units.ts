import { OrgUnitType, type StagedOrgUnit } from "../stage/org-units"
import type { SyncContext } from "../sync"

export async function commitOrgUnits(context: SyncContext, orgUnits: StagedOrgUnit[]) {
  const stagedFaculties = orgUnits.filter((orgUnit) => orgUnit.type === OrgUnitType.FACULTY)
  const stagedDepartments = orgUnits.filter((orgUnit) => orgUnit.type === OrgUnitType.DEPARTMENT)

  for (const faculty of stagedFaculties) {
    await context.courseService.upsertFaculty(context.dbHandle, {
      code: faculty.code,
      nameNo: faculty.nameNo,
      nameEn: faculty.nameEn,
      lastValidYear: faculty.lastValidYear,
    })
  }

  const facultiesAfterSync = await context.courseService.findManyFaculties(context.dbHandle)

  for (const department of stagedDepartments) {
    const faculty = facultiesAfterSync.find((faculty) => faculty.code === department.facultyCode)
    if (!faculty) {
      console.warn(`Faculty ${department.facultyCode} not found for department ${department.code} ${department.nameNo}`)
      continue
    }

    await context.courseService.upsertDepartment(context.dbHandle, {
      code: department.code,
      nameNo: department.nameNo,
      nameEn: department.nameEn,
      lastValidYear: department.lastValidYear,
      facultyId: faculty.id,
    })
  }
}
