import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatCompact,
  formatDuration,
  formatHours,
  formatLongDate,
  formatMonthYear,
  formatPercent,
  formatShortDate,
  formatUsd,
  formatWeekdayDay,
} from './format.ts'

describe('formatDuration', () => {
  it('shows hours and minutes', () => assert.equal(formatDuration(50 * 3600 + 23 * 60 + 40), '50h 23m'))
  it('drops zero hours', () => assert.equal(formatDuration(45 * 60), '45m'))
  it('drops zero minutes', () => assert.equal(formatDuration(7 * 3600), '7h'))
  it('handles zero and negatives', () => {
    assert.equal(formatDuration(0), '0m')
    assert.equal(formatDuration(-10), '0m')
  })
  it('adds thousands separators', () => assert.equal(formatDuration(1234 * 3600 + 60), '1,234h 1m'))
})

describe('formatHours', () => {
  it('floors to whole hours', () => assert.equal(formatHours(6092 * 3600 + 59 * 60), '6,092 hrs'))
  it('uses the singular for one hour', () => assert.equal(formatHours(3600), '1 hr'))
})

describe('formatPercent', () => {
  it('keeps one decimal', () => assert.equal(formatPercent(41.17), '41.2%'))
  it('drops a trailing .0', () => {
    assert.equal(formatPercent(100), '100%')
    assert.equal(formatPercent(0), '0%')
  })
})

describe('number formats', () => {
  it('compacts large numbers', () => assert.equal(formatCompact(25_227_825), '25.2M'))
  it('formats dollars without cents', () => assert.equal(formatUsd(511.47), '$511'))
})

describe('dates', () => {
  it('formats short dates without a timezone shift', () => assert.equal(formatShortDate('2026-12-08'), 'Dec 8'))
  it('formats month and year', () => assert.equal(formatMonthYear('2021-03-24'), 'Mar 2021'))
  it('returns an empty string for unparseable input', () => assert.equal(formatMonthYear('soon'), ''))
  it('formats long dates', () => assert.equal(formatLongDate('2026-12-09'), 'Dec 9, 2026'))
  it('formats a weekday and day of the month', () => assert.equal(formatWeekdayDay('2026-12-09'), 'Wed 9'))
})
