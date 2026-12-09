import { setTimeout as sleep } from 'node:timers/promises'
import { fetchWithRetry } from './http.ts'

const BASE_URL = 'https://wakatime.com/api/v1/users/current'

export interface Range {
  start: string
  start_date: string
  start_text: string
  end: string
  end_date: string
  end_text: string
  timezone: string
}

export interface AllTimeSinceToday {
  total_seconds: number
  text: string
  digital: string
  decimal: string
  daily_average: number
  is_up_to_date: boolean
  percent_calculated: number
  range: Range
  timeout: number
}

export interface AiModelBreakdown {
  name: string
  lines: number
  cost: number
}

/** AI-assisted coding metrics. Optional because WakaTime omits them when there was no AI activity. */
export interface AiMetrics {
  ai_additions?: number
  ai_deletions?: number
  human_additions?: number
  human_deletions?: number
  /** Lines changed, keyed by model name (e.g. "Opus"). */
  ai_model_line_changes?: Record<string, number>
  /** Cost, keyed by model name. */
  ai_model_costs?: Record<string, number>
  ai_model_breakdown?: AiModelBreakdown[]
  ai_model_total_cost?: number
  ai_input_tokens?: number
  ai_cached_input_tokens?: number
  ai_output_tokens?: number
  ai_sessions?: number
  ai_prompt_events_total?: number
  ai_prompt_length_sum?: number
  ai_prompt_length_avg?: number
  ai_prompt_events_avg_per_session?: number
  ai_prompt_events_median_per_session?: number
  ai_prompt_length_avg_per_session?: number
  ai_prompt_length_median_per_session?: number
}

export interface StatItem {
  name: string
  total_seconds: number
  percent: number
  text: string
  digital: string
  decimal: string
  hours: number
  minutes: number
  /** Present on languages, editors and operating systems. Returned as a string or a number. */
  ai_coding_seconds?: number | string
  manual_coding_seconds?: number | string
}

export interface MachineStat extends StatItem {
  machine_name_id: string
}

export type ProjectStat = StatItem & AiMetrics
export type EditorStat = StatItem & AiMetrics

export interface BestDay {
  date: string
  total_seconds: number
  text: string
}

export interface Stats extends AiMetrics {
  id: string
  user_id: string
  username: string
  range: string
  human_readable_range: string
  start: string
  end: string
  timezone: string
  timeout: number
  writes_only: boolean
  status: string
  is_up_to_date: boolean
  is_up_to_date_pending_future: boolean
  is_already_updating: boolean
  is_stuck: boolean
  is_cached: boolean
  is_including_today: boolean
  percent_calculated: number

  total_seconds: number
  total_seconds_including_other_language: number
  human_readable_total: string
  human_readable_total_including_other_language: string
  daily_average: number
  daily_average_including_other_language: number
  human_readable_daily_average: string
  human_readable_daily_average_including_other_language: string
  best_day: BestDay | null
  holidays: number
  days_including_holidays: number
  days_minus_holidays: number

  languages: StatItem[]
  projects: ProjectStat[]
  editors: EditorStat[]
  operating_systems: StatItem[]
  machines: MachineStat[]
  categories: StatItem[]
  dependencies: StatItem[]

  ai_line_changes_total?: number

  is_coding_activity_visible: boolean
  is_language_usage_visible: boolean
  is_editor_usage_visible: boolean
  is_category_usage_visible: boolean
  is_os_usage_visible: boolean

  created_at: string
  modified_at: string
}

export class WakaTimeError extends Error {
  override name = 'WakaTimeError'
}

/**
 * WakaTime accepts two kinds of credentials:
 * - OAuth access tokens (`waka_tok_…`) as a Bearer token
 * - secret API keys (`waka_…` or a legacy UUID) as HTTP Basic auth with the base64-encoded key
 */
export function authHeader(apiKey: string): string {
  return apiKey.startsWith('waka_tok_') ? `Bearer ${apiKey}` : `Basic ${btoa(apiKey)}`
}

async function wakaFetch<T>(
  path: string,
  apiKey: string,
  scope = 'read_stats',
): Promise<{ status: number; data: T | undefined }> {
  const response = await fetchWithRetry(`${BASE_URL}${path}`, {
    headers: { Authorization: authHeader(apiKey) },
  })

  if (response.status === 401 || response.status === 403) {
    throw new WakaTimeError(
      `WakaTime rejected the API key (${response.status}) for ${path}. Check that the key is current and, for OAuth tokens, that it has the ${scope} scope.`,
    )
  }
  if (!response.ok) {
    const body = await response.text()
    throw new WakaTimeError(`WakaTime ${path} failed with ${response.status}: ${body.slice(0, 300)}`)
  }

  const json = (await response.json()) as { data?: T }
  return { status: response.status, data: json.data }
}

/** Total coding time since the account was created. */
export async function getAllTimeSinceToday(apiKey: string): Promise<AllTimeSinceToday> {
  const { data } = await wakaFetch<AllTimeSinceToday>('/all_time_since_today', apiKey)
  if (!data) {
    throw new WakaTimeError('WakaTime returned no data for /all_time_since_today')
  }
  if (!data.is_up_to_date) {
    console.warn(`all_time_since_today is still being calculated (${data.percent_calculated}%)`)
  }
  return data
}

export interface RetryOptions {
  retries?: number
  retryDelayMs?: number
}

/**
 * Coding stats for the last 7 days, with per-language/editor/OS breakdowns.
 *
 * Right after midnight WakaTime is often still recalculating stats (HTTP 202 or `is_up_to_date: false`),
 * so this waits and retries before falling back to whatever it has.
 */
export async function getLast7DaysStats(
  apiKey: string,
  { retries = 5, retryDelayMs = 10_000 }: RetryOptions = {},
): Promise<Stats> {
  for (let attempt = 0; ; attempt++) {
    const { status, data } = await wakaFetch<Stats>('/stats/last_7_days', apiKey)
    const ready = status !== 202 && data !== undefined && data.is_up_to_date !== false

    if (ready) return data
    if (attempt >= retries) {
      if (!data) throw new WakaTimeError('WakaTime is still calculating last_7_days stats and returned no data yet')
      console.warn(`last_7_days stats are still being calculated (${data.percent_calculated}%); using them as they are`)
      return data
    }

    console.log(
      `last_7_days stats are still being calculated (${data?.percent_calculated ?? 0}%), retrying in ${retryDelayMs / 1000}s…`,
    )
    await sleep(retryDelayMs)
  }
}

/** One day of `/summaries`. Only the fields the cards use are typed. */
export interface DaySummary {
  grand_total: { total_seconds: number; text?: string }
  range: { date: string; start?: string; end?: string; text?: string; timezone?: string }
}

/**
 * Coding time per day, oldest first, for the same 7 days as `/stats/last_7_days`: the week up to yesterday.
 * Needs the read_summaries scope.
 */
export async function getLast7DaysSummaries(
  apiKey: string,
  { retries = 5, retryDelayMs = 10_000 }: RetryOptions = {},
): Promise<DaySummary[]> {
  const path = `/summaries?range=${encodeURIComponent('Last 7 Days from Yesterday')}`
  for (let attempt = 0; ; attempt++) {
    const { status, data } = await wakaFetch<DaySummary[]>(path, apiKey, 'read_summaries')
    if (status !== 202 && Array.isArray(data)) {
      return [...data].sort((a, b) => a.range.date.localeCompare(b.range.date))
    }
    if (attempt >= retries) throw new WakaTimeError('WakaTime is still calculating summaries and returned no data yet')
    console.log(`Summaries are still being calculated, retrying in ${retryDelayMs / 1000}s…`)
    await sleep(retryDelayMs)
  }
}
