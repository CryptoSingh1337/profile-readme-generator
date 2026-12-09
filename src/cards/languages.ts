import { formatDuration, formatPercent } from '../format.ts'
import { colorFor } from '../svg/colors.ts'
import { cardFrame, delayStyle, EMPTY_HEIGHT, emptyCard, escapeXml, HALF_WIDTH, keySquare, n, PAD, segmentedMeter, truncate } from '../svg/primitives.ts'
import type { StatItem } from '../wakatime.ts'
import { topShares, type HalfCard, type Share } from './types.ts'

const OTHER_LABEL = 'Other languages'
const FIRST_ROW_Y = 106
const ROW_STEP = 28

const notExcluded = (exclude: string[]) => {
  const excluded = new Set(exclude.map((name) => name.trim().toLowerCase()))
  return (language: StatItem) => !excluded.has(language.name.trim().toLowerCase())
}

/** Drops excluded languages (case-insensitive), then keeps the top `count` and groups the rest. */
export function prepareLanguages(languages: StatItem[], exclude: string[], count: number): Share[] {
  return topShares(languages.filter(notExcluded(exclude)), count, OTHER_LABEL)
}

const heightFor = (rows: number) => (rows === 0 ? EMPTY_HEIGHT : FIRST_ROW_Y + (rows - 1) * ROW_STEP + 24)

/** Top languages of the last 7 days, one row each with a segmented meter. */
export const languages: HalfCard = {
  prepare({ stats }, { excludeLanguages, languagesCount }) {
    const kept = stats.languages.filter(notExcluded(excludeLanguages))
    const shares = topShares(kept, languagesCount, OTHER_LABEL)
    const used = kept.filter((item) => item.total_seconds > 0).length
    const naturalHeight = heightFor(shares.length)

    return {
      naturalHeight,
      render(theme, height = naturalHeight) {
        const frame = { theme, height, title: 'Languages', badge: 'last 7 days' }
        if (shares.length === 0) return emptyCard({ ...frame, message: 'No coding activity in the last 7 days' })

        const total = shares.reduce((sum, share) => sum + share.seconds, 0)
        const maxSeconds = Math.max(...shares.map((share) => share.seconds))
        // A taller row spreads the rows out.
        const step = ROW_STEP + Math.max(0, height - naturalHeight) / shares.length

        const rows = shares
          .map((share, index) => {
            const y = FIRST_ROW_Y + index * step
            const delay = 150 + index * 60
            const top = index === 0
            return `
  <g class="fade"${delayStyle(delay)}>
    ${keySquare(PAD, y - 9, share.isOther ? theme.muted : colorFor('language', share.name, theme))}
    <text x="${PAD + 16}" y="${n(y)}" class="nm">${escapeXml(truncate(share.name, 16))}</text>
    <text x="408" y="${n(y)}" text-anchor="end" class="mt">${escapeXml(formatDuration(share.seconds))}</text>
    <text x="${HALF_WIDTH - PAD}" y="${n(y)}" text-anchor="end" class="pc">${escapeXml(formatPercent(share.fraction * 100))}</text>
  </g>
  ${segmentedMeter({ x: 166, y: y - 9, width: 172, height: 8, fraction: share.seconds / maxSeconds, color: top ? theme.accent : theme.text, opacity: top ? 1 : 0.8, theme, delay: delay + 80 })}`
          })
          .join('')

        const summary = shares.map((share) => `${share.name} ${formatPercent(share.fraction * 100)}`).join(', ')
        const count = `${used} ${used === 1 ? 'LANGUAGE' : 'LANGUAGES'}`

        return cardFrame({
          ...frame,
          description: `Most used languages in the last 7 days: ${summary}.`,
          body: `
  <g class="fade"${delayStyle(60)}><text x="${PAD}" y="76" class="mt">${escapeXml(`${count} · ${formatDuration(total).toUpperCase()} TOTAL`)}</text></g>${rows}`,
        })
      },
    }
  },
}
