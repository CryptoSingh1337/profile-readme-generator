import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { StatItem } from '../wakatime.ts'
import { prepareLanguages } from './languages.ts'

const language = (name: string, hours: number): StatItem => ({
  name,
  total_seconds: hours * 3600,
  percent: 0,
  text: '',
  digital: '',
  decimal: '',
  hours,
  minutes: 0,
})

const languages = [
  language('Markdown', 20),
  language('Java', 12),
  language('Python', 6),
  language('TypeScript', 2),
  language('JSON', 2),
  language('Bash', 1),
  language('Go', 1),
]

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

describe('prepareLanguages', () => {
  it('drops excluded languages, ignoring case and spaces', () => {
    const names = prepareLanguages(languages, [' markdown', 'JSON '], 10).map((share) => share.name)
    assert.deepEqual(names, ['Java', 'Python', 'TypeScript', 'Bash', 'Go'])
  })

  it('recalculates percentages over the languages that remain', () => {
    const shares = prepareLanguages(languages, ['Markdown', 'JSON'], 10)
    assert.equal(shares[0]?.name, 'Java')
    assert.ok(Math.abs((shares[0]?.fraction ?? 0) - 12 / 22) < 1e-9)
    assert.ok(Math.abs(sum(shares.map((share) => share.fraction)) - 1) < 1e-9)
  })

  it('groups everything past the top N into "Other languages"', () => {
    const shares = prepareLanguages(languages, [], 3)
    assert.deepEqual(
      shares.map((share) => share.name),
      ['Markdown', 'Java', 'Python', 'Other languages'],
    )
    assert.equal(shares[3]?.isOther, true)
    assert.equal(shares[3]?.seconds, 6 * 3600)
  })

  it('sorts by time even when the API order differs', () => {
    const shares = prepareLanguages([language('Go', 1), language('Rust', 5)], [], 5)
    assert.deepEqual(
      shares.map((share) => share.name),
      ['Rust', 'Go'],
    )
  })

  it('returns nothing when there is no time left', () => {
    assert.deepEqual(prepareLanguages([], [], 6), [])
    assert.deepEqual(prepareLanguages([language('Markdown', 3)], ['Markdown'], 6), [])
    assert.deepEqual(prepareLanguages([language('Go', 0)], [], 6), [])
  })
})
