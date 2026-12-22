import fs from "node:fs"
import path from "node:path"
import type z from "zod"

const DATA_DIR = path.join(import.meta.dirname, "data")

export const DBH_GRADES_FILENAME = "grades.json"
export const DBH_COURSES_FILENAME = "courses.json"
export const NTNU_COURSES_FILENAME = "ntnu-courses.jsonl"
export const ORG_UNITS_FILENAME = "org-units.json"

const STAGED_FILENAMES = [DBH_GRADES_FILENAME, DBH_COURSES_FILENAME, NTNU_COURSES_FILENAME, ORG_UNITS_FILENAME]

function ensureDataDirExists() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
}

function getFilePathFor(filename: string) {
  return path.join(DATA_DIR, filename)
}

/**
 * Deletes all staged files in the data directory to reset the sync.
 */
export function deleteStagedFiles() {
  for (const filename of STAGED_FILENAMES) {
    const filePath = getFilePathFor(filename)
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  }
}

export function readJson<T>(filename: string, schema: z.ZodType<T>): T {
  const filePath = getFilePathFor(filename)
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}. Run stage before read.`)
  }

  const file = fs.readFileSync(filePath, "utf8")
  const json = JSON.parse(file)

  return schema.parse(json)
}

export function writeJson<T>(filename: string, data: T) {
  ensureDataDirExists()
  fs.writeFileSync(getFilePathFor(filename), JSON.stringify(data))
}

/**
 * Opens a JSONL file for appending. If the last line is not valid JSON, that write
 * was interrupted and is removed so the next append starts on a fresh line.
 */
export function createAppendWriter(filename: string) {
  const filePath = getFilePathFor(filename)
  ensureDataDirExists()
  repairLastJsonLine(filePath)
  let queue: Promise<void> = Promise.resolve()

  return function append(record: unknown): Promise<void> {
    const line = `${JSON.stringify(record)}\n`

    const write = queue.then(() => {
      return fs.promises.appendFile(filePath, line)
    })
    queue = write.then(
      () => undefined,
      () => undefined
    )
    return write
  }
}

/**
 * Checks whether the last line of the JSONL file is a valid JSON line.
 */
export function isJsonLinesFileComplete(filename: string) {
  const filePath = getFilePathFor(filename)
  if (!fs.existsSync(filePath)) {
    return true
  }

  const lastLine = getLastJsonLine(fs.readFileSync(filePath, "utf8"))
  return lastLine === undefined || isParsableJson(lastLine)
}

/**
 * Reads JSONL records. If the last line is not valid JSON, that interrupted write is ignored.
 */
export function readJsonLines<T>(filename: string, schema: z.ZodType<T>): T[] {
  const filePath = getFilePathFor(filename)
  if (!fs.existsSync(filePath)) {
    return []
  }

  const lines = getJsonLines(fs.readFileSync(filePath, "utf8"))
  const lastLine = lines.at(-1)
  if (lastLine !== undefined && !isParsableJson(lastLine)) {
    lines.pop()
  }

  return lines.map((line) => schema.parse(JSON.parse(line)))
}

function getJsonLines(raw: string) {
  return raw.split("\n").filter((line) => line !== "")
}

function getLastJsonLine(raw: string) {
  return getJsonLines(raw).at(-1)
}

function isParsableJson(text: string) {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

/**
 * Drops an unparsable last line, and adds a trailing newline when the last record is
 * complete JSON but the file does not already end with one.
 */
function repairLastJsonLine(filePath: string) {
  if (!fs.existsSync(filePath)) {
    return
  }

  const raw = fs.readFileSync(filePath, "utf8")
  if (raw === "") {
    return
  }

  const lines = getJsonLines(raw)
  const lastLine = lines.at(-1)
  if (lastLine !== undefined && !isParsableJson(lastLine)) {
    lines.pop()
    const repaired = lines.length === 0 ? "" : `${lines.join("\n")}\n`
    fs.writeFileSync(filePath, repaired)
    return
  }

  if (!raw.endsWith("\n")) {
    fs.appendFileSync(filePath, "\n")
  }
}
