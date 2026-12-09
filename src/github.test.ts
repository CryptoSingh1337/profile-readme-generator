import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { bucketCommits, getGitHubActivity, GitHubError } from './github.ts'

const now = new Date('2026-12-09T00:30:00Z')

interface Repo {
  name: string
  isPrivate: boolean
  /** Commit times, or null for a repository the token can't read. */
  commits: string[] | null
}

/** A fake GraphQL endpoint: the user query, then history queries that page 100 commits at a time. */
function fakeGitHub(repos: Repo[]) {
  const queries: { query: string; variables: Record<string, unknown> }[] = []
  const fetchImpl = (async (_url: string | URL | Request, init?: RequestInit) => {
    const { query, variables } = JSON.parse(String(init?.body)) as { query: string; variables: Record<string, unknown> }
    queries.push({ query, variables })
    if (query.includes('contributionsCollection')) {
      return Response.json({
        data: {
          user: {
            id: 'U_1',
            contributionsCollection: {
              restrictedContributionsCount: 4,
              contributionCalendar: {
                weeks: [
                  {
                    contributionDays: [
                      { date: '2026-12-07', contributionCount: 0, contributionLevel: 'NONE' },
                      { date: '2026-12-08', contributionCount: 5, contributionLevel: 'FOURTH_QUARTILE' },
                    ],
                  },
                ],
              },
              commitContributionsByRepository: repos.map((repo) => ({ repository: { owner: { login: 'ada' }, name: repo.name, isPrivate: repo.isPrivate } })),
            },
          },
        },
      })
    }
    const data: Record<string, unknown> = {}
    const errors: { type: string; message: string }[] = []
    for (let i = 0; `n${i}` in variables; i++) {
      const repo = repos.find((candidate) => candidate.name === variables[`n${i}`])!
      if (!repo.commits) {
        data[`r${i}`] = null
        errors.push({ type: 'NOT_FOUND', message: `Could not resolve to a Repository with the name 'ada/${repo.name}'.` })
        continue
      }
      const start = variables[`c${i}`] ? Number(variables[`c${i}`]) : 0
      const page = repo.commits.slice(start, start + 100)
      const more = start + 100 < repo.commits.length
      data[`r${i}`] = {
        defaultBranchRef: {
          target: { history: { pageInfo: { hasNextPage: more, endCursor: more ? String(start + 100) : null }, nodes: page.map((authoredDate) => ({ authoredDate })) } },
        },
      }
    }
    return Response.json({ data, ...(errors.length > 0 ? { errors } : {}) })
  }) as typeof fetch
  return { fetchImpl, queries }
}

const times = (count: number) => Array.from({ length: count }, (_, i) => new Date(Date.UTC(2026, 5, 1, i % 24)).toISOString())

describe('getGitHubActivity', () => {
  it('reads the calendar and pages through every repository in batches', async () => {
    const { fetchImpl, queries } = fakeGitHub([
      { name: 'big', isPrivate: true, commits: times(150) },
      { name: 'small', isPrivate: false, commits: times(3) },
      { name: 'third', isPrivate: true, commits: times(1) },
    ])
    const activity = await getGitHubActivity('ada', 'token', { now, fetchImpl, batchSize: 2 })
    assert.equal(activity.commitTimes.length, 154)
    assert.deepEqual(activity.calendar, [
      { date: '2026-12-07', count: 0, level: 0 },
      { date: '2026-12-08', count: 5, level: 4 },
    ])
    assert.equal(activity.repositories, 3)
    assert.equal(activity.privateRepositories, 2)
    assert.equal(activity.restricted, 4)
    assert.equal(activity.truncated, false)
    // The user query, big + small, third + big's second page.
    assert.equal(queries.length, 3)
    assert.equal(queries[1]!.variables['author'], 'U_1')
    assert.equal(queries[1]!.variables['since'], '2025-12-09T00:30:00.000Z')
    assert.deepEqual([queries[2]!.variables['n0'], queries[2]!.variables['n1'], queries[2]!.variables['c1']], ['third', 'big', '100'])
  })

  it('skips commit histories when only the calendar is needed', async () => {
    const { fetchImpl, queries } = fakeGitHub([{ name: 'big', isPrivate: true, commits: times(150) }])
    const activity = await getGitHubActivity('ada', 'token', { now, fetchImpl, commits: false })
    assert.equal(queries.length, 1)
    assert.equal(activity.commitTimes.length, 0)
  })

  it('leaves out repositories it cannot read, without naming them', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {})
    const { fetchImpl } = fakeGitHub([
      { name: 'secret-project', isPrivate: true, commits: null },
      { name: 'small', isPrivate: false, commits: times(3) },
    ])
    const activity = await getGitHubActivity('ada', 'token', { now, fetchImpl })
    assert.equal(activity.commitTimes.length, 3)
    assert.equal(activity.repositories, 1)
    const message = String(warn.mock.calls[0]?.arguments[0])
    assert.match(message, /Could not read the commits of 1 repository \(NOT_FOUND\)/)
    assert.doesNotMatch(message, /secret-project/)
  })

  it('stops at the query limit and says so', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {})
    const { fetchImpl, queries } = fakeGitHub([{ name: 'huge', isPrivate: false, commits: times(450) }])
    const activity = await getGitHubActivity('ada', 'token', { now, fetchImpl, maxQueries: 3 })
    assert.equal(queries.length, 3)
    assert.equal(activity.commitTimes.length, 200)
    assert.equal(activity.truncated, true)
    assert.match(String(warn.mock.calls[0]?.arguments[0]), /Stopped reading commits after 3 GitHub queries/)
  })

  it('explains a rejected token, a rate limit and a missing user', async () => {
    const status = (code: number) => (async () => new Response('{}', { status: code })) as unknown as typeof fetch
    await assert.rejects(getGitHubActivity('ada', 'bad', { now, fetchImpl: status(401) }), (error: unknown) => error instanceof GitHubError && /rejected the token \(401\)/.test(error.message))
    await assert.rejects(getGitHubActivity('ada', 'token', { now, fetchImpl: status(403) }), /rate limit/)
    const missing = (async () => Response.json({ data: { user: null }, errors: [{ type: 'NOT_FOUND', message: "Could not resolve to a User with the login of 'nobody'." }] })) as unknown as typeof fetch
    await assert.rejects(getGitHubActivity('nobody', 'token', { now, fetchImpl: missing }), /no data for user "nobody": Could not resolve/)
  })
})

describe('bucketCommits', () => {
  it('counts hours and weekdays in the given timezone', () => {
    // Sunday 20:00 UTC is Monday 01:30 in Kolkata; Monday 03:00 UTC is Monday 08:30.
    const commits = [new Date('2026-12-06T20:00:00Z'), new Date('2026-12-07T03:00:00Z')]
    const kolkata = bucketCommits(commits, 'Asia/Kolkata')
    assert.equal(kolkata.total, 2)
    assert.equal(kolkata.hours[1], 1)
    assert.equal(kolkata.hours[8], 1)
    assert.deepEqual(kolkata.weekdays, [2, 0, 0, 0, 0, 0, 0])

    const utc = bucketCommits(commits, 'UTC')
    assert.equal(utc.hours[20], 1)
    assert.equal(utc.hours[3], 1)
    assert.deepEqual(utc.weekdays, [1, 0, 0, 0, 0, 0, 1])
  })

  it('puts midnight in hour 0', () => {
    assert.equal(bucketCommits([new Date('2026-12-07T00:00:00Z')], 'UTC').hours[0], 1)
  })
})
