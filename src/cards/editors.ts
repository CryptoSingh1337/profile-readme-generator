import { formatPercent } from '../format.ts'
import { colorFor, type ColorKind } from '../svg/colors.ts'
import { cardFrame, donut, dot, emptyMessage, escapeXml, PAD, truncate, WIDTH } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'
import type { StatItem } from '../wakatime.ts'
import { topShares, type CardRenderer } from './types.ts'

/** Four named items plus "Other" fit the legend. */
const MAX_ITEMS = 4
const HEIGHT = 316
const PANEL_GAP = 16
const PANEL_WIDTH = (WIDTH - PAD * 2 - PANEL_GAP) / 2
const LEGEND_Y = 212
const LEGEND_STEP = 22

function panel(
  { x, label, items, kind, delay }: { x: number; label: string; items: StatItem[]; kind: ColorKind; delay: number },
  theme: Theme,
): string {
  const shares = topShares(items, MAX_ITEMS, 'Other')
  const colors = shares.map((share) => (share.isOther ? theme.muted : colorFor(kind, share.name, theme)))
  const cx = x + PANEL_WIDTH / 2
  const cy = 138
  const top = shares[0]

  const legend = shares
    .map((share, index) => {
      const y = LEGEND_Y + index * LEGEND_STEP
      return `
    <g class="fade" style="animation-delay:${delay + 300 + index * 70}ms">
      ${dot(x + 6, y - 4.5, colors[index]!, 4)}
      <text x="${x + 18}" y="${y}" class="name">${escapeXml(truncate(share.name, 17))}</text>
      <text x="${x + PANEL_WIDTH}" y="${y}" text-anchor="end" class="pct">${escapeXml(formatPercent(share.fraction * 100))}</text>
    </g>`
    })
    .join('')

  const center = top
    ? `<text x="${cx}" y="${cy + 3}" text-anchor="middle" class="value">${Math.round(top.fraction * 100)}%</text>
    <text x="${cx}" y="${cy + 19}" text-anchor="middle" class="meta" style="font-size:11px">${escapeXml(truncate(top.name, 11))}</text>`
    : `<text x="${cx}" y="${cy + 4}" text-anchor="middle" class="meta">No data</text>`

  return `
  <g class="fade" style="animation-delay:${delay}ms">
    <text x="${x}" y="76" class="label">${escapeXml(label.toUpperCase())}</text>
  </g>
  ${donut({
    cx,
    cy,
    radius: 44,
    strokeWidth: 11,
    segments: shares.map((share, index) => ({ fraction: share.fraction, fill: colors[index]! })),
    theme,
    delay: delay + 100,
  })}
  <g class="fade" style="animation-delay:${delay + 250}ms">
    ${center}
  </g>${legend}`
}

/** Two donuts side by side: editors and operating systems over the last 7 days. */
export const renderEditors: CardRenderer = ({ stats }, theme) => {
  const frame = { theme, title: 'Editors & OS', badge: 'last 7 days' }

  if (stats.editors.length === 0 && stats.operating_systems.length === 0) {
    return cardFrame({
      ...frame,
      height: 140,
      description: 'No coding activity in the last 7 days.',
      body: emptyMessage(92, 'No coding activity in the last 7 days'),
    })
  }

  const describe = (items: StatItem[]) =>
    topShares(items, MAX_ITEMS, 'Other')
      .map((share) => `${share.name} ${formatPercent(share.fraction * 100)}`)
      .join(', ') || 'no data'

  const dividerX = PAD + PANEL_WIDTH + PANEL_GAP / 2
  const body = `
  <line x1="${dividerX}" y1="66" x2="${dividerX}" y2="${HEIGHT - 24}" stroke="${theme.divider}" stroke-opacity="0.6"/>
  ${panel({ x: PAD, label: 'Editors', items: stats.editors, kind: 'editor', delay: 80 }, theme)}
  ${panel({ x: PAD + PANEL_WIDTH + PANEL_GAP, label: 'Operating systems', items: stats.operating_systems, kind: 'os', delay: 200 }, theme)}`

  return cardFrame({
    ...frame,
    height: HEIGHT,
    description: `Editors in the last 7 days: ${describe(stats.editors)}. Operating systems: ${describe(stats.operating_systems)}.`,
    body,
  })
}
