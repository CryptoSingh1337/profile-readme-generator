const integerFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const compactFormat = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const shortDateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthYearFormat = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const longDateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const weekdayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })

/** 1234.6 → "1,235" */
export const formatInteger = (value: number): string => integerFormat.format(Math.round(value))

/** 25_227_825 → "25.2M" */
export const formatCompact = (value: number): string => compactFormat.format(value)

/** 511.47 → "$511" */
export const formatUsd = (value: number): string => usdFormat.format(value)

/** Seconds → "50h 23m", "45m", "7h". */
export function formatDuration(totalSeconds: number): string {
  const totalMinutes = Math.floor(Math.max(0, totalSeconds) / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${formatInteger(hours)}h`
  return `${formatInteger(hours)}h ${minutes}m`
}

/** Seconds → whole hours, e.g. "6,092 hrs". */
export function formatHours(totalSeconds: number): string {
  const hours = Math.floor(Math.max(0, totalSeconds) / 3600)
  return `${formatInteger(hours)} ${hours === 1 ? 'hr' : 'hrs'}`
}

/** 41.17 → "41.2%", 100 → "100%", 0 → "0%". */
export function formatPercent(percent: number): string {
  const rounded = Math.round(percent * 10) / 10
  return `${rounded}%`
}

/** Parses the date part of "YYYY-MM-DD…" as a UTC date. */
function parseDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return undefined
  const [, year, month, day] = match
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
}

/** "2026-12-08" → "Dec 8" */
export function formatShortDate(value: string | Date): string {
  const date = typeof value === 'string' ? parseDate(value) : value
  return date ? shortDateFormat.format(date) : ''
}

/** "2021-03-24" → "Mar 2021" */
export function formatMonthYear(value: string): string {
  const date = parseDate(value)
  return date ? monthYearFormat.format(date) : ''
}

/** "2026-12-09" → "Dec 9, 2026" */
export function formatLongDate(value: string | Date): string {
  const date = typeof value === 'string' ? parseDate(value) : value
  return date ? longDateFormat.format(date) : ''
}

/** "2026-12-09" → "Wed 9" */
export function formatWeekdayDay(value: string): string {
  const date = parseDate(value)
  return date ? `${weekdayFormat.format(date)} ${date.getUTCDate()}` : value
}
