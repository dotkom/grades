import { secondsToMilliseconds } from "date-fns"
import pLimit from "p-limit"
import pRetry, { AbortError } from "p-retry"

const FETCH_TIMEOUT = secondsToMilliseconds(3)
const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504])

const FETCH_CONCURRENCY = 1
const limitFetch = pLimit(FETCH_CONCURRENCY)

export async function fetchPage(url: string): Promise<string | null> {
  return limitFetch(async () => {
    return pRetry(
      async () => {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT),
        })

        if (response.status === 404) {
          return null
        }

        if (RETRYABLE_STATUS_CODES.has(response.status)) {
          throw new Error()
        }

        if (!response.ok) {
          throw new AbortError(`Failed to fetch data for url ${url}: ${response.status}`)
        }

        return response.text()
      },
      {
        retries: 1,
        factor: 2,
        minTimeout: 500,
        maxTimeout: 2000,
        randomize: true,
      }
    )
  })
}
