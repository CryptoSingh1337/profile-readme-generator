import { formatInteger } from '../format.ts'
import type { CommitStats } from '../github.ts'
import { dotMatrixText } from '../svg/dotmatrix.ts'
import { blockColumn, cardFrame, delayStyle, EMPTY_HEIGHT, emptyCard, escapeXml, HALF_WIDTH, n, PAD, segmentedMeter } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'
import type { PreparedCard } from './types.ts'

export const COMMIT_CARD_HEIGHT = 356
const BADGE = 'last 12 months'
const RIGHT = HALF_WIDTH - PAD
const LED_PITCH = 4.4

/** Commit cards are as tall as their content, or a short empty state when there are no commits. */
const commitCardHeight = (stats: CommitStats): number => (stats.total > 0 ? COMMIT_CARD_HEIGHT : EMPTY_HEIGHT)

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0)
const percent = (part: number, total: number): string => `${total > 0 ? Math.round((part / total) * 100) : 0}%`
const commits = (count: number): string => `${formatInteger(count)} ${count === 1 ? 'commit' : 'commits'}`
const hour = (value: number): string => `${String(value).padStart(2, '0')}:00`

const empty = (theme: Theme, title: string, height: number): string =>
  emptyCard({ theme, height, title, badge: BADGE, message: 'No commits in the last 12 months' })

/** The LED headline, a figure on the right and a line under it: the top of both commit cards. */
function headline(theme: Theme, { id, led, label, value, line }: { id: string; led: string; label: string; value: string; line: string }): string {
  const text = dotMatrixText(theme, { id, text: led, x: PAD, y: 70, pitch: LED_PITCH, delay: 120 })
  return `
  ${text.svg}
  <g class="fade"${delayStyle(60)}>
    <text x="${RIGHT}" y="78" text-anchor="end" class="lbl">${escapeXml(label.toUpperCase())}</text>
    <text x="${RIGHT}" y="101" text-anchor="end" class="val">${escapeXml(value)}</text>
  </g>
  <g class="fade"${delayStyle(300)}><text x="${PAD}" y="128" class="mt">${escapeXml(line.toUpperCase())}</text></g>`
}

/** A ruled row: name, optional range, meter, count and share. The top row is bold and lit in the accent. */
function row(
  theme: Theme,
  { y, name, range, meterX, fraction, count, share, top, delay }: { y: number; name: string; range?: string; meterX: number; fraction: number; count: number; share: string; top: boolean; delay: number },
): string {
  const strong = top ? ' style="font-weight:650"' : ''
  return `
  <g class="fade"${delayStyle(delay)}>
    <text x="${PAD}" y="${n(y)}" class="nm"${strong}>${escapeXml(name)}</text>${range ? `<text x="96" y="${n(y)}" class="mt">${escapeXml(range)}</text>` : ''}
    ${segmentedMeter({ x: meterX, y: y - 8, width: 352 - meterX, height: 8, fraction, color: top ? theme.accent : theme.text, opacity: top ? 1 : 0.8, theme, delay: delay + 60 })}
    <text x="404" y="${n(y)}" text-anchor="end" class="mt">${formatInteger(count)}</text>
    <text x="${RIGHT}" y="${n(y)}" text-anchor="end" class="pc">${share}</text>
  </g>`
}

const BUCKETS = [
  { name: 'Morning', range: '06–12', from: 6, to: 12 },
  { name: 'Daytime', range: '12–18', from: 12, to: 18 },
  { name: 'Evening', range: '18–24', from: 18, to: 24 },
  { name: 'Night', range: '00–06', from: 0, to: 6 },
]

const CLOCK_BASE = 208
const CLOCK_COLUMN = (HALF_WIDTH - PAD * 2) / 24
const CLOCK_BLOCKS = 10

/**
 * Commits by hour of the day: night owl or early bird, the peak hour, a 24-hour equalizer and the four
 * quarters of the day. A taller row adds the extra space above and below the equalizer.
 */
export function renderCommitClock(stats: CommitStats, theme: Theme, height = commitCardHeight(stats)): string {
  if (stats.total === 0) return empty(theme, 'Commit clock', height)
  const { hours, total } = stats
  const buckets = BUCKETS.map((bucket) => ({ ...bucket, count: sum(hours.slice(bucket.from, bucket.to)) }))
  const late = buckets[2]!.count + buckets[3]!.count
  const owl = late * 2 >= total
  const max = Math.max(...hours)
  const peak = hours.indexOf(max)
  const topBucket = Math.max(...buckets.map((bucket) => bucket.count))
  const extra = Math.max(0, height - COMMIT_CARD_HEIGHT)
  const base = CLOCK_BASE + extra / 2

  const columns = hours
    .map((count, index) => {
      const lit = count > 0 ? Math.max(1, Math.round((count / max) * CLOCK_BLOCKS)) : 0
      const isPeak = index === peak
      return blockColumn(theme, {
        cx: PAD + CLOCK_COLUMN * index + CLOCK_COLUMN / 2,
        base,
        width: 12,
        blocks: CLOCK_BLOCKS,
        lit,
        color: isPeak ? theme.accent : theme.text,
        opacity: isPeak ? 1 : 0.8,
        delay: 200 + index * 25,
        stepMs: 40,
      }).svg
    })
    .join('\n  ')
  const ticks = [0, 6, 12, 18, 23]
    .map((tick) => `<text x="${n(PAD + CLOCK_COLUMN * tick + CLOCK_COLUMN / 2)}" y="${n(base + 20)}" text-anchor="middle" class="mt">${String(tick).padStart(2, '0')}</text>`)
    .join('')

  const rows = buckets
    .map((bucket, index) =>
      row(theme, {
        y: 256 + extra + index * 26,
        name: bucket.name,
        range: bucket.range,
        meterX: 156,
        fraction: topBucket > 0 ? bucket.count / topBucket : 0,
        count: bucket.count,
        share: percent(bucket.count, total),
        top: bucket.count === topBucket,
        delay: 500 + index * 90,
      }),
    )
    .join('')

  const body = `${headline(theme, {
    id: 'clock-led',
    led: owl ? 'Night owl' : 'Early bird',
    label: owl ? '6 PM – 6 AM' : '6 AM – 6 PM',
    value: percent(owl ? late : total - late, total),
    line: `Peak ${hour(peak)} · ${commits(max)}`,
  })}
  ${columns}
  <g class="fade"${delayStyle(200)}>${ticks}</g>${rows}`

  return cardFrame({
    theme,
    height,
    title: 'Commit clock',
    badge: BADGE,
    description: `${owl ? 'Night owl' : 'Early bird'}: ${percent(owl ? late : total - late, total)} of ${commits(total)} in the last 12 months were made ${owl ? 'between 6 PM and 6 AM' : 'between 6 AM and 6 PM'}, most at ${hour(peak)}. ${buckets.map((bucket) => `${bucket.name} ${percent(bucket.count, total)}`).join(', ')}.`,
    body,
  })
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const DAYS_FIRST_ROW = 164

/** Commits by weekday: the busiest day, the weekend share and a row per day. Rows spread out on a taller row. */
export function renderCommitDays(stats: CommitStats, theme: Theme, height = commitCardHeight(stats)): string {
  if (stats.total === 0) return empty(theme, 'Commit days', height)
  const { weekdays, total } = stats
  const max = Math.max(...weekdays)
  const busiest = weekdays.indexOf(max)
  const weekend = weekdays[5]! + weekdays[6]!
  const step = (height - 22 - DAYS_FIRST_ROW) / 6

  const rows = weekdays
    .map((count, index) =>
      row(theme, {
        y: DAYS_FIRST_ROW + index * step,
        name: WEEKDAYS[index]!,
        meterX: 130,
        fraction: max > 0 ? count / max : 0,
        count,
        share: percent(count, total),
        top: index === busiest,
        delay: 350 + index * 70,
      }),
    )
    .join('')

  const body = `${headline(theme, {
    id: 'days-led',
    led: WEEKDAYS[busiest]!,
    label: 'Busiest day',
    value: percent(max, total),
    line: `${formatInteger(max)} of ${commits(total)} · weekends ${percent(weekend, total)}`,
  })}${rows}`

  return cardFrame({
    theme,
    height,
    title: 'Commit days',
    badge: BADGE,
    description: `Most commits are made on ${WEEKDAYS[busiest]}: ${formatInteger(max)} of ${commits(total)} in the last 12 months (${percent(max, total)}); weekends ${percent(weekend, total)}. ${WEEKDAYS.map((day, index) => `${day} ${percent(weekdays[index]!, total)}`).join(', ')}.`,
    body,
  })
}

/** The commit clock or commit days card, ready to draw at its row's height. */
export function prepareCommitCard(kind: 'commit-clock' | 'commit-days', stats: CommitStats): PreparedCard {
  const render = kind === 'commit-clock' ? renderCommitClock : renderCommitDays
  return { naturalHeight: commitCardHeight(stats), render: (theme, height) => render(stats, theme, height) }
}
