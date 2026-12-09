import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fetchWithRetry, NetworkError } from './http.ts'

const networkError = () => new TypeError('fetch failed', { cause: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }) })

describe('fetchWithRetry', () => {
  it('retries a network failure and returns the response that follows', async () => {
    let calls = 0
    const fetchImpl = (async () => {
      calls++
      if (calls < 3) throw networkError()
      return new Response('{}', { status: 200 })
    }) as typeof fetch
    const response = await fetchWithRetry('https://wakatime.com/api/v1/x', {}, { delayMs: 0, fetchImpl })
    assert.equal(response.status, 200)
    assert.equal(calls, 3)
  })

  it('names the host and the cause when every attempt fails', async () => {
    const fetchImpl = (async () => {
      throw networkError()
    }) as typeof fetch
    await assert.rejects(
      fetchWithRetry('https://wakatime.com/api/v1/x', {}, { attempts: 2, delayMs: 0, fetchImpl }),
      (error: unknown) =>
        error instanceof NetworkError && /Could not reach wakatime\.com after 2 attempts \(ECONNRESET\)/.test(error.message),
    )
  })

  it('does not retry HTTP errors', async () => {
    let calls = 0
    const fetchImpl = (async () => {
      calls++
      return new Response('nope', { status: 500 })
    }) as typeof fetch
    const response = await fetchWithRetry('https://wakatime.com/api/v1/x', {}, { delayMs: 0, fetchImpl })
    assert.equal(response.status, 500)
    assert.equal(calls, 1)
  })
})
