import { formatDuration, formatPercent } from '../format.ts'
import { colorFor } from '../svg/colors.ts'
import {
  barGradient,
  CONTENT_WIDTH,
  cardFrame,
  dot,
  emptyMessage,
  escapeXml,
  PAD,
  progressBar,
  stackedBar,
  truncate,
  WIDTH,
} from '../svg/primitives.ts'
import type { StatItem } from '../wakatime.ts'
import { topShares, type CardRenderer, type Share } from './types.ts'

const OTHER_LABEL = 'Other languages'
const FIRST_ROW_Y = 102
const ROW_STEP = 31

/** Drops excluded languages (case-insensitive), then keeps the top `count` and groups the rest. */
export function prepareLanguages(languages: StatItem[], exclude: string[], count: number): Share[] {
  const excluded = new Set(exclude.map((name) => name.trim().toLowerCase()))
  const kept = languages.filter((language) => !excluded.has(language.name.trim().toLowerCase()))
  return topShares(kept, count, OTHER_LABEL)
}

/** Top languages of the last 7 days: a stacked bar of the mix, then one row per language. */
export const renderLanguages: CardRenderer = ({ stats }, theme, { excludeLanguages, languagesCount }) => {
  const shares = prepareLanguages(stats.languages, excludeLanguages, languagesCount)
  const frame = { theme, title: 'Languages', badge: 'last 7 days' }

  if (shares.length === 0) {
    return cardFrame({
      ...frame,
      height: 140,
      description: 'No coding activity in the last 7 days.',
      body: emptyMessage(92, 'No coding activity in the last 7 days'),
    })
  }

  const colors = shares.map((share) => (share.isOther ? theme.muted : colorFor('language', share.name, theme)))
  const maxSeconds = Math.max(...shares.map((share) => share.seconds))

  const stack = stackedBar('lang-stack', {
    x: PAD,
    y: 60,
    width: CONTENT_WIDTH,
    height: 10,
    segments: shares.map((share, index) => ({ fraction: share.fraction, fill: colors[index]! })),
    theme,
    delay: 100,
  })

  const gradients = colors.map((color, index) => barGradient(`lang-bar-${index}`, color)).join('')

  const rows = shares
    .map((share, index) => {
      const y = FIRST_ROW_Y + index * ROW_STEP
      const delay = 180 + index * 70
      return `
  <g class="fade" style="animation-delay:${delay}ms">
    ${dot(PAD + 5, y - 4.5, colors[index]!)}
    <text x="${PAD + 18}" y="${y}" class="name">${escapeXml(truncate(share.name, 16))}</text>
    ${progressBar({ x: 176, y: y - 8.5, width: 168, fraction: share.seconds / maxSeconds, fill: `url(#lang-bar-${index})`, theme, delay: delay + 120 })}
    <text x="${WIDTH - PAD - 48}" y="${y}" text-anchor="end" class="meta">${escapeXml(formatDuration(share.seconds))}</text>
    <text x="${WIDTH - PAD}" y="${y}" text-anchor="end" class="pct">${escapeXml(formatPercent(share.fraction * 100))}</text>
  </g>`
    })
    .join('')

  const height = FIRST_ROW_Y + (shares.length - 1) * ROW_STEP + 28
  const summary = shares.map((share) => `${share.name} ${formatPercent(share.fraction * 100)}`).join(', ')

  return cardFrame({
    ...frame,
    height,
    description: `Most used languages in the last 7 days: ${summary}.`,
    defs: stack.defs + gradients,
    body: stack.body + rows,
  })
}
