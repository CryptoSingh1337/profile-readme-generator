import { setTimeout as sleep } from 'node:timers/promises'

/** A request that got no HTTP response at all, even after retrying. */
export class NetworkError extends Error {
  override name = 'NetworkError'
}

export interface NetworkRetryOptions {
  attempts?: number
  delayMs?: number
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

/**
 * fetch() that retries when the request doesn't get an HTTP response at all (DNS, reset, timeout), so a
 * scheduled run doesn't fail on a network blip. HTTP errors are returned as they are, for the caller.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  { attempts = 3, delayMs = 3_000, timeoutMs = 30_000, fetchImpl = fetch }: NetworkRetryOptions = {},
): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
    } catch (error) {
      const reason = networkReason(error)
      if (attempt >= attempts) {
        throw new NetworkError(`Could not reach ${new URL(url).host} after ${attempts} attempts (${reason}).`)
      }
      console.warn(`Request to ${new URL(url).pathname} failed (${reason}), retrying in ${delayMs / 1000}s…`)
      await sleep(delayMs)
    }
  }
}

/** fetch() reports most network failures as "fetch failed" with the real reason in `cause`. */
function networkReason(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  if (error.name === 'TimeoutError') return 'timed out'
  const cause = error.cause as { code?: string; message?: string } | undefined
  return cause?.code ?? cause?.message ?? error.message
}
