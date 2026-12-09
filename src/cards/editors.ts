import { formatPercent } from '../format.ts'
import { colorFor, type ColorKind } from '../svg/colors.ts'
import { cardFrame, delayStyle, EMPTY_HEIGHT, emptyCard, escapeXml, HALF_WIDTH, keySquare, n, PAD, segmentedMeter, truncate } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'
import { topShares, type HalfCard, type Share } from './types.ts'

/** Four named items plus "Other" per section. */
const MAX_ITEMS = 4
const FIRST_LABEL_Y = 76
/** From a section label to its first row. */
const LABEL_TO_ROW = 24
/** From a section's last row to the next section's label. */
const SECTION_GAP = 34
const ROW_STEP = 24
const BOTTOM = 24

interface Section {
  label: string
  kind: ColorKind
  shares: Share[]
}

/** Height with rows `step` apart. */
function heightFor(list: Section[], step: number): number {
  const rows = list.reduce((sum, section) => sum + section.shares.length, 0)
  return FIRST_LABEL_Y + list.length * LABEL_TO_ROW + (list.length - 1) * SECTION_GAP + (rows - list.length) * step + BOTTOM
}

function renderSection(theme: Theme, section: Section, y: number, step: number, delay: number): string {
  const max = section.shares[0]!.seconds
  const rows = section.shares
    .map((share, index) => {
      const rowY = y + LABEL_TO_ROW + index * step
      const rowDelay = delay + 60 + index * 60
      const top = index === 0
      return `
  <g class="fade"${delayStyle(rowDelay)}>
    ${keySquare(PAD, rowY - 9, share.isOther ? theme.muted : colorFor(section.kind, share.name, theme))}
    <text x="${PAD + 16}" y="${n(rowY)}" class="nm">${escapeXml(truncate(share.name, 18))}</text>
    <text x="${HALF_WIDTH - PAD}" y="${n(rowY)}" text-anchor="end" class="pc">${escapeXml(formatPercent(share.fraction * 100))}</text>
  </g>
  ${segmentedMeter({ x: 166, y: rowY - 9, width: 242, height: 8, fraction: share.seconds / max, color: top ? theme.accent : theme.text, opacity: top ? 1 : 0.8, theme, delay: rowDelay + 80 })}`
    })
    .join('')
  return `
  <g class="fade"${delayStyle(delay)}><text x="${PAD}" y="${n(y)}" class="lbl">${escapeXml(section.label.toUpperCase())}</text></g>${rows}`
}

const describe = (shares: Share[]) => shares.map((share) => `${share.name} ${formatPercent(share.fraction * 100)}`).join(', ') || 'no data'

/** Editors and operating systems of the last 7 days, one row each with a segmented meter. */
export const editors: HalfCard = {
  prepare({ stats }) {
    const editorShares = topShares(stats.editors, MAX_ITEMS, 'Other')
    const osShares = topShares(stats.operating_systems, MAX_ITEMS, 'Other')
    const all: Section[] = [
      { label: 'Editors', kind: 'editor', shares: editorShares },
      { label: 'Operating systems', kind: 'os', shares: osShares },
    ]
    const list = all.filter((section) => section.shares.length > 0)
    const naturalHeight = list.length === 0 ? EMPTY_HEIGHT : heightFor(list, ROW_STEP)

    return {
      naturalHeight,
      render(theme, height = naturalHeight) {
        const frame = { theme, height, title: 'Editors & OS', badge: 'last 7 days' }
        if (list.length === 0) return emptyCard({ ...frame, message: 'No coding activity in the last 7 days' })

        // A taller row spreads the rows out; with one row per section the space goes below.
        const gaps = list.reduce((sum, section) => sum + section.shares.length - 1, 0)
        const step = gaps > 0 ? ROW_STEP + Math.max(0, height - naturalHeight) / gaps : ROW_STEP

        let y = FIRST_LABEL_Y
        const body = list
          .map((section, index) => {
            const svg = renderSection(theme, section, y, step, 100 + index * 240)
            y += LABEL_TO_ROW + (section.shares.length - 1) * step + SECTION_GAP
            return svg
          })
          .join('')

        return cardFrame({
          ...frame,
          description: `Editors in the last 7 days: ${describe(editorShares)}. Operating systems: ${describe(osShares)}.`,
          body,
        })
      },
    }
  },
}
