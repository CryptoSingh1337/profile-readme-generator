import { embeddedTextWidth, fontFaces, fontStacks } from './fonts.ts'
import type { Theme } from './theme.ts'

export const HALF_WIDTH = 480
/**
 * Clear space drawn inside every card's SVG, around the card. The README puts cards edge to edge, so
 * this is what separates them: 2 × CARD_MARGIN between any two cards, across and down.
 */
export const CARD_MARGIN = 8
/** As wide as two half cards and the gap between them, so a pair lines up with a full card. */
export const FULL_WIDTH = HALF_WIDTH * 2 + CARD_MARGIN * 2
export const PAD = 24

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

export interface TextStyle {
  size: number
  /** Default 400. */
  weight?: number
  mono?: boolean
  /** In em, as in the CSS. */
  letterSpacing?: number
  /**
   * With system fonts: the average glyph width as a share of the size. Defaults to 0.6 for monospace and
   * by weight for sans (0.52 regular up to 0.6 bold).
   */
  estimate?: number
}

const systemFactor = ({ weight = 400, mono = false, estimate }: TextStyle): number =>
  estimate ?? (mono || weight >= 700 ? 0.6 : weight >= 600 ? 0.57 : weight >= 500 ? 0.56 : 0.52)

/**
 * Width of a text run. An SVG shown as an image can't measure text, so the layout works it out here:
 * exactly from the font's advance widths when the font is embedded, or as an estimate with system fonts.
 */
export function measureText(theme: Theme, text: string, style: TextStyle): number {
  const chars = [...text].length
  if (theme.font === 'system') return chars * style.size * systemFactor(style)
  const em = embeddedTextWidth(text, { weight: style.weight ?? 400, mono: style.mono ?? false })
  return (em + chars * (style.letterSpacing ?? 0)) * style.size
}

/** Cuts text so it fits `maxWidth`, ending with an ellipsis when cut. */
export function fitText(theme: Theme, text: string, maxWidth: number, style: TextStyle): string {
  if (theme.font === 'system') return truncate(text, Math.max(1, Math.floor(maxWidth / (style.size * systemFactor(style)))))
  if (measureText(theme, text, style) <= maxWidth) return text
  const chars = [...text]
  for (let length = chars.length - 1; length > 1; length--) {
    const cut = `${chars.slice(0, length).join('').trimEnd()}…`
    if (measureText(theme, cut, style) <= maxWidth) return cut
  }
  return truncate(text, 1)
}

/** Rounds to 2 decimals so the markup stays small and diffs stay stable. */
export const n = (value: number): string => String(Math.round(value * 100) / 100)

export const delayStyle = (ms: number): string => (ms > 0 ? ` style="animation-delay:${Math.round(ms)}ms"` : '')

/** Splits text into lines that fit `maxWidth`; the last line ends in an ellipsis when text is left over. */
export function wrapText(theme: Theme, text: string, maxWidth: number, style: TextStyle, maxLines: number): string[] {
  const lines: string[] = []
  let current = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word
    if (current && measureText(theme, next, style) > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  if (lines.length > maxLines) {
    lines.length = maxLines
    lines[maxLines - 1] = `${lines[maxLines - 1]!.replace(/\s*\S*$/, '')}…`
  }
  return lines.map((line) => fitText(theme, line, maxWidth, style))
}

/** Classes set in the monospace font. A card that uses none of them doesn't embed it. */
const MONO_CLASSES = ['ttl', 'bdg', 'lbl', 'mt', 'pc', 'tm', 'empty']
const MONO_CLASS = new RegExp(`class="(?:[^"]* )?(?:${MONO_CLASSES.join('|')})(?:[ "])`)
const usesMono = (svg: string): boolean => MONO_CLASS.test(svg)

/** The .lbl class, for measuring. */
export const LABEL_TEXT: TextStyle = { size: 10.5, mono: true, letterSpacing: 0.1 }
/** The .mt class, for measuring. */
export const META_TEXT: TextStyle = { size: 11.5, mono: true }

function styles(theme: Theme, { mono }: { mono: boolean }): string {
  const { sans, mono: monoStack } = fontStacks(theme.font)
  const faces = fontFaces(theme.font, { mono })
  return `${faces ? `\n    ${faces}` : ''}
    text { font-family: ${sans}; }
    .ttl { font-family: ${monoStack}; font-size: 12px; font-weight: 600; letter-spacing: 0.12em; fill: ${theme.text}; }
    .bdg { font-family: ${monoStack}; font-size: 11px; letter-spacing: 0.08em; fill: ${theme.muted}; }
    .lbl { font-family: ${monoStack}; font-size: 10.5px; letter-spacing: 0.1em; fill: ${theme.muted}; }
    .val { font-size: 20px; font-weight: 700; letter-spacing: -0.01em; fill: ${theme.text}; }
    .nm { font-size: 13px; font-weight: 500; fill: ${theme.text}; }
    .mt { font-family: ${monoStack}; font-size: 11.5px; fill: ${theme.muted}; }
    .pc { font-family: ${monoStack}; font-size: 12px; font-weight: 600; fill: ${theme.text}; }
    .bio { font-size: 14px; fill: ${theme.text}; fill-opacity: 0.86; }
    .lead { font-size: 17px; font-weight: 600; fill: ${theme.text}; }
    .tm { font-family: ${monoStack}; font-size: 13.5px; fill: ${theme.text}; }
    .empty { font-family: ${monoStack}; font-size: 12px; letter-spacing: 0.06em; fill: ${theme.muted}; }
    /* Everything is visible by default and only animates *from* hidden ("backwards" fill), and the
       reveal covers end scaled to nothing, so viewers that don't run CSS animations show the finished card. */
    .fade { animation: fade-in 0.5s ease-out backwards; }
    .cover-x { transform-box: fill-box; transform-origin: 100% 50%; transform: scaleX(0); }
    .cover-y { transform-box: fill-box; transform-origin: 50% 0%; transform: scaleY(0); }
    .blink { animation: blink 1.1s steps(1) infinite; }
    @keyframes fade-in { from { opacity: 0; } }
    @keyframes uncover-x { from { transform: scaleX(1); } to { transform: scaleX(0); } }
    @keyframes uncover-y { from { transform: scaleY(1); } to { transform: scaleY(0); } }
    @keyframes blink { 50% { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) {
      .fade, .cover-x, .cover-y, .blink { animation: none !important; }
    }`
}

export interface FrameOptions {
  theme: Theme
  width?: number
  height: number
  /** Shown uppercase in the header. */
  title: string
  /** Short text at the top right, e.g. "last 7 days". */
  badge?: string
  /** Accessible description of the card's contents. */
  description: string
  /** Draw the header (accent square, title, badge, rule). The intro and terminal cards draw their own. */
  header?: boolean
  body: string
}

/** The shared card: a flat panel with a hairline border and a ruled monospace header. */
export function cardFrame({
  theme,
  width = HALF_WIDTH,
  height,
  title,
  badge = '',
  description,
  header = true,
  body,
}: FrameOptions): string {
  const head = header
    ? `
  <g class="fade">
    ${keySquare(PAD, 28, theme.accent, 7)}
    <text x="${PAD + 16}" y="35" class="ttl">${escapeXml(title.toUpperCase())}</text>
    <text x="${width - PAD}" y="35" text-anchor="end" class="bdg">${escapeXml(badge.toUpperCase())}</text>
    <line x1="${PAD}" y1="50.5" x2="${width - PAD}" y2="50.5" stroke="${theme.line}"/>
  </g>`
    : ''

  // The card keeps its own 0..width coordinates; the viewBox adds the clear margin around it.
  const outerWidth = width + CARD_MARGIN * 2
  const outerHeight = n(height + CARD_MARGIN * 2)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${outerWidth}" height="${outerHeight}" viewBox="${-CARD_MARGIN} ${-CARD_MARGIN} ${outerWidth} ${outerHeight}" fill="none" role="img" aria-labelledby="card-title card-desc">
  <title id="card-title">${escapeXml(title)}</title>
  <desc id="card-desc">${escapeXml(description)}</desc>
  <style>${styles(theme, { mono: header || usesMono(body) })}
  </style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${n(height - 1)}" rx="11.5" fill="${theme.background}" stroke="${theme.line}"/>${head}
${body}
</svg>
`
}

/** A small rounded square, used as a color key and as the header mark. */
export function keySquare(x: number, y: number, fill: string, size = 8, opacity = 1): string {
  const fillOpacity = opacity < 1 ? ` fill-opacity="${opacity}"` : ''
  return `<rect x="${n(x)}" y="${n(y)}" width="${size}" height="${size}" rx="1.5" fill="${fill}"${fillOpacity}/>`
}

export interface RevealOptions {
  x: number
  y: number
  width: number
  height: number
  /** How many jumps the reveal takes, e.g. one per meter segment or per typed character. */
  steps: number
  duration: number
  delay: number
  /** Must match what is underneath, so the cover is invisible. */
  fill: string
}

/**
 * Reveals what is under it from left to right in `steps` jumps: a rect in the background color that
 * shrinks away to the right. At rest it is scaled to nothing, so the content shows without animation.
 */
export function revealX({ x, y, width, height, steps, duration, delay, fill }: RevealOptions): string {
  return `<rect class="cover-x" x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="${fill}" style="animation:uncover-x ${Math.round(duration)}ms steps(${Math.max(1, steps)},end) ${Math.round(delay)}ms backwards"/>`
}

/** Like `revealX`, but uncovers from the bottom up. */
export function revealY({ x, y, width, height, steps, duration, delay, fill }: RevealOptions): string {
  return `<rect class="cover-y" x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="${fill}" style="animation:uncover-y ${Math.round(duration)}ms steps(${Math.max(1, steps)},end) ${Math.round(delay)}ms backwards"/>`
}

export const SEGMENT = 4
export const SEGMENT_GAP = 2

/** Segments that fit in `width`, and the width they really take. */
export function segmentsFor(width: number): { count: number; width: number } {
  const count = Math.max(1, Math.floor((width + SEGMENT_GAP) / (SEGMENT + SEGMENT_GAP)))
  return { count, width: count * (SEGMENT + SEGMENT_GAP) - SEGMENT_GAP }
}

export interface BlockColumnOptions {
  /** Center of the column. */
  cx: number
  /** Bottom edge. */
  base: number
  /** Width of the blocks. */
  width: number
  /** Blocks in the column, lit or not. */
  blocks: number
  /** Blocks lit from the bottom. */
  lit: number
  block?: number
  gap?: number
  color: string
  opacity?: number
  /** Opacity of the unlit blocks, as a multiple of the theme's ghost opacity. */
  track?: number
  delay?: number
  /** How long each lit block takes to appear. */
  stepMs?: number
}

/**
 * An equalizer column: a dim track of blocks with `lit` of them lit from the bottom, revealed block by
 * block. Returns the top of the lit blocks too, so a value can sit on it.
 */
export function blockColumn(
  theme: Theme,
  { cx, base, width, blocks, lit, block = SEGMENT, gap = SEGMENT_GAP, color, opacity = 1, track = 1.3, delay = 0, stepMs = 45 }: BlockColumnOptions,
): { svg: string; top: number } {
  const step = block + gap
  const dash = `stroke-width="${width}" stroke-dasharray="${block} ${gap}"`
  const top = lit > 0 ? base - lit * step + gap : base
  const trackLine = `<line x1="${n(cx)}" y1="${base}" x2="${n(cx)}" y2="${n(base - blocks * step + gap)}" stroke="${theme.text}" stroke-opacity="${n(theme.ghost * track)}" ${dash}/>`
  const bar =
    lit > 0
      ? `<line x1="${n(cx)}" y1="${base}" x2="${n(cx)}" y2="${n(top)}" stroke="${color}"${opacity === 1 ? '' : ` stroke-opacity="${n(opacity)}"`} ${dash}/>${revealY({ x: cx - width / 2 - 0.5, y: top - 0.5, width: width + 1, height: base - top + 1, steps: lit, duration: lit * stepMs, delay, fill: theme.background })}`
      : ''
  return { svg: trackLine + bar, top }
}

export interface MeterOptions {
  x: number
  /** Top edge. */
  y: number
  width: number
  height: number
  /** 0–1 */
  fraction: number
  color: string
  opacity?: number
  /** Opacity of the unlit segments, as a multiple of the theme's ghost opacity. */
  track?: number
  theme: Theme
  delay?: number
}

/** A row of 4px segments with 2px gaps: a dim track, then lit segments that switch on one by one. */
export function segmentedMeter({
  x,
  y,
  width,
  height,
  fraction,
  color,
  opacity = 1,
  track = 1.4,
  theme,
  delay = 0,
}: MeterOptions): string {
  const { count, width: trackWidth } = segmentsFor(width)
  const lit = fraction > 0 ? Math.min(count, Math.max(1, Math.round(fraction * count))) : 0
  const cy = y + height / 2
  const dash = `stroke-width="${height}" stroke-dasharray="${SEGMENT} ${SEGMENT_GAP}"`
  let svg = `<line x1="${n(x)}" y1="${n(cy)}" x2="${n(x + trackWidth)}" y2="${n(cy)}" stroke="${theme.text}" stroke-opacity="${n(theme.ghost * track)}" ${dash}/>`
  if (lit > 0) {
    const litWidth = lit * (SEGMENT + SEGMENT_GAP) - SEGMENT_GAP
    const strokeOpacity = opacity < 1 ? ` stroke-opacity="${opacity}"` : ''
    svg += `<line x1="${n(x)}" y1="${n(cy)}" x2="${n(x + litWidth)}" y2="${n(cy)}" stroke="${color}"${strokeOpacity} ${dash}/>`
    svg += revealX({
      x: x - 0.5,
      y: y - 1,
      width: litWidth + 1,
      height: height + 2,
      steps: lit,
      duration: Math.min(900, lit * 24),
      delay,
      fill: theme.background,
    })
  }
  return svg
}

export interface Cell {
  label: string
  value: string
  /** Small text at the right of the label. */
  note?: string
}

export const CELLS_HEIGHT = 62

/** A ruled row of label/value pairs split by hairlines, like a datasheet. */
export function cells(
  theme: Theme,
  items: Cell[],
  { y, x = PAD, width = HALF_WIDTH - PAD * 2, delay = 0 }: { y: number; x?: number; width?: number; delay?: number },
): string {
  const cellWidth = width / items.length
  let svg = `<line x1="${n(x)}" y1="${n(y + 0.5)}" x2="${n(x + width)}" y2="${n(y + 0.5)}" stroke="${theme.line}"/>`
  items.forEach((cell, index) => {
    const left = x + index * cellWidth
    const textX = index > 0 ? left + 16 : left
    const rightX = index < items.length - 1 ? left + cellWidth - 16 : left + cellWidth
    if (index > 0) {
      svg += `<line x1="${n(left + 0.5)}" y1="${n(y + 12)}" x2="${n(left + 0.5)}" y2="${n(y + CELLS_HEIGHT)}" stroke="${theme.line}"/>`
    }
    const note = cell.note
      ? `<text x="${n(rightX)}" y="${n(y + 28)}" text-anchor="end" class="mt">${escapeXml(cell.note.toUpperCase())}</text>`
      : ''
    svg += `<g class="fade"${delayStyle(delay + index * 90)}><text x="${n(textX)}" y="${n(y + 28)}" class="lbl">${escapeXml(cell.label.toUpperCase())}</text>${note}<text x="${n(textX)}" y="${n(y + 55)}" class="val">${escapeXml(cell.value)}</text></g>`
  })
  return svg
}

export const TAG_HEIGHT = 28

/** Tag labels: the .nm class at 12.5px. */
const TAG_TEXT: TextStyle = { size: 12.5, weight: 500, estimate: 0.56 }

export const tagWidth = (theme: Theme, label: string): number => Math.ceil(measureText(theme, label, TAG_TEXT) + 32)

/** A small chip: panel fill, hairline, a color key and a label. */
export function tag(theme: Theme, x: number, y: number, label: string, color: string, height = TAG_HEIGHT): string {
  return `<rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${tagWidth(theme, label) - 1}" height="${height - 1}" rx="6" fill="${theme.panel}" stroke="${theme.line}"/>${keySquare(x + 11, y + height / 2 - 3, color, 6)}<text x="${n(x + 23)}" y="${n(y + height / 2 + 4.3)}" class="nm" style="font-size:12.5px">${escapeXml(label)}</text>`
}

/**
 * Lays tags out left to right from `x`, wrapping before `maxX`; tags past `maxRows` rows are left out.
 * Returns the markup and the y of the last row.
 */
export function tagFlow(
  theme: Theme,
  tags: { label: string; color: string }[],
  {
    x,
    y,
    maxX,
    gap = 8,
    delay = 0,
    step = 25,
    maxRows = Infinity,
  }: { x: number; y: number; maxX: number; gap?: number; delay?: number; step?: number; maxRows?: number },
): { svg: string; lastRowY: number } {
  let svg = ''
  let cx = x
  let cy = y
  let rows = 1
  for (const [index, { label, color }] of tags.entries()) {
    const text = fitText(theme, label, maxX - x - 32, TAG_TEXT)
    const width = tagWidth(theme, text)
    if (cx + width > maxX && cx > x) {
      if (++rows > maxRows) break
      cx = x
      cy += TAG_HEIGHT + gap
    }
    svg += `<g class="fade"${delayStyle(delay + index * step)}>${tag(theme, cx, cy, text, color)}</g>`
    cx += width + gap
  }
  return { svg, lastRowY: cy }
}

/** Height of a card with nothing to show, unless the card beside it is taller. */
export const EMPTY_HEIGHT = 140

/** A card with nothing to show: the usual header and a message centered under it. */
export function emptyCard({
  theme,
  width = HALF_WIDTH,
  height = EMPTY_HEIGHT,
  title,
  badge,
  message,
  description = `${message}.`,
}: {
  theme: Theme
  width?: number
  height?: number
  title: string
  badge: string
  message: string
  description?: string
}): string {
  return cardFrame({
    theme,
    width,
    height,
    title,
    badge,
    description,
    body: `
  <text class="empty fade" x="${width / 2}" y="${n((height + 52) / 2 + 4)}" text-anchor="middle"${delayStyle(150)}>${escapeXml(message.toUpperCase())}</text>`,
  })
}
