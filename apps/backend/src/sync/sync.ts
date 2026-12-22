import type { DBHandle } from "@grades/db"
import { createConfiguration } from "src/configuration"
import { createServiceLayer, createThirdPartyClients } from "src/modules/core"
import type { CourseService } from "src/modules/course/course-service"
import type { GradeDistributionService } from "src/modules/grade-distribution/grade-distribution-service"
import { commit } from "./commit"
import { getDbhService, type DbhService } from "./dbh/dbh-service"
import { deleteStagedFiles } from "./files"
import { getNtnuCoursePageScraper, type NtnuCoursePageScraper } from "./ntnu/ntnu-course-page-scraper"
import { stage } from "./stage"
import { getNtnuOrganizationsScraper, type NtnuOrganizationsScraper } from "./ntnu/ntnu-organizations-scraper"

/*
This script is divided into two steps: stage and commit.

Stage:
Scrapes NTNU pages and fetches data from DBH and other sources, and writes
the results to files in the `/data` directory. This is done so that
the sync can be restarted without re-fetching all data by saving the it in intermediate files.

Commit:
Reads the staged files and writes the data to the database.
*/

export interface SyncContext {
  dbhService: DbhService
  ntnuCoursePageScraper: NtnuCoursePageScraper
  ntnuOrganizationsPageScraper: NtnuOrganizationsScraper
  gradeDistributionService: GradeDistributionService
  courseService: CourseService
  dbHandle: DBHandle
}

const commands = ["stage", "commit", "run"] as const
type Command = (typeof commands)[number]

const USAGE = "Usage: sync <stage|commit|run> [--fresh]"

function isCommand(value: string | undefined): value is Command {
  return value !== undefined && commands.some((command) => command === value)
}

async function createSyncContext(): Promise<SyncContext> {
  const configuration = createConfiguration()
  const dependencies = createThirdPartyClients(configuration)
  const serviceLayer = await createServiceLayer(dependencies)
  const prisma = serviceLayer.prisma

  return {
    dbhService: getDbhService(),
    ntnuCoursePageScraper: getNtnuCoursePageScraper(),
    ntnuOrganizationsPageScraper: getNtnuOrganizationsScraper(),
    gradeDistributionService: serviceLayer.gradeDistributionService,
    courseService: serviceLayer.courseService,
    dbHandle: prisma,
  }
}

const args = process.argv.slice(2)
const [command, ...flags] = args
if (!isCommand(command)) {
  throw new Error(USAGE)
}

const unknownFlags = flags.filter((flag) => flag !== "--fresh")
if (unknownFlags.length > 0) {
  throw new Error(USAGE)
}

const isFreshSync = flags.includes("--fresh")
if (isFreshSync && command === "commit") {
  throw new Error("--fresh applies to stage and run")
}

const syncContext = await createSyncContext()

if (isFreshSync) {
  console.log("Deleting staged files")
  deleteStagedFiles()
}

if (command === "stage" || command === "run") {
  console.log("Staging")
  await stage(syncContext)
}

if (command === "commit" || command === "run") {
  console.log("Committing")
  await commit(syncContext)
}
