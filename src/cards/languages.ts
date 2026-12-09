import { formatDuration, formatPercent } from '../format.ts'
import { colorFor } from '../svg/colors.ts'
import { cardFrame, emptyMessage, escapeXml, HALF_WIDTH, keySquare, n, PAD, segmentedMeter, truncate } from '../svg/primitives.ts'
import type { StatItem } from '../wakatime.ts'
import { topShares, type CardOptions, type HalfCard, type Share } from './types.ts'

const OTHER_LABEL = 'Other languages'
const FIRST_ROW_Y = 106
const ROW_STEP = 28
const EMPTY_HEIGHT = 140

const notExcluded = (exclude: string[]) => {
  const excluded = new Set(exclude.map((name) => name.trim().toLowerCase()))
  return (language: StatItem) => !excluded.has(language.name.trim().toLowerCase())
}

/** Drops excluded languages (case-insensitive), then keeps the top `count` and groups the rest. */
export function prepareLanguages(languages: StatItem[], exclude: string[], count: number): Share[] {
  return topShares(languages.filter(notExcluded(exclude)), count, OTHER_LABEL)
}

const sharesFor = (items: StatItem[], { excludeLanguages, languagesCount }: CardOptions) =>
  prepareLanguages(items, excludeLanguages, languagesCount)

const heightFor = (rows: number) => (rows === 0 ? EMPTY_HEIGHT : FIRST_ROW_Y + (rows - 1) * ROW_STEP + 24)

/** Top languages of the last 7 days, one row each with a segmented meter. */
export const languages: HalfCard = {
  naturalHeight: ({ stats }, options) => heightFor(sharesFor(stats.languages, options).length),

  render({ stats }, theme, options, height) {
    const shares = sharesFor(stats.languages, options)
    const natural = heightFor(shares.length)
    const cardHeight = height ?? natural
    const frame = { theme, height: cardHeight, title: 'Languages', badge: 'last 7 days' }

    if (shares.length === 0) {
      return cardFrame({
        ...frame,
        description: 'No coding activity in the last 7 days.',
        body: emptyMessage(HALF_WIDTH, (cardHeight + 52) / 2 + 4, 'No coding activity in the last 7 days'),
      })
    }

    const kept = stats.languages.filter(notExcluded(options.excludeLanguages)).filter((item) => item.total_seconds > 0)
    const total = shares.reduce((sum, share) => sum + share.seconds, 0)
    const maxSeconds = Math.max(...shares.map((share) => share.seconds))
    // A taller row spreads the rows out.
    const step = ROW_STEP + Math.max(0, cardHeight - natural) / shares.length

    const rows = shares
      .map((share, index) => {
        const y = FIRST_ROW_Y + index * step
        const delay = 150 + index * 60
        const top = index === 0
        return `
  <g class="fade" style="animation-delay:${delay}ms">
    ${keySquare(PAD, y - 9, share.isOther ? theme.muted : colorFor('language', share.name, theme))}
    <text x="${PAD + 16}" y="${n(y)}" class="nm">${escapeXml(truncate(share.name, 16))}</text>
    <text x="408" y="${n(y)}" text-anchor="end" class="mt">${escapeXml(formatDuration(share.seconds))}</text>
    <text x="${HALF_WIDTH - PAD}" y="${n(y)}" text-anchor="end" class="pc">${escapeXml(formatPercent(share.fraction * 100))}</text>
  </g>
  ${segmentedMeter({ x: 166, y: y - 9, width: 172, height: 8, fraction: share.seconds / maxSeconds, color: top ? theme.accent : theme.text, opacity: top ? 1 : 0.8, theme, delay: delay + 80 })}`
      })
      .join('')

    const summary = shares.map((share) => `${share.name} ${formatPercent(share.fraction * 100)}`).join(', ')
    const count = `${kept.length} ${kept.length === 1 ? 'LANGUAGE' : 'LANGUAGES'}`

    return cardFrame({
      ...frame,
      description: `Most used languages in the last 7 days: ${summary}.`,
      body: `
  <g class="fade" style="animation-delay:60ms"><text x="${PAD}" y="76" class="mt">${escapeXml(`${count} · ${formatDuration(total).toUpperCase()} TOTAL`)}</text></g>${rows}`,
    })
  },
}
