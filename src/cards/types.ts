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

export type CardOptions = WakaTimeOptions

/** A half-width WakaTime card. Cards that share a row are drawn at the taller one's natural height. */
export interface HalfCard {
  naturalHeight(input: CardInput, options: CardOptions): number
  render(input: CardInput, theme: Theme, options: CardOptions, height?: number): string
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
