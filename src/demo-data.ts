import type { CardInput } from './cards/types.ts'
import type { GitHubInput } from './generate.ts'
import type { DaySummary, StatItem, Stats } from './wakatime.ts'

/**
 * Made-up sample data for `pnpm demo`, `pnpm dev` and the tests.
 * It renders the example README and cards without publishing anyone's real stats.
 */

const HOUR = 3600

function items(entries: [name: string, hours: number][]): StatItem[] {
  const total = entries.reduce((sum, [, hours]) => sum + hours, 0)
  return entries.map(([name, hours]) => {
    const seconds = Math.round(hours * HOUR)
    const wholeHours = Math.floor(seconds / HOUR)
    const minutes = Math.floor((seconds % HOUR) / 60)
    return {
      name,
      total_seconds: seconds,
      percent: Math.round((hours / total) * 10_000) / 100,
      text: `${wholeHours} hrs ${minutes} mins`,
      digital: `${wholeHours}:${String(minutes).padStart(2, '0')}`,
      decimal: (seconds / HOUR).toFixed(2),
      hours: wholeHours,
      minutes,
    }
  })
}

const WEEK_SECONDS = 38.6 * HOUR

export function demoStats(overrides: Partial<Stats> = {}): Stats {
  return {
    id: 'demo',
    user_id: 'demo',
    username: 'demo',
    range: 'last_7_days',
    human_readable_range: 'last 7 days',
    start: '2026-12-02T00:00:00Z',
    end: '2026-12-08T23:59:59Z',
    timezone: 'UTC',
    timeout: 15,
    writes_only: false,
    status: 'ok',
    is_up_to_date: true,
    is_up_to_date_pending_future: false,
    is_already_updating: false,
    is_stuck: false,
    is_cached: true,
    is_including_today: false,
    percent_calculated: 100,

    total_seconds: WEEK_SECONDS,
    total_seconds_including_other_language: WEEK_SECONDS,
    human_readable_total: '38 hrs 36 mins',
    human_readable_total_including_other_language: '38 hrs 36 mins',
    daily_average: WEEK_SECONDS / 7,
    daily_average_including_other_language: WEEK_SECONDS / 7,
    human_readable_daily_average: '5 hrs 30 mins',
    human_readable_daily_average_including_other_language: '5 hrs 30 mins',
    best_day: { date: '2026-12-03', total_seconds: 9.2 * HOUR, text: '9 hrs 12 mins' },
    holidays: 0,
    days_including_holidays: 7,
    days_minus_holidays: 7,

    languages: items([
      ['TypeScript', 13.4],
      ['Go', 8.1],
      ['Python', 5.6],
      ['Rust', 3.2],
      ['Kotlin', 2.9],
      ['SQL', 1.9],
      ['Shell Script', 1.3],
      ['YAML', 1.1],
      ['Docker', 0.7],
      ['JSON', 0.4],
    ]),
    projects: [],
    editors: items([
      ['VS Code', 18.2],
      ['Claude Code', 12.7],
      ['GoLand', 6.4],
      ['Neovim', 1.3],
    ]),
    operating_systems: items([
      ['Mac', 27.9],
      ['Linux', 10.7],
    ]),
    machines: [],
    categories: items([
      ['Coding', 21.3],
      ['AI Coding', 15.8],
      ['Writing Docs', 1.5],
    ]),
    dependencies: [],

    ai_additions: 14_820,
    ai_deletions: 3_105,
    human_additions: 6_240,
    human_deletions: 1_870,
    ai_sessions: 41,
    ai_prompt_events_total: 268,
    ai_model_total_cost: 96.4,
    ai_model_breakdown: [
      { name: 'Sonnet', lines: 11_960, cost: 41.2 },
      { name: 'Opus', lines: 5_480, cost: 55.2 },
    ],

    is_coding_activity_visible: true,
    is_language_usage_visible: true,
    is_editor_usage_visible: true,
    is_category_usage_visible: true,
    is_os_usage_visible: true,

    created_at: '2026-12-09T00:30:00Z',
    modified_at: '2026-12-09T00:30:00Z',
    ...overrides,
  }
}

/** Seven days adding up to the demo week, with the best day on Dec 3 as in `demoStats`. */
export function demoSummaries(): DaySummary[] {
  const hours: [date: string, hours: number][] = [
    ['2026-12-02', 5.1],
    ['2026-12-03', 9.2],
    ['2026-12-04', 2.4],
    ['2026-12-05', 1.3],
    ['2026-12-06', 7.6],
    ['2026-12-07', 8.3],
    ['2026-12-08', 4.7],
  ]
  return hours.map(([date, value]) => ({ grand_total: { total_seconds: Math.round(value * HOUR) }, range: { date } }))
}

export function demoInput(overrides: Partial<Stats> = {}): CardInput {
  const allTimeSeconds = 1_847.6 * HOUR
  return {
    allTime: {
      total_seconds: allTimeSeconds,
      text: '1,847 hrs 36 mins',
      digital: '1847:36',
      decimal: '1847.60',
      daily_average: 2.4 * HOUR,
      is_up_to_date: true,
      percent_calculated: 100,
      range: {
        start: '2024-10-14T00:00:00Z',
        start_date: '2024-10-14',
        start_text: 'Mon Oct 14th 2024',
        end: '2026-12-09T23:59:59Z',
        end_date: '2026-12-09',
        end_text: 'Today',
        timezone: 'UTC',
      },
      timeout: 15,
    },
    stats: demoStats(overrides),
    summaries: demoSummaries(),
    // Fixed so regenerated examples only change when the design does.
    now: new Date('2026-12-09T00:30:00Z'),
  }
}

/** A small deterministic random sequence, so the demo cards are the same on every run. */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
}

/** GitHub's levels: 0 for none, then the quartile of the day among days with contributions. */
function withLevels(counts: { date: string; count: number }[]) {
  const sorted = counts.map(({ count }) => count).filter((count) => count > 0).sort((a, b) => a - b)
  const quartile = (share: number) => sorted[Math.floor((sorted.length - 1) * share)] ?? 0
  const limits = [quartile(0.25), quartile(0.5), quartile(0.75)]
  return counts.map(({ date, count }) => ({ date, count, level: count === 0 ? 0 : 1 + limits.filter((limit) => count > limit).length }))
}

/** A year of made-up GitHub activity ending on the demo date: busy weekdays, quiet spells and a few big days. */
export function demoGitHub(): GitHubInput {
  const random = seeded(7)
  const end = Date.UTC(2026, 11, 9)
  const counts = Array.from({ length: 366 }, (_, index) => {
    const date = new Date(end - (365 - index) * 86_400_000)
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6
    const quiet = index % 61 > 50
    const roll = random()
    // The last week is busy, so the demo shows a current streak.
    const active = index > 358 || (!quiet && roll >= (weekend ? 0.55 : 0.2))
    const count = active ? Math.round(1 + random() * (weekend ? 5 : 11) + (roll > 0.97 ? 24 : 0)) : 0
    return { date: date.toISOString().slice(0, 10), count }
  })
  return {
    calendar: withLevels(counts),
    commits: {
      hours: [42, 25, 10, 3, 1, 0, 2, 12, 37, 67, 82, 75, 45, 63, 80, 88, 85, 70, 54, 64, 78, 93, 102, 74],
      weekdays: [212, 236, 228, 219, 174, 102, 81],
      total: 1252,
    },
    timeZone: 'Europe/Berlin',
  }
}
