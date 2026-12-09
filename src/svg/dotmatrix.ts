import { n, revealX } from './primitives.ts'
import type { Theme } from './theme.ts'

/**
 * A 5×7 LED font. Each glyph is 7 rows, top to bottom; "1" is a lit dot.
 * Narrow glyphs (punctuation, space) have fewer columns.
 */
const GLYPHS: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '10001', '11001', '10101', '10011', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '10001', '01010', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ',': ['00', '00', '00', '00', '01', '01', '10'],
  '.': ['0', '0', '0', '0', '0', '0', '1'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
  '-': ['000', '000', '000', '111', '000', '000', '000'],
  '%': ['11000', '11001', '00010', '00100', '01000', '10011', '00011'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
}

export const ROWS = 7

export const hasGlyph = (char: string): boolean => Object.hasOwn(GLYPHS, char.toUpperCase())

/** The lit dots of `text`, column by column, with a blank column between glyphs. */
export function textColumns(text: string): boolean[][] {
  const columns: boolean[][] = []
  ;[...text.toUpperCase()].forEach((char, index) => {
    if (index > 0) columns.push(Array<boolean>(ROWS).fill(false))
    const glyph = GLYPHS[char] ?? GLYPHS[' ']!
    for (let column = 0; column < glyph[0]!.length; column++) {
      columns.push(glyph.map((row) => row[column] === '1'))
    }
  })
  return columns
}

/** A pattern of unlit dots, so a whole grid of them costs one rect instead of hundreds of circles. */
function ghostPattern(id: string, theme: Theme, x: number, y: number, pitch: number, radius: number): string {
  return `<defs><pattern id="${id}" x="${n(x)}" y="${n(y)}" width="${n(pitch)}" height="${n(pitch)}" patternUnits="userSpaceOnUse"><circle cx="${n(pitch / 2)}" cy="${n(pitch / 2)}" r="${n(radius)}" fill="${theme.text}" fill-opacity="${theme.ghost}"/></pattern></defs>`
}

export interface DotMatrixOptions {
  /** Unique within the SVG; used for the dot pattern. */
  id: string
  text: string
  x: number
  y: number
  /** Distance between dot centers. */
  pitch: number
  color: string
  /** The color under the text, for the reveal. */
  background: string
  delay?: number
}

/** Text drawn as lit dots over a grid of dim ones, revealed column by column. */
export function dotMatrixText(
  theme: Theme,
  { id, text, x, y, pitch, color, background, delay = 0 }: DotMatrixOptions,
): { width: number; height: number; svg: string } {
  const columns = textColumns(text)
  const width = columns.length * pitch
  const height = ROWS * pitch
  const radius = pitch * 0.38
  const lit = columns
    .flatMap((column, c) =>
      column.map((on, r) =>
        on ? `<circle cx="${n(x + c * pitch + pitch / 2)}" cy="${n(y + r * pitch + pitch / 2)}" r="${n(radius)}"/>` : '',
      ),
    )
    .join('')
  const svg = `${ghostPattern(id, theme, x, y, pitch, radius)}<rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="url(#${id})"/><g fill="${color}">${lit}</g>${revealX({ x, y, width, height, steps: columns.length, duration: columns.length * 32, delay, fill: background })}`
  return { width, height, svg }
}

export interface LedPanelOptions {
  x: number
  y: number
  width: number
  height: number
  pitch: number
  delay?: number
}

/** The dot grid of an LED panel that fits the box, with an 8px margin. */
export function panelGrid({ x, y, width, height, pitch }: LedPanelOptions) {
  const columns = Math.floor((width - 16) / pitch)
  const rows = Math.floor((height - 16) / pitch)
  return {
    columns,
    rows,
    left: x + (width - columns * pitch) / 2,
    top: y + (height - rows * pitch) / 2,
  }
}

/** The panel's frame: an inset rounded rect. */
export const panelFrame = (theme: Theme, { x, y, width, height }: LedPanelOptions): string =>
  `<rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${n(width - 1)}" height="${n(height - 1)}" rx="10" fill="${theme.panel}" stroke="${theme.line}"/>`

export { ghostPattern }

/**
 * A full LED panel showing short text (such as initials) as large dots, centered. Each glyph dot
 * covers `scale`×`scale` panel dots; the largest scale up to 3 that fits is used.
 */
export function ledPanel(theme: Theme, text: string, options: LedPanelOptions): string {
  const { pitch, delay = 0 } = options
  const grid = panelGrid(options)
  const glyph = textColumns(text)
  const scale = Math.max(1, Math.min(3, Math.floor((grid.columns - 4) / glyph.length), Math.floor((grid.rows - 4) / ROWS)))
  const firstColumn = Math.floor((grid.columns - glyph.length * scale) / 2)
  const firstRow = Math.floor((grid.rows - ROWS * scale) / 2)
  const radius = pitch * 0.36

  let lit = ''
  for (let c = 0; c < grid.columns; c++) {
    for (let r = 0; r < grid.rows; r++) {
      const on = glyph[Math.floor((c - firstColumn) / scale)]?.[Math.floor((r - firstRow) / scale)]
      if (c >= firstColumn && r >= firstRow && on) {
        lit += `<circle cx="${n(grid.left + c * pitch + pitch / 2)}" cy="${n(grid.top + r * pitch + pitch / 2)}" r="${n(radius)}"/>`
      }
    }
  }

  const gridWidth = grid.columns * pitch
  const gridHeight = grid.rows * pitch
  return `${panelFrame(theme, options)}${ghostPattern('led-ghost', theme, grid.left, grid.top, pitch, radius)}<rect x="${n(grid.left)}" y="${n(grid.top)}" width="${n(gridWidth)}" height="${n(gridHeight)}" fill="url(#led-ghost)"/><g fill="${theme.accent}">${lit}</g>${revealX({ x: grid.left, y: grid.top, width: gridWidth, height: gridHeight, steps: grid.columns, duration: grid.columns * 28, delay, fill: theme.panel })}`
}
