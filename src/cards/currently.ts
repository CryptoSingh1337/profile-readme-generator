import { cardFrame, delayStyle, escapeXml, fitText, FULL_WIDTH, LABEL_TEXT, measureText, PAD, type TextStyle } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'

const ITEMS_X = 176
const MAX_WIDTH = FULL_WIDTH - PAD - ITEMS_X
/** Items are .bio text. */
const ITEM_TEXT: TextStyle = { size: 14 }
const SEPARATOR = ' / '
const FIRST_Y = 88
const ROW = 38
const LINE = 21

/** Puts whole items on lines that fit, joined by separators. */
function packItems(theme: Theme, items: string[]): string[][] {
  const lines: string[][] = []
  let current: string[] = []
  for (const raw of items) {
    const item = fitText(theme, raw, MAX_WIDTH, ITEM_TEXT)
    const next = [...current, item]
    if (current.length > 0 && measureText(theme, next.join(SEPARATOR), ITEM_TEXT) > MAX_WIDTH) {
      lines.push(current)
      current = [item]
    } else {
      current = next
    }
  }
  if (current.length > 0) lines.push(current)
  return lines
}

type Groups = { label: string; items: string[] }[]

/** "Learning: Rust, Go. Building: …": the card in a sentence, for its description and alt text. */
export const describeCurrently = (groups: Groups): string => groups.map(({ label, items }) => `${label}: ${items.join(', ')}`).join('. ')

/** Ruled rows: what you're working on, learning, and so on. */
export function renderCurrently(groups: Groups, theme: Theme): string {
  let y = FIRST_Y
  let body = ''
  groups.forEach(({ label, items }, index) => {
    if (index > 0) body += `\n  <line x1="${PAD}" y1="${y - 24.5}" x2="${FULL_WIDTH - PAD}" y2="${y - 24.5}" stroke="${theme.line}"/>`
    const lines = packItems(theme, items)
    const text = lines
      .map(
        (line, lineIndex) =>
          `<text x="${ITEMS_X}" y="${y + 0.5 + lineIndex * LINE}" class="bio">${line.map(escapeXml).join(`<tspan style="fill:${theme.accent}">${SEPARATOR}</tspan>`)}</text>`,
      )
      .join('')
    body += `\n  <g class="fade"${delayStyle(100 + index * 90)}><text x="${PAD}" y="${y}" class="lbl">${escapeXml(fitText(theme, label.toUpperCase(), ITEMS_X - PAD - 12, LABEL_TEXT))}</text>${text}</g>`
    y += ROW + (lines.length - 1) * LINE
  })

  // y has moved one row past the last row's last line.
  const height = y - ROW + 30
  return cardFrame({
    theme,
    width: FULL_WIDTH,
    height,
    title: 'Currently',
    badge: 'now',
    description: describeCurrently(groups),
    body,
  })
}
