import { formatDuration, formatHours, formatInteger, formatMonthYear, formatShortDate } from '../format.ts'
import { dotMatrixText } from '../svg/dotmatrix.ts'
import { cardFrame, cells, escapeXml, n, PAD } from '../svg/primitives.ts'
import type { HalfCard } from './types.ts'

const NATURAL_HEIGHT = 256
const HERO_PITCH = 5.6

/** All-time total as a dot-matrix figure, with this week's total, daily average and best day below. */
export const overview: HalfCard = {
  naturalHeight: () => NATURAL_HEIGHT,

  render({ allTime, stats, now }, theme, _options, height = NATURAL_HEIGHT) {
    const hours = Math.floor(Math.max(0, allTime.total_seconds) / 3600)
    const since = formatMonthYear(allTime.range?.start_date ?? '')
    const subline = [since && `since ${since}`, `${formatDuration(allTime.daily_average)} a day`].filter(Boolean).join(' · ')
    const bestDay = stats.best_day && stats.best_day.total_seconds > 0 ? stats.best_day : null

    // A taller row centers the figure in the extra space and keeps the cells on the bottom edge.
    const shift = Math.max(0, (height - NATURAL_HEIGHT) / 2)
    const heroY = 90 + shift
    const hero = dotMatrixText(theme, {
      id: 'hero',
      text: formatInteger(hours),
      x: PAD,
      y: heroY,
      pitch: HERO_PITCH,
      color: theme.accent,
      background: theme.background,
      delay: 150,
    })

    const body = `
  <g class="fade" style="animation-delay:60ms"><text x="${PAD}" y="${n(78 + shift)}" class="lbl">TOTAL CODING TIME</text></g>
  ${hero.svg}
  <g class="fade" style="animation-delay:450ms">
    <text x="${n(PAD + hero.width + 10)}" y="${n(heroY + hero.height - 1)}" class="mt" style="font-size:13px;fill:${theme.text}">${hours === 1 ? 'HR' : 'HRS'}</text>
    <text x="${PAD}" y="${n(heroY + hero.height + 24)}" class="mt">${escapeXml(subline.toUpperCase())}</text>
  </g>
  ${cells(
    theme,
    [
      { label: 'This week', value: formatDuration(stats.total_seconds) },
      { label: 'Daily avg', value: formatDuration(stats.daily_average) },
      { label: 'Best day', value: bestDay ? formatDuration(bestDay.total_seconds) : '—', ...(bestDay ? { note: formatShortDate(bestDay.date) } : {}) },
    ],
    { y: height - 86, delay: 250 },
  )}`

    return cardFrame({
      theme,
      height,
      title: 'Coding activity',
      badge: `updated ${formatShortDate(now)}`,
      description: `${formatHours(allTime.total_seconds)} of coding in total (${subline}). Last 7 days: ${formatDuration(stats.total_seconds)}, ${formatDuration(stats.daily_average)} a day on average${bestDay ? `, best day ${formatShortDate(bestDay.date)} with ${formatDuration(bestDay.total_seconds)}` : ''}.`,
      body,
    })
  },
}
