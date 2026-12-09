import { formatDuration, formatWeekdayDay } from '../format.ts'
import { blockColumn, cardFrame, emptyMessage, escapeXml, FULL_WIDTH, measureText, n, PAD } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'
import type { DaySummary } from '../wakatime.ts'

const BLOCKS = 18
const BLOCK = 6
const BLOCK_GAP = 2
const BASE_Y = 254
const BAR_WIDTH = 44

/** The week's total and daily average, from `/stats` so they match the overview card and terminal tokens. */
export interface WeekTotals {
  total: number
  dailyAverage: number
}

/**
 * Coding time per day as an equalizer: a column of blocks per day, the best day in the accent. Without
 * `totals`, the total and average are worked out from the days.
 */
export function renderDaily(days: DaySummary[], theme: Theme, totals?: WeekTotals): string {
  const frame = { theme, width: FULL_WIDTH, title: 'Coding by day', badge: `last ${days.length || 7} days` }
  if (days.length === 0) {
    return cardFrame({
      ...frame,
      height: 140,
      description: 'No coding time per day is available.',
      body: emptyMessage(FULL_WIDTH, 100, 'No daily coding time yet'),
    })
  }

  const values = days.map((day) => ({ label: formatWeekdayDay(day.range.date), seconds: Math.max(0, day.grand_total.total_seconds) }))
  const max = Math.max(...values.map((value) => value.seconds))
  const total = totals?.total ?? values.reduce((sum, value) => sum + value.seconds, 0)
  const dailyAverage = totals?.dailyAverage ?? total / values.length
  const best = max > 0 ? values.findIndex((value) => value.seconds === max) : -1
  const columnWidth = (FULL_WIDTH - PAD * 2) / values.length
  // The value sits on the column's unlit blocks, so it gets a backing in the card color.
  const valueLabel = (cx: number, y: number, text: string, style: string) => {
    const width = measureText(theme, text, { size: 11.5, mono: true }) + 10
    return `<rect x="${n(cx - width / 2)}" y="${n(y - 12)}" width="${n(width)}" height="16" fill="${theme.background}"/><text x="${n(cx)}" y="${n(y)}" text-anchor="middle" class="mt"${style}>${escapeXml(text)}</text>`
  }
  const strong = (text: string) => `<tspan style="fill:${theme.text};font-weight:600">${escapeXml(text)}</tspan>`

  const columns = values
    .map(({ label, seconds }, index) => {
      const cx = PAD + columnWidth * index + columnWidth / 2
      const lit = max > 0 && seconds > 0 ? Math.max(1, Math.round((seconds / max) * BLOCKS)) : 0
      const isBest = index === best
      const delay = 150 + index * 80
      const highlight = isBest ? ` style="fill:${theme.accent};font-weight:600"` : ''
      const column = blockColumn(theme, {
        cx,
        base: BASE_Y,
        width: BAR_WIDTH,
        blocks: BLOCKS,
        lit,
        block: BLOCK,
        gap: BLOCK_GAP,
        color: isBest ? theme.accent : theme.text,
        opacity: isBest ? 1 : 0.82,
        delay,
      })
      return `
  ${column.svg}
  <g class="fade" style="animation-delay:${delay + lit * 45}ms">${valueLabel(cx, column.top - 10, formatDuration(seconds), isBest ? highlight : ` style="fill:${theme.text}"`)}</g>
  <text x="${n(cx)}" y="${BASE_Y + 22}" text-anchor="middle" class="mt"${highlight}>${escapeXml(label.toUpperCase())}</text>`
    })
    .join('')

  const body = `
  <g class="fade" style="animation-delay:60ms">
    <text x="${PAD}" y="76" class="mt">DAILY AVG ${strong(formatDuration(dailyAverage).toUpperCase())}</text>
    <text x="${FULL_WIDTH - PAD}" y="76" text-anchor="end" class="mt">TOTAL ${strong(formatDuration(total).toUpperCase())}</text>
  </g>${columns}`

  const bestText = best >= 0 ? `, most on ${values[best]!.label} with ${formatDuration(max)}` : ''
  return cardFrame({
    ...frame,
    height: BASE_Y + 44,
    description: `Coding time per day: ${values.map((value) => `${value.label} ${formatDuration(value.seconds)}`).join(', ')}. Total ${formatDuration(total)}${bestText}.`,
    body,
  })
}
