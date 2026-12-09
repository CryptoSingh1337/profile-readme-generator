import type { Link } from '../profile.ts'
import { fontFaces, fontStacks } from '../svg/fonts.ts'
import { delayStyle, escapeXml, measureText, n } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'

export const LINK_HEIGHT = 40
/**
 * Clear space above and below the button, inside its SVG, so the row of links is spaced from the cards
 * like the cards are from each other (about 2 × CARD_MARGIN at GitHub's README width). Buttons are
 * shown at their natural size rather than scaled with the page, so this is in pixels.
 */
export const LINK_MARGIN = 7
/** The height of the whole SVG, margins included. */
export const LINK_SVG_HEIGHT = LINK_HEIGHT + LINK_MARGIN * 2

/**
 * A link button, 40px high: label, optional monospace sublabel and an arrow. The primary link is filled
 * with the accent but keeps the same hairline border as the others, so it doesn't look bigger. It is its
 * own SVG because links inside an SVG shown as an image can't be clicked: the README wraps each button in <a>.
 */
export function renderLink(link: Link, theme: Theme, delay = 0): string {
  const fonts = fontStacks(theme.font)
  const faces = fontFaces(theme.font, { mono: Boolean(link.sublabel) })
  const labelWidth = measureText(theme, link.label, { size: 13.5, weight: 600, estimate: 0.57 })
  const sublabelWidth = link.sublabel ? measureText(theme, link.sublabel, { size: 12, mono: true }) + 8 : 0
  const width = Math.ceil(16 + labelWidth + sublabelWidth + 40)
  const ink = link.primary ? theme.onAccent : theme.text
  const sublabel = link.sublabel
    ? `<text x="${n(16 + labelWidth + 8)}" y="24.5" style="font-family:${fonts.mono};font-size:12px;fill:${link.primary ? theme.onAccent : theme.muted}">${escapeXml(link.sublabel)}</text>`
    : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${LINK_SVG_HEIGHT}" viewBox="0 ${-LINK_MARGIN} ${width} ${LINK_SVG_HEIGHT}" fill="none" role="img" aria-label="${escapeXml(link.label)}">
  <title>${escapeXml(link.label)}</title>
  <style>${faces ? `\n    ${faces}` : ''}
    .fade { animation: fade-in 0.5s ease-out backwards; }
    @keyframes fade-in { from { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .fade { animation: none; } }
  </style>
  <g class="fade"${delayStyle(delay)}>
    <rect x="0.5" y="0.5" width="${width - 1}" height="${LINK_HEIGHT - 1}" rx="8" fill="${link.primary ? theme.accent : theme.background}" stroke="${theme.line}"/>
    <text x="16" y="24.5" style="font-family:${fonts.sans};font-size:13.5px;font-weight:600;fill:${ink}">${escapeXml(link.label)}</text>${sublabel}
    <path d="M${width - 25} 25l8-8m-6 0h6v6" stroke="${link.primary ? ink : theme.muted}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>
`
}
