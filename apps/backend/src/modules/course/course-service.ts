import type { DBHandle } from "@grades/db"
import type { CourseDetail } from "./course-detail"
import type { CourseRepository } from "./course-repository"
import type {
  Course,
  CourseCreditReductionWrite,
  CourseFilterQuery,
  CourseId,
  CourseIdCode,
  CourseListItem,
  CourseSitemapEntry,
  CourseWrite,
  CreditReduction,
  Department,
  Faculty,
} from "./course-types"

export interface CourseService {
  findMany(
    handle: DBHandle,
    query: CourseFilterQuery,
    offset: number,
    limit: number
  ): Promise<{ courses: CourseListItem[]; totalCount: number }>
  findAll(handle: DBHandle): Promise<Course[]>
  find(handle: DBHandle, code: string): Promise<CourseDetail | null>
  findIdsByCodes(handle: DBHandle, codes: string[]): Promise<CourseIdCode[]>
  create(handle: DBHandle, data: CourseWrite): Promise<Course>
  update(handle: DBHandle, id: CourseId, data: Partial<CourseWrite>): Promise<Course>
  findManyFaculties(handle: DBHandle): Promise<Faculty[]>
  findManyDepartments(handle: DBHandle): Promise<Department[]>
  findManySitemapEntries(handle: DBHandle): Promise<CourseSitemapEntry[]>
  upsertCreditReduction(handle: DBHandle, data: CourseCreditReductionWrite): Promise<CreditReduction>
}

export function getCourseService(courseRepository: CourseRepository): CourseService {
  return {
    async findMany(handle, query, offset, limit) {
      return courseRepository.findMany(handle, query, offset, limit)
    },

    async findAll(handle) {
      return courseRepository.findAll(handle)
    },

    async find(handle, code) {
      return courseRepository.find(handle, code)
    },

    async findIdsByCodes(handle, codes) {
      return courseRepository.findIdsByCodes(handle, codes)
    },

    async create(handle, data) {
      return courseRepository.create(handle, data)
    },

    async update(handle, id, data) {
      return courseRepository.update(handle, id, data)
    },

    async findManyFaculties(handle) {
      return courseRepository.findManyFaculties(handle)
    },

    async findManyDepartments(handle) {
      return courseRepository.findManyDepartments(handle)
    },

    async findManySitemapEntries(handle) {
      return courseRepository.findManySitemapEntries(handle)
    },

    async upsertCreditReduction(handle, data) {
      return courseRepository.upsertCreditReduction(handle, data)
    },
  }
}
