import { formatDuration, formatHours, formatMonthYear, formatShortDate } from '../format.ts'
import { cardFrame, escapeXml, PAD, tileRow } from '../svg/primitives.ts'
import type { CardRenderer } from './types.ts'

const HEIGHT = 244

/** All-time total as the hero number, with this week's total, daily average and best day as tiles. */
export const renderOverview: CardRenderer = ({ allTime, stats, now }, theme) => {
  const since = formatMonthYear(allTime.range?.start_date ?? '')
  const allTimeAverage = formatDuration(allTime.daily_average)
  const subline = [since && `since ${since}`, `${allTimeAverage} daily average`].filter(Boolean).join(' · ')
  const bestDay = stats.best_day && stats.best_day.total_seconds > 0 ? stats.best_day : null

  const body = `
  <g class="fade" style="animation-delay:80ms">
    <text x="${PAD}" y="78" class="label">TOTAL CODING TIME</text>
    <text x="${PAD - 2}" y="120" class="hero" fill="url(#accent)">${escapeXml(formatHours(allTime.total_seconds))}</text>
    <text x="${PAD}" y="142" class="meta">${escapeXml(subline)}</text>
  </g>
  ${tileRow(
    [
      { label: 'This week', value: formatDuration(stats.total_seconds) },
      { label: 'Daily avg', value: formatDuration(stats.daily_average) },
      {
        label: 'Best day',
        value: bestDay ? formatDuration(bestDay.total_seconds) : '—',
        ...(bestDay ? { note: formatShortDate(bestDay.date) } : {}),
      },
    ],
    { y: 160, height: 56, theme, delay: 200 },
  )}`

  return cardFrame({
    theme,
    height: HEIGHT,
    title: 'Coding Activity',
    badge: `updated ${formatShortDate(now)}`,
    description: `${formatHours(allTime.total_seconds)} of coding in total (${subline}). Last 7 days: ${formatDuration(stats.total_seconds)}, ${formatDuration(stats.daily_average)} a day on average${bestDay ? `, best day ${formatShortDate(bestDay.date)} with ${formatDuration(bestDay.total_seconds)}` : ''}.`,
    body,
  })
}
