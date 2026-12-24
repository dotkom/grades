import { createPrisma } from "./index"
import { getCourseFixtures, getCourseOfferingFixtures } from "./fixtures/course"
import { getGradeDistributionFixtures } from "./fixtures/grade"

if (process.env.DATABASE_URL === undefined) {
  throw new Error("Missing database url")
}

if (process.env.DATABASE_URL.includes("prod")) {
  throw new Error("Tried adding fixtures to a production database")
}

const db = createPrisma(process.env.DATABASE_URL)

const courseInput = getCourseFixtures()
await db.course.createMany({ data: courseInput, skipDuplicates: true })

const courseOfferingInput = getCourseOfferingFixtures()
await db.courseOffering.createMany({ data: courseOfferingInput, skipDuplicates: true })

const gradeDistributionInput = getGradeDistributionFixtures()
await db.gradeDistribution.createMany({ data: gradeDistributionInput, skipDuplicates: true })
