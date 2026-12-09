import { colorFor } from '../svg/colors.ts'
import { cardFrame, delayStyle, escapeXml, fitText, FULL_WIDTH, PAD, TAG_HEIGHT, tagFlow } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'

const TAGS_X = 150
const TAG_GAP = 8

/** Ruled groups of tags: languages, frameworks, data, infra… */
export function renderStack(groups: { group: string; items: string[] }[], theme: Theme): string {
  let y = 66
  let body = ''
  let count = 0
  groups.forEach(({ group, items }, index) => {
    if (index > 0) body += `\n  <line x1="${PAD}" y1="${y - 8.5}" x2="${FULL_WIDTH - PAD}" y2="${y - 8.5}" stroke="${theme.line}"/>`
    body += `\n  <g class="fade"${delayStyle(80 + index * 90)}><text x="${PAD}" y="${y + 18}" class="lbl">${escapeXml(fitText(theme, group.toUpperCase(), TAGS_X - PAD - 12, { size: 10.5, mono: true, letterSpacing: 0.1 }))}</text></g>`
    const flow = tagFlow(
      theme,
      items.map((item) => ({ label: item, color: colorFor('tech', item, theme) })),
      { x: TAGS_X, y, maxX: FULL_WIDTH - PAD, gap: TAG_GAP, delay: 140 + index * 90 + count * 25 },
    )
    body += `\n  ${flow.svg}`
    count += items.length
    y = flow.lastRowY + TAG_HEIGHT + 16
  })

  return cardFrame({
    theme,
    width: FULL_WIDTH,
    height: y + 8,
    title: 'Tech stack',
    badge: `${count} ${count === 1 ? 'tool' : 'tools'}`,
    description: `Tech stack. ${groups.map(({ group, items }) => `${group}: ${items.join(', ')}`).join('. ')}.`,
    body,
  })
}
