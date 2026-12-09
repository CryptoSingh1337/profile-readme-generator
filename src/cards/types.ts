import type { CommitStats, ContributionDay } from '../github.ts'
import type { WakaTimeOptions } from '../profile.ts'
import type { Theme } from '../svg/theme.ts'
import type { AllTimeSinceToday, DaySummary, Stats, StatItem } from '../wakatime.ts'

export interface CardInput {
  allTime: AllTimeSinceToday
  stats: Stats
  /** Coding time per day; only fetched when the daily card is used. */
  summaries?: DaySummary[]
  /** When the cards are generated; shown as "updated …". */
  now: Date
}

/** What the GitHub cards draw. Commit times are already counted in the profile's timezone. */
export interface GitHubInput {
  calendar: ContributionDay[]
  commits: CommitStats
  timeZone: string
}

export type CardOptions = WakaTimeOptions

/**
 * A half-width card with its data worked out, ready to draw in either theme. Cards that share a row are
 * drawn at the taller one's natural height.
 */
export interface PreparedCard {
  naturalHeight: number
  /** `height` defaults to the natural height. */
  render(theme: Theme, height?: number): string
}

/** A half-width WakaTime card. */
export interface HalfCard {
  prepare(input: CardInput, options: CardOptions): PreparedCard
}

export interface Share {
  name: string
  seconds: number
  /** 0–1 of the total across all shares. */
  fraction: number
  /** True for the bucket that groups everything past the top N. */
  isOther: boolean
}

/**
 * Sorts items by time, keeps the top `limit` and groups the rest into one "Other" bucket.
 * Fractions are recalculated over the items passed in, so they always add up to 1.
 */
export function topShares(items: StatItem[], limit: number, otherLabel: string): Share[] {
  const positive = items.filter((item) => item.total_seconds > 0)
  const total = positive.reduce((sum, item) => sum + item.total_seconds, 0)
  if (total === 0) return []

  const sorted = [...positive].sort((a, b) => b.total_seconds - a.total_seconds)
  const shares: Share[] = sorted.slice(0, limit).map((item) => ({
    name: item.name,
    seconds: item.total_seconds,
    fraction: item.total_seconds / total,
    isOther: false,
  }))

  const restSeconds = sorted.slice(limit).reduce((sum, item) => sum + item.total_seconds, 0)
  if (restSeconds > 0) {
    shares.push({ name: otherLabel, seconds: restSeconds, fraction: restSeconds / total, isOther: true })
  }
  return shares
}
