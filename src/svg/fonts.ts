import { readFileSync } from 'node:fs'

/**
 * Typefaces for the cards. `inter` embeds Inter and JetBrains Mono in every SVG (an SVG shown as an
 * image can't load web fonts), so cards look the same on every OS and text can be measured exactly.
 * `system` uses each viewer's own fonts and keeps the cards small.
 */
export const FONT_NAMES = ['inter', 'system'] as const
export type FontName = (typeof FONT_NAMES)[number]

export const SYSTEM_SANS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`
export const SYSTEM_MONO = `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`

export interface FontStacks {
  sans: string
  mono: string
}

export const fontStacks = (font: FontName): FontStacks =>
  font === 'inter' ? { sans: `'Inter', ${SYSTEM_SANS}`, mono: `'JetBrains Mono', ${SYSTEM_MONO}` } : { sans: SYSTEM_SANS, mono: SYSTEM_MONO }

const FONT_DIR = new URL('../../fonts/', import.meta.url)

/** Font files and metrics are read on first use and kept, since every card needs them. */
const cache = new Map<string, unknown>()
function once<T>(key: string, load: () => T): T {
  if (!cache.has(key)) cache.set(key, load())
  return cache.get(key) as T
}

const face = (family: string, file: string, weights: string) =>
  once(`face:${file}`, () => {
    const data = readFileSync(new URL(file, FONT_DIR)).toString('base64')
    return `@font-face { font-family: '${family}'; font-style: normal; font-weight: ${weights}; font-display: block; src: url(data:font/woff2;base64,${data}) format('woff2'); }`
  })

/**
 * `@font-face` rules for a card's <style>. The monospace face is only included when the card uses it,
 * which spares link buttons without a sublabel about 50 KB.
 */
export function fontFaces(font: FontName, { mono }: { mono: boolean }): string {
  if (font === 'system') return ''
  const faces = [face('Inter', 'inter/inter-latin-wght-normal.woff2', '100 900')]
  if (mono) faces.push(face('JetBrains Mono', 'jetbrains-mono/jetbrains-mono-latin-wght-normal.woff2', '100 800'))
  return faces.join('\n    ')
}

interface SansMetrics {
  unitsPerEm: number
  weights: number[]
  advances: Record<string, number[]>
}

interface MonoMetrics {
  unitsPerEm: number
  advance: number
}

const readJson = <T>(file: string): T => JSON.parse(readFileSync(new URL(file, FONT_DIR), 'utf8')) as T

/** Width of a character the font doesn't have, as a share of the font size; it is drawn in a fallback font. */
const MISSING_GLYPH = 0.62

/** Advance of one character in em, interpolated between the measured weights. */
function sansAdvance(metrics: SansMetrics, char: string, weight: number): number {
  const widths = metrics.advances[char]
  if (!widths) return MISSING_GLYPH
  const { weights } = metrics
  if (weight <= weights[0]!) return widths[0]! / metrics.unitsPerEm
  for (let index = 1; index < weights.length; index++) {
    if (weight <= weights[index]!) {
      const low = weights[index - 1]!
      const share = (weight - low) / (weights[index]! - low)
      return (widths[index - 1]! + (widths[index]! - widths[index - 1]!) * share) / metrics.unitsPerEm
    }
  }
  return widths.at(-1)! / metrics.unitsPerEm
}

/** Width of `text` in em in an embedded font, without kerning (which only ever makes text a little narrower). */
export function embeddedTextWidth(text: string, { weight, mono }: { weight: number; mono: boolean }): number {
  if (mono) {
    const metrics = once('mono-metrics', () => readJson<MonoMetrics>('jetbrains-mono/metrics.json'))
    return [...text].length * (metrics.advance / metrics.unitsPerEm)
  }
  const metrics = once('sans-metrics', () => readJson<SansMetrics>('inter/metrics.json'))
  let width = 0
  for (const char of text) width += sansAdvance(metrics, char, weight)
  return width
}
