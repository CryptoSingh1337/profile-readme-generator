import { formatInteger, formatLongDate, formatShortDate } from '../format.ts'
import type { ContributionDay } from '../github.ts'
import { cardFrame, cells, emptyMessage, escapeXml, FULL_WIDTH, n, PAD, revealX } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'

export const CONTRIBUTIONS_HEIGHT = 324
const EMPTY_HEIGHT = 140
const GRID_X = 64
const GRID_Y = 88
const MAX_PITCH = 16.4
const MONTH_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })

const dateOf = (day: ContributionDay): Date => new Date(`${day.date.slice(0, 10)}T00:00:00Z`)
const days = (count: number): string => `${formatInteger(count)} ${count === 1 ? 'day' : 'days'}`

export interface ContributionSummary {
  total: number
  best: ContributionDay | undefined
  longestStreak: number
  /** Days in a row up to today, or up to yesterday while today has none yet. */
  currentStreak: number
}

export function summarizeContributions(calendar: ContributionDay[]): ContributionSummary {
  let total = 0
  let best: ContributionDay | undefined
  let run = 0
  let longestStreak = 0
  for (const day of calendar) {
    total += day.count
    if (day.count > 0 && (!best || day.count > best.count)) best = day
    run = day.count > 0 ? run + 1 : 0
    longestStreak = Math.max(longestStreak, run)
  }
  let currentStreak = 0
  let index = calendar.length - 1
  if (calendar[index]?.count === 0) index--
  for (; index >= 0 && calendar[index]!.count > 0; index--) currentStreak++
  return { total, best, longestStreak, currentStreak }
}

/**
 * The contribution calendar as LED dots: a column per week, Sunday on top as on GitHub, shaded by
 * GitHub's own levels. Below it: the period, a key, and totals and streaks.
 */
export function renderContributions(calendar: ContributionDay[], theme: Theme): string {
  const frame = { theme, width: FULL_WIDTH, title: 'Contributions', badge: 'last 12 months' }
  if (calendar.length === 0) {
    return cardFrame({
      ...frame,
      height: EMPTY_HEIGHT,
      description: 'No contribution calendar is available.',
      body: emptyMessage(FULL_WIDTH, 100, 'No contributions yet'),
    })
  }

  // Place each day: rows are weekdays (Sunday first), a new column starts every Sunday.
  const placed: { day: ContributionDay; date: Date; column: number; row: number }[] = []
  let column = 0
  for (const day of calendar) {
    const date = dateOf(day)
    const row = date.getUTCDay()
    if (placed.length > 0 && row <= placed.at(-1)!.row) column++
    placed.push({ day, date, column, row })
  }
  const columns = column + 1
  const pitch = Math.min(MAX_PITCH, (FULL_WIDTH - PAD - GRID_X) / columns)
  const radius = pitch * 0.323
  const opacity = [n(theme.ghost * 1.6), '0.3', '0.52', '0.76', '1']
  const dot = (cx: number, cy: number, level: number) =>
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(radius)}" fill="${level > 0 ? theme.accent : theme.text}" fill-opacity="${opacity[Math.min(4, Math.max(0, level))]}"/>`

  const dots = placed.map(({ day, column, row }) => dot(GRID_X + column * pitch + pitch / 2, GRID_Y + row * pitch + pitch / 2, day.level)).join('')

  // A month label over the first column that starts in it; a stub month at the start gives way to the next.
  const labels: { column: number; text: string }[] = []
  let lastMonth = -1
  for (const { date, column } of placed) {
    if (date.getUTCMonth() === lastMonth) continue
    lastMonth = date.getUTCMonth()
    if (labels.at(-1)?.column === column) continue
    if (labels.length > 0 && column - labels.at(-1)!.column < 3) labels.pop()
    labels.push({ column, text: MONTH_FORMAT.format(date).toUpperCase() })
  }
  const months = labels.map(({ column, text }) => `<text x="${n(GRID_X + column * pitch + 2)}" y="78" class="mt">${text}</text>`).join('')
  const weekdays = ['MON', 'WED', 'FRI']
    .map((label, index) => `<text x="${PAD}" y="${n(GRID_Y + (2 * index + 1) * pitch + pitch / 2 + 4)}" class="mt" style="font-size:10.5px">${label}</text>`)
    .join('')

  const first = placed[0]!.date
  const last = placed.at(-1)!.date
  const key = `<text x="826" y="226" text-anchor="end" class="mt">LESS</text>${[0, 1, 2, 3, 4].map((level) => dot(842 + level * 14, 222, level)).join('')}<text x="910" y="226" class="mt">MORE</text>`
  const summary = summarizeContributions(calendar)
  const gridWidth = columns * pitch

  const body = `
  <g class="fade" style="animation-delay:60ms">${months}${weekdays}</g>
  ${dots}
  ${revealX({ x: GRID_X, y: GRID_Y - 1, width: gridWidth + 1, height: 7 * pitch + 2, steps: columns, duration: columns * 18, delay: 150, fill: theme.background })}
  <g class="fade" style="animation-delay:400ms"><text x="${PAD}" y="226" class="mt">${escapeXml(`${formatLongDate(first)} – ${formatLongDate(last)}`.toUpperCase())}</text>${key}</g>
  ${cells(
    theme,
    [
      { label: 'Total', value: formatInteger(summary.total) },
      { label: 'Best day', value: summary.best ? formatInteger(summary.best.count) : '—', ...(summary.best ? { note: formatShortDate(summary.best.date) } : {}) },
      { label: 'Longest streak', value: days(summary.longestStreak) },
      { label: 'Current streak', value: days(summary.currentStreak) },
    ],
    { y: 240, width: FULL_WIDTH - PAD * 2, delay: 500 },
  )}`

  return cardFrame({
    ...frame,
    height: CONTRIBUTIONS_HEIGHT,
    description: `${formatInteger(summary.total)} contributions on GitHub from ${formatLongDate(first)} to ${formatLongDate(last)}${summary.best ? `, most on ${formatShortDate(summary.best.date)} with ${formatInteger(summary.best.count)}` : ''}. Longest streak ${days(summary.longestStreak)}, current streak ${days(summary.currentStreak)}.`,
    body,
  })
}
