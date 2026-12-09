import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatInteger } from '../format.ts'
import { hasGlyph, ROWS, textColumns } from './dotmatrix.ts'
import { segmentedMeter, segmentsFor, wrapText } from './primitives.ts'
import { makeTheme } from './theme.ts'

describe('dot-matrix font', () => {
  it('covers every character the cards print', () => {
    // Hero figures are formatted integers; initials are letters and digits.
    const printed = `${formatInteger(1_234_567_890)}ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789`
    for (const char of printed) assert.ok(hasGlyph(char), `glyph for "${char}"`)
  })

  it('puts a blank column between glyphs', () => {
    const columns = textColumns('11')
    assert.equal(columns.length, 11)
    assert.ok(columns[5]!.every((dot) => !dot))
    assert.ok(columns.every((column) => column.length === ROWS))
  })
})

describe('wrapText', () => {
  it('wraps on word boundaries and ends cut text with an ellipsis', () => {
    const lines = wrapText(makeTheme('dark', 'mono'), 'one two three four five six seven eight nine ten', 80, { size: 14 }, 2)
    assert.equal(lines.length, 2)
    assert.ok(lines[1]!.endsWith('…'))
  })
})

describe('segmentedMeter', () => {
  const theme = makeTheme('dark', 'mono')
  it('lights at least one segment for any positive value', () => {
    const svg = segmentedMeter({ x: 0, y: 0, width: 100, height: 8, fraction: 0.001, color: '#fff', theme })
    assert.match(svg, /steps\(1,end\)/)
  })
  it('draws only the track at zero', () => {
    const svg = segmentedMeter({ x: 0, y: 0, width: 100, height: 8, fraction: 0, color: '#fff', theme })
    assert.equal(svg.match(/<line/g)?.length, 1)
  })
  it('fits whole segments in the width', () => {
    assert.deepEqual(segmentsFor(100), { count: 17, width: 100 })
    assert.deepEqual(segmentsFor(103), { count: 17, width: 100 })
  })
})
