/**
 * Vendors the embedded fonts into fonts/ (dev only; the action never runs this):
 * - Fontsource's Latin subsets of Inter and JetBrains Mono as variable WOFF2, the files the cards embed
 * - their licenses
 * - fonts/<family>/metrics.json: advance widths from the static instances, so the generator can measure
 *   text exactly
 *
 * Run with `pnpm fonts` after changing FONTSOURCE_VERSION. No dependencies: WOFF and WOFF2 are unpacked
 * with node:zlib.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { brotliDecompressSync, inflateSync } from 'node:zlib'

const FONTSOURCE_VERSION = '5.3.1'
const CDN = 'https://cdn.jsdelivr.net/npm'
const OUT = new URL('../fonts/', import.meta.url)

interface Family {
  dir: string
  /** Fontsource package id, e.g. "inter". */
  id: string
  /** Static weights to measure. */
  weights: number[]
  monospace: boolean
}

const FAMILIES: Family[] = [
  { dir: 'inter', id: 'inter', weights: [400, 500, 600, 700, 800], monospace: false },
  { dir: 'jetbrains-mono', id: 'jetbrains-mono', weights: [400, 600], monospace: true },
]

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

/** The sfnt tables of a WOFF 1 file. */
function woffTables(file: Buffer): Map<string, Buffer> {
  if (file.toString('latin1', 0, 4) !== 'wOFF') throw new Error('not a WOFF file')
  const tables = new Map<string, Buffer>()
  for (let index = 0; index < file.readUInt16BE(12); index++) {
    const entry = 44 + index * 20
    const offset = file.readUInt32BE(entry + 4)
    const compressed = file.readUInt32BE(entry + 8)
    const original = file.readUInt32BE(entry + 12)
    const data = file.subarray(offset, offset + compressed)
    tables.set(file.toString('latin1', entry, entry + 4), compressed < original ? inflateSync(data) : data)
  }
  return tables
}

/** The WOFF2 "known tags" table, indexed by the low 6 bits of a directory entry's flags. */
const WOFF2_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT',
  'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH',
  'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar',
  'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill',
]

/** The variation axes of a WOFF 2 file, e.g. ["wght 100–900"], from its fvar table. */
function woff2Axes(file: Buffer): string[] {
  if (file.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file')
  const numTables = file.readUInt16BE(12)
  let position = 48
  const readBase128 = () => {
    let value = 0
    for (let i = 0; i < 5; i++) {
      const byte = file[position++]!
      value = value * 128 + (byte & 0x7f)
      if ((byte & 0x80) === 0) return value
    }
    throw new Error('bad UIntBase128')
  }
  const entries: { tag: string; length: number }[] = []
  for (let index = 0; index < numTables; index++) {
    const flags = file[position++]!
    let tag = WOFF2_TAGS[flags & 0x3f]
    if ((flags & 0x3f) === 0x3f) {
      tag = file.toString('latin1', position, position + 4)
      position += 4
    }
    const version = (flags >> 6) & 3
    const origLength = readBase128()
    const transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0
    entries.push({ tag: tag!, length: transformed ? readBase128() : origLength })
  }
  const data = brotliDecompressSync(file.subarray(position, position + file.readUInt32BE(20)))
  let offset = 0
  for (const { tag, length } of entries) {
    if (tag === 'fvar') {
      const fvar = data.subarray(offset, offset + length)
      const axesOffset = fvar.readUInt16BE(4)
      const axisSize = fvar.readUInt16BE(10)
      return Array.from({ length: fvar.readUInt16BE(8) }, (_, i) => {
        const axis = axesOffset + i * axisSize
        return `${fvar.toString('latin1', axis, axis + 4)} ${fvar.readInt32BE(axis + 4) / 65536}–${fvar.readInt32BE(axis + 12) / 65536}`
      })
    }
    offset += length
  }
  return []
}

/** Advance width of every mapped character, in font units, and the units per em. */
function advanceWidths(tables: Map<string, Buffer>): { unitsPerEm: number; byChar: Map<string, number> } {
  const table = (tag: string) => tables.get(tag) ?? (() => { throw new Error(`no ${tag} table`) })()
  const head = table('head')
  const hhea = table('hhea')
  const hmtx = table('hmtx')
  const cmap = table('cmap')
  const metricsCount = hhea.readUInt16BE(34)
  const advance = (glyph: number) => hmtx.readUInt16BE(Math.min(glyph, metricsCount - 1) * 4)

  const records = Array.from({ length: cmap.readUInt16BE(2) }, (_, i) => ({
    platform: cmap.readUInt16BE(4 + i * 8),
    encoding: cmap.readUInt16BE(6 + i * 8),
    offset: cmap.readUInt32BE(8 + i * 8),
  }))
  const record = records.find((r) => r.platform === 3 && r.encoding === 10) ?? records.find((r) => r.platform === 3 && r.encoding === 1)
  if (!record) throw new Error('no Unicode cmap')
  const glyphs = new Map<number, number>()
  const o = record.offset
  const format = cmap.readUInt16BE(o)
  if (format === 12) {
    for (let i = 0; i < cmap.readUInt32BE(o + 12); i++) {
      const group = o + 16 + i * 12
      const start = cmap.readUInt32BE(group)
      const end = cmap.readUInt32BE(group + 4)
      for (let code = start; code <= end; code++) glyphs.set(code, cmap.readUInt32BE(group + 8) + code - start)
    }
  } else if (format === 4) {
    const segX2 = cmap.readUInt16BE(o + 6)
    const ends = o + 14
    const starts = ends + segX2 + 2
    const deltas = starts + segX2
    const rangeOffsets = deltas + segX2
    for (let s = 0; s < segX2 / 2; s++) {
      const start = cmap.readUInt16BE(starts + s * 2)
      const end = cmap.readUInt16BE(ends + s * 2)
      const delta = cmap.readInt16BE(deltas + s * 2)
      const rangeOffset = cmap.readUInt16BE(rangeOffsets + s * 2)
      for (let code = start; code <= end && code !== 0xffff; code++) {
        let glyph = rangeOffset === 0 ? code + delta : cmap.readUInt16BE(rangeOffsets + s * 2 + rangeOffset + (code - start) * 2)
        if (rangeOffset !== 0 && glyph !== 0) glyph += delta
        glyph &= 0xffff
        if (glyph !== 0) glyphs.set(code, glyph)
      }
    }
  } else {
    throw new Error(`cmap format ${format} is not supported`)
  }

  const byChar = new Map<string, number>()
  for (const [code, glyph] of [...glyphs].sort(([a], [b]) => a - b)) byChar.set(String.fromCodePoint(code), advance(glyph))
  return { unitsPerEm: head.readUInt16BE(18), byChar }
}

for (const family of FAMILIES) {
  const dir = new URL(`${family.dir}/`, OUT)
  await mkdir(dir, { recursive: true })

  const variableName = `${family.id}-latin-wght-normal.woff2`
  const variable = await download(`${CDN}/@fontsource-variable/${family.id}@${FONTSOURCE_VERSION}/files/${variableName}`)
  const axes = woff2Axes(variable)
  if (axes.length !== 1 || !axes[0]!.startsWith('wght')) throw new Error(`${variableName}: expected only a wght axis, found ${axes.join(', ')}`)
  await writeFile(new URL(variableName, dir), variable)
  await writeFile(new URL('OFL.txt', dir), await download(`${CDN}/@fontsource-variable/${family.id}@${FONTSOURCE_VERSION}/LICENSE`))

  const measured = await Promise.all(
    family.weights.map(async (weight) =>
      advanceWidths(woffTables(await download(`${CDN}/@fontsource/${family.id}@${FONTSOURCE_VERSION}/files/${family.id}-latin-${weight}-normal.woff`))),
    ),
  )
  const unitsPerEm = measured[0]!.unitsPerEm
  const chars = [...measured[0]!.byChar.keys()]

  let metrics: unknown
  if (family.monospace) {
    const counts = new Map<number, number>()
    for (const { byChar } of measured) for (const width of byChar.values()) counts.set(width, (counts.get(width) ?? 0) + 1)
    const [advance, count] = [...counts].sort((a, b) => b[1] - a[1])[0]!
    const total = measured.reduce((sum, { byChar }) => sum + byChar.size, 0)
    if (count / total < 0.95) throw new Error(`${family.id} is not monospaced: only ${count} of ${total} glyphs are ${advance} wide`)
    metrics = { unitsPerEm, advance }
  } else {
    const advances = Object.fromEntries(chars.map((char) => [char, measured.map(({ byChar }) => byChar.get(char) ?? 0)]))
    metrics = { unitsPerEm, weights: family.weights, advances }
  }
  await writeFile(new URL('metrics.json', dir), `${JSON.stringify(metrics)}\n`)
  console.log(`${family.dir}: ${variableName} (${(variable.length / 1024).toFixed(1)} KB, ${axes.join(', ')}), ${chars.length} characters measured`)
}
