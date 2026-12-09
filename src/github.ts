import { fetchWithRetry } from './http.ts'

const MAX_BYTES = 1_000_000
const IMAGE_TYPES = ['image/png', 'image/jpeg']

/**
 * Downloads a GitHub user's avatar as a data URI, for embedding in the intro card: an SVG shown as an
 * image can't load external images. Needs no token. Returns null (and logs why) when it can't, so the
 * card can fall back to initials instead of failing the run.
 */
export async function fetchAvatar(
  login: string,
  { size = 192, timeoutMs = 10_000, fetchImpl = fetch }: { size?: number; timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<string | null> {
  const url = `https://github.com/${encodeURIComponent(login)}.png?size=${size}`
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) })
    if (!response.ok) {
      console.warn(`Could not download the GitHub avatar of ${login} (HTTP ${response.status}); using initials instead.`)
      return null
    }
    const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? ''
    if (!IMAGE_TYPES.includes(type)) {
      console.warn(`The GitHub avatar of ${login} came back as "${type}", not PNG or JPEG; using initials instead.`)
      return null
    }
    const bytes = Buffer.from(await response.arrayBuffer())
    if (bytes.length > MAX_BYTES) {
      console.warn(`The GitHub avatar of ${login} is larger than 1 MB; using initials instead.`)
      return null
    }
    return `data:${type};base64,${bytes.toString('base64')}`
  } catch (error) {
    console.warn(`Could not download the GitHub avatar of ${login} (${(error as Error).message}); using initials instead.`)
    return null
  }
}

export class GitHubError extends Error {
  override name = 'GitHubError'
}

const GRAPHQL_URL = 'https://api.github.com/graphql'

interface GraphqlResult<T> {
  data: T | null
  /** Error types such as NOT_FOUND or FORBIDDEN; messages can name private repositories, so they aren't logged. */
  errorTypes: string[]
  errorMessages: string[]
}

async function graphql<T>(token: string, query: string, variables: Record<string, unknown>, fetchImpl: typeof fetch): Promise<GraphqlResult<T>> {
  const response = await fetchWithRetry(
    GRAPHQL_URL,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-readme-generator' },
      body: JSON.stringify({ query, variables }),
    },
    { fetchImpl },
  )
  if (response.status === 401) {
    throw new GitHubError('GitHub rejected the token (401). Check the github-token input, or GITHUB_TOKEN in .env for local runs.')
  }
  if (response.status === 403 || response.status === 429) {
    throw new GitHubError(`GitHub refused the request (${response.status}), most likely because of a rate limit. Try again later.`)
  }
  if (!response.ok) {
    throw new GitHubError(`GitHub's GraphQL API failed with ${response.status}: ${(await response.text()).slice(0, 300)}`)
  }
  const json = (await response.json()) as { data?: T | null; errors?: { type?: string; message?: string }[] }
  const errors = json.errors ?? []
  return {
    data: json.data ?? null,
    errorTypes: errors.map((error) => error.type ?? 'ERROR'),
    errorMessages: errors.map((error) => error.message ?? 'unknown error'),
  }
}

/** One day of the contribution calendar. `level` is GitHub's own shade, 0 (none) to 4. */
export interface ContributionDay {
  date: string
  count: number
  level: number
}

export interface GitHubActivity {
  /** The last 12 months, oldest first. */
  calendar: ContributionDay[]
  /** When each commit was authored; GitHub gives these in UTC. */
  commitTimes: Date[]
  /** Repositories with commits in the period that the token can read. */
  repositories: number
  privateRepositories: number
  /** Private contributions the token can't see: counted in the calendar, missing from the commit cards. */
  restricted: number
  /** True when the query limit was reached before every commit was read. */
  truncated: boolean
}

const LEVELS: Record<string, number> = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 }

const DAY_MS = 86_400_000

interface UserQuery {
  user: {
    id: string
    contributionsCollection: {
      restrictedContributionsCount: number
      contributionCalendar: { weeks: { contributionDays: { date: string; contributionCount: number; contributionLevel: string }[] }[] }
      commitContributionsByRepository: { repository: { owner: { login: string }; name: string; isPrivate: boolean } }[]
    }
  } | null
}

const USER_QUERY = `query ($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    id
    contributionsCollection(from: $from, to: $to) {
      restrictedContributionsCount
      contributionCalendar { weeks { contributionDays { date contributionCount contributionLevel } } }
      commitContributionsByRepository(maxRepositories: 100) { repository { owner { login } name isPrivate } }
    }
  }
}`

interface History {
  pageInfo: { hasNextPage: boolean; endCursor: string | null }
  nodes: { authoredDate: string }[]
}
type HistoryQuery = Record<string, { defaultBranchRef: { target: { history?: History } } | null } | null>

/** One query for the commit history of several repositories, one alias each. */
function historyQuery(count: number): string {
  const variables = Array.from({ length: count }, (_, i) => `$o${i}: String!, $n${i}: String!, $c${i}: String`).join(', ')
  const fields = Array.from(
    { length: count },
    (_, i) =>
      `r${i}: repository(owner: $o${i}, name: $n${i}) { defaultBranchRef { target { ... on Commit { history(first: 100, after: $c${i}, since: $since, until: $until, author: { id: $author }) { pageInfo { hasNextPage endCursor } nodes { authoredDate } } } } } }`,
  ).join('\n  ')
  return `query ($author: ID!, $since: GitTimestamp!, $until: GitTimestamp!, ${variables}) {\n  ${fields}\n}`
}

/**
 * The contribution calendar and the time of every commit over the last 12 months, through GitHub's
 * GraphQL API. Commits are read from the default branch of each repository the user committed to,
 * ten repositories per query. Private repositories are only visible to a personal token with the repo scope.
 */
export async function getGitHubActivity(
  login: string,
  token: string,
  {
    now = new Date(),
    commits = true,
    fetchImpl = fetch,
    maxQueries = 100,
    batchSize = 10,
  }: { now?: Date; commits?: boolean; fetchImpl?: typeof fetch; maxQueries?: number; batchSize?: number } = {},
): Promise<GitHubActivity> {
  const from = new Date(now.getTime() - 365 * DAY_MS).toISOString()
  const to = now.toISOString()

  const first = await graphql<UserQuery>(token, USER_QUERY, { login, from, to }, fetchImpl)
  if (!first.data?.user) {
    const reason = first.errorMessages[0] ?? 'no such user'
    throw new GitHubError(`GitHub returned no data for user "${login}": ${reason}`)
  }
  const { id, contributionsCollection: collection } = first.data.user
  const calendar = collection.contributionCalendar.weeks
    .flatMap((week) => week.contributionDays)
    .map((day) => ({ date: day.date, count: day.contributionCount, level: LEVELS[day.contributionLevel] ?? 0 }))
  const repositories = collection.commitContributionsByRepository.map(({ repository }) => repository)

  const commitTimes: Date[] = []
  let queue = commits ? repositories.map((repository) => ({ owner: repository.owner.login, name: repository.name, cursor: null as string | null })) : []
  let queries = 1
  let unreadable = 0
  const errorTypes = new Set<string>()
  while (queue.length > 0 && queries < maxQueries) {
    const batch = queue.slice(0, batchSize)
    queue = queue.slice(batchSize)
    const variables: Record<string, unknown> = { author: id, since: from, until: to }
    batch.forEach((repository, i) => Object.assign(variables, { [`o${i}`]: repository.owner, [`n${i}`]: repository.name, [`c${i}`]: repository.cursor }))
    const result = await graphql<HistoryQuery>(token, historyQuery(batch.length), variables, fetchImpl)
    queries++
    result.errorTypes.forEach((type) => errorTypes.add(type))
    batch.forEach((repository, i) => {
      const history = result.data?.[`r${i}`]?.defaultBranchRef?.target.history
      if (!history) {
        if (!result.data?.[`r${i}`]) unreadable++
        return
      }
      for (const node of history.nodes) commitTimes.push(new Date(node.authoredDate))
      if (history.pageInfo.hasNextPage && history.pageInfo.endCursor) queue.push({ ...repository, cursor: history.pageInfo.endCursor })
    })
  }

  if (queue.length > 0) {
    console.warn(`Stopped reading commits after ${maxQueries} GitHub queries; the commit cards show the ${commitTimes.length} commits read so far.`)
  }
  if (unreadable > 0) {
    console.warn(`Could not read the commits of ${unreadable} ${unreadable === 1 ? 'repository' : 'repositories'} (${[...errorTypes].join(', ') || 'no access'}); they are left out of the commit cards.`)
  }
  return {
    calendar,
    commitTimes,
    repositories: repositories.length - unreadable,
    privateRepositories: repositories.filter((repository) => repository.isPrivate).length,
    restricted: collection.restrictedContributionsCount,
    truncated: queue.length > 0,
  }
}

/** Commits per hour of the day (0–23) and per weekday (Monday first) in a timezone. */
export interface CommitStats {
  hours: number[]
  weekdays: number[]
  total: number
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Counts commits by local hour and weekday. GitHub reports commit times in UTC, so they are converted here. */
export function bucketCommits(times: Date[], timeZone: string): CommitStats {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23', weekday: 'short' })
  const hours = Array.from({ length: 24 }, () => 0)
  const weekdays = Array.from({ length: 7 }, () => 0)
  for (const time of times) {
    let hour = 0
    let weekday = -1
    for (const part of format.formatToParts(time)) {
      if (part.type === 'hour') hour = Number(part.value) % 24
      if (part.type === 'weekday') weekday = WEEKDAYS.indexOf(part.value)
    }
    hours[hour] = (hours[hour] ?? 0) + 1
    if (weekday >= 0) weekdays[weekday] = (weekdays[weekday] ?? 0) + 1
  }
  return { hours, weekdays, total: times.length }
}
