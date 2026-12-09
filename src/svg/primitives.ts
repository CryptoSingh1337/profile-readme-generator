import type { Theme } from './theme.ts'

export const WIDTH = 480
export const PAD = 24
export const CONTENT_WIDTH = WIDTH - PAD * 2

const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`

export function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

/** Shortens text to at most `maxChars` characters, ending with an ellipsis when cut. */
export function truncate(text: string, maxChars: number): string {
  const chars = [...text]
  return chars.length <= maxChars ? text : `${chars.slice(0, maxChars - 1).join('').trimEnd()}…`
}

/** Rough width of a text run; SVG images can't measure text, so layouts use this estimate. */
export const estimateTextWidth = (text: string, fontSize: number): number => [...text].length * fontSize * 0.6

/** Rounds to 2 decimals so the markup stays small and diffs stay stable. */
export const n = (value: number): string => String(Math.round(value * 100) / 100)

const delayStyle = (ms: number): string => (ms > 0 ? ` style="animation-delay:${ms}ms"` : '')

function styles(theme: Theme): string {
  return `
    text { font-family: ${FONT}; }
    .title { font-size: 17px; font-weight: 700; letter-spacing: -0.01em; }
    .badge { font-size: 11px; font-weight: 600; fill: ${theme.muted}; }
    .label { font-size: 10.5px; font-weight: 600; letter-spacing: 0.08em; fill: ${theme.muted}; }
    .hero { font-size: 38px; font-weight: 800; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
    .value { font-size: 19px; font-weight: 700; fill: ${theme.text}; font-variant-numeric: tabular-nums; }
    .name { font-size: 13px; font-weight: 500; fill: ${theme.text}; }
    .meta { font-size: 12px; fill: ${theme.muted}; font-variant-numeric: tabular-nums; }
    .pct { font-size: 12.5px; font-weight: 600; fill: ${theme.text}; font-variant-numeric: tabular-nums; }
    .empty { font-size: 13px; fill: ${theme.muted}; }
    /* Elements are visible by default and only animate *from* hidden ("backwards" fill),
       so viewers that don't run CSS animations still show the finished card. */
    .fade { animation: fade-in 0.6s ease-out backwards; }
    .grow { transform-box: fill-box; transform-origin: 0 50%; animation: grow 1s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
    .seg { animation: draw 1.1s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
    @keyframes fade-in { from { opacity: 0; transform: translateY(4px); } }
    @keyframes grow { from { transform: scaleX(0); } }
    @keyframes draw { from { stroke-dasharray: 0 1000; } }
    @media (prefers-reduced-motion: reduce) {
      .fade, .grow, .seg { animation: none; }
    }`
}

export interface FrameOptions {
  theme: Theme
  height: number
  title: string
  /** Short text in the pill at the top right, e.g. "last 7 days". */
  badge: string
  /** Accessible description of the card's contents. */
  description: string
  defs?: string
  body: string
}

/** The shared card: gradient background, glow blobs, gradient border and header. */
export function cardFrame({ theme, height, title, badge, description, defs = '', body }: FrameOptions): string {
  const [bgFrom, bgTo] = theme.background
  const [a0, a1, a2] = theme.accent
  const badgeWidth = Math.ceil(estimateTextWidth(badge, 11) + 22)
  const badgeX = WIDTH - PAD - badgeWidth

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" fill="none" role="img" aria-labelledby="card-title card-desc">
  <title id="card-title">${escapeXml(title)}</title>
  <desc id="card-desc">${escapeXml(description)}</desc>
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${bgFrom}"/>
      <stop offset="1" stop-color="${bgTo}"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${a0}"/>
      <stop offset="0.55" stop-color="${a1}"/>
      <stop offset="1" stop-color="${a2}"/>
    </linearGradient>
    <linearGradient id="border" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${a0}"/>
      <stop offset="0.5" stop-color="${a1}" stop-opacity="0.35"/>
      <stop offset="1" stop-color="${a2}"/>
    </linearGradient>
    <radialGradient id="glow-a">
      <stop offset="0" stop-color="${a0}" stop-opacity="${theme.glowOpacity}"/>
      <stop offset="1" stop-color="${a0}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-b">
      <stop offset="0" stop-color="${a2}" stop-opacity="${theme.glowOpacity}"/>
      <stop offset="1" stop-color="${a2}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="card-clip">
      <rect width="${WIDTH}" height="${height}" rx="18"/>
    </clipPath>${defs}
  </defs>
  <style>${styles(theme)}
  </style>
  <g clip-path="url(#card-clip)">
    <rect width="${WIDTH}" height="${height}" fill="url(#bg)"/>
    <circle cx="${WIDTH - 30}" cy="-20" r="180" fill="url(#glow-a)"/>
    <circle cx="10" cy="${height + 30}" r="200" fill="url(#glow-b)"/>
  </g>
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="17.5" stroke="url(#border)" stroke-opacity="${theme.borderOpacity}"/>
  <g class="fade">
    <rect x="${PAD + 1}" y="27" width="9" height="9" rx="2" transform="rotate(45 ${PAD + 5.5} 31.5)" fill="url(#accent)"/>
    <text x="${PAD + 18}" y="37" class="title" fill="url(#accent)">${escapeXml(title)}</text>
    <rect x="${badgeX}" y="20" width="${badgeWidth}" height="22" rx="11" fill="${theme.tileFill}" fill-opacity="${theme.tileFillOpacity * 2}" stroke="url(#border)" stroke-opacity="0.6"/>
    <text x="${badgeX + badgeWidth / 2}" y="35" text-anchor="middle" class="badge">${escapeXml(badge)}</text>
  </g>
${body}
</svg>
`
}

/** A left-to-right gradient in one color, for bar fills. */
export function barGradient(id: string, color: string): string {
  return `
    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${color}" stop-opacity="0.65"/>
      <stop offset="1" stop-color="${color}"/>
    </linearGradient>`
}

export interface BarOptions {
  x: number
  y: number
  width: number
  height?: number
  /** 0–1 */
  fraction: number
  fill: string
  theme: Theme
  delay?: number
}

/** A rounded track with a fill that grows in from the left. */
export function progressBar({ x, y, width, height = 8, fraction, fill, theme, delay = 0 }: BarOptions): string {
  const radius = height / 2
  const track = `<rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${height}" rx="${radius}" fill="${theme.track}" fill-opacity="${theme.trackOpacity}"/>`
  if (!(fraction > 0)) return track
  const fillWidth = Math.max(height, width * Math.min(1, fraction))
  return `${track}
    <rect class="grow"${delayStyle(delay)} x="${n(x)}" y="${n(y)}" width="${n(fillWidth)}" height="${height}" rx="${radius}" fill="${fill}"/>`
}

export interface Segment {
  /** 0–1; segments should add up to at most 1. */
  fraction: number
  fill: string
}

/** A single rounded bar split into colored segments; the whole bar grows in from the left. */
export function stackedBar(
  id: string,
  { x, y, width, height = 10, segments, theme, delay = 0 }: Omit<BarOptions, 'fraction' | 'fill'> & { segments: Segment[] },
): { defs: string; body: string } {
  const defs = `
    <clipPath id="${id}">
      <rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${height}" rx="${height / 2}"/>
    </clipPath>`
  const gap = 2
  let offset = x
  const rects = segments
    .filter((segment) => segment.fraction > 0)
    .map((segment, index, all) => {
      const isLast = index === all.length - 1
      const segmentWidth = width * segment.fraction
      const drawn = isLast ? Math.max(0, x + width - offset) : Math.max(0, segmentWidth - gap)
      const rect = `<rect x="${n(offset)}" y="${n(y)}" width="${n(drawn)}" height="${height}" fill="${segment.fill}"/>`
      offset += segmentWidth
      return rect
    })
    .join('\n      ')

  const body = `
  <rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${height}" rx="${height / 2}" fill="${theme.track}" fill-opacity="${theme.trackOpacity}"/>
  <g clip-path="url(#${id})">
    <g class="grow"${delayStyle(delay)}>
      ${rects}
    </g>
  </g>`
  return { defs, body }
}

export interface DonutOptions {
  cx: number
  cy: number
  radius: number
  strokeWidth: number
  segments: Segment[]
  theme: Theme
  delay?: number
}

/** A ring chart; each segment draws in clockwise from 12 o'clock, one after another. */
export function donut({ cx, cy, radius, strokeWidth, segments, theme, delay = 0 }: DonutOptions): string {
  const circumference = 2 * Math.PI * radius
  const visible = segments.filter((segment) => segment.fraction > 0)
  const gap = visible.length > 1 ? 2.5 : 0
  let offset = 0

  const arcs = visible.map((segment, index) => {
    const length = circumference * segment.fraction
    const dash = Math.max(0.01, length - gap)
    const arc = `<circle class="seg"${delayStyle(delay + index * 140)} cx="${n(cx)}" cy="${n(cy)}" r="${n(radius)}" stroke="${segment.fill}" stroke-width="${strokeWidth}" stroke-dasharray="${n(dash)} ${n(circumference - dash)}" stroke-dashoffset="${n(-offset)}" transform="rotate(-90 ${n(cx)} ${n(cy)})"/>`
    offset += length
    return arc
  })

  return `
  <circle cx="${n(cx)}" cy="${n(cy)}" r="${n(radius)}" stroke="${theme.track}" stroke-opacity="${theme.trackOpacity}" stroke-width="${strokeWidth}"/>
  ${arcs.join('\n  ')}`
}

export interface TileOptions {
  x: number
  y: number
  width: number
  height: number
  label: string
  value: string
  /** Small text at the right of the label row. */
  note?: string
  theme: Theme
  delay?: number
}

/** A translucent "glass" tile with a small uppercase label and a bold value. */
export function statTile({ x, y, width, height, label, value, note, theme, delay = 0 }: TileOptions): string {
  const noteText = note
    ? `\n    <text x="${n(x + width - 14)}" y="${n(y + 21)}" text-anchor="end" class="meta">${escapeXml(note)}</text>`
    : ''
  return `
  <g class="fade"${delayStyle(delay)}>
    <rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${height}" rx="12" fill="${theme.tileFill}" fill-opacity="${theme.tileFillOpacity}" stroke="${theme.tileStroke}" stroke-opacity="${theme.tileStrokeOpacity}"/>
    <text x="${n(x + 14)}" y="${n(y + 21)}" class="label">${escapeXml(label.toUpperCase())}</text>${noteText}
    <text x="${n(x + 14)}" y="${n(y + 45)}" class="value">${escapeXml(value)}</text>
  </g>`
}

/** Evenly spaced tiles across the content width. */
export function tileRow(
  tiles: Omit<TileOptions, 'x' | 'y' | 'width' | 'height' | 'theme' | 'delay'>[],
  { y, height, theme, delay = 0 }: { y: number; height: number; theme: Theme; delay?: number },
): string {
  const gap = 12
  const width = (CONTENT_WIDTH - gap * (tiles.length - 1)) / tiles.length
  return tiles
    .map((tile, index) =>
      statTile({ ...tile, x: PAD + index * (width + gap), y, width, height, theme, delay: delay + index * 90 }),
    )
    .join('')
}

export function dot(cx: number, cy: number, fill: string, radius = 4.5): string {
  return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${radius}" fill="${fill}"/>`
}

/** Centered message for cards with nothing to show. */
export function emptyMessage(y: number, message: string): string {
  return `
  <text class="empty fade" x="${WIDTH / 2}" y="${y}" text-anchor="middle" style="animation-delay:150ms">${escapeXml(message)}</text>`
}

export { delayStyle }
