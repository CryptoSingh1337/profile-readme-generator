import type { Profile } from '../profile.ts'
import { ghostPattern, ledPanel, panelFrame, panelGrid, type LedPanelOptions } from '../svg/dotmatrix.ts'
import { cardFrame, delayStyle, escapeXml, fitText, FULL_WIDTH, measureText, n, revealX, TAG_HEIGHT, tagFlow, wrapText } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'

const TEXT_X = 40
const TEXT_MAX_X = 680
const LOGO_X = 716
const LOGO_WIDTH = 220
const MIN_HEIGHT = 232

/**
 * The GitHub avatar inside the LED panel: a clean circle with an accent ring (`photo`), or the photo
 * in greyscale, showing only through the LED dots (`dots`). Unlit dots fill the rest of the panel.
 */
function avatarPanel(theme: Theme, avatar: string, mode: 'photo' | 'dots', box: LedPanelOptions): string {
  const pitch = box.pitch
  const grid = panelGrid(box)
  const gridWidth = grid.columns * pitch
  const gridHeight = grid.rows * pitch
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const radius = Math.min(box.width, box.height) / 2 - 22
  const image = `<image href="${avatar}" x="${n(cx - radius)}" y="${n(cy - radius)}" width="${n(radius * 2)}" height="${n(radius * 2)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatar-clip)"`

  const defs = `<defs>
    <clipPath id="avatar-clip"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(radius)}"/></clipPath>
    <mask id="avatar-outside"><rect x="${n(grid.left)}" y="${n(grid.top)}" width="${n(gridWidth)}" height="${n(gridHeight)}" fill="#fff"/><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(radius + (mode === 'dots' ? 0 : 7))}" fill="#000"/></mask>${
      mode === 'dots'
        ? `
    <pattern id="avatar-holes" x="${n(grid.left)}" y="${n(grid.top)}" width="${n(pitch)}" height="${n(pitch)}" patternUnits="userSpaceOnUse"><circle cx="${n(pitch / 2)}" cy="${n(pitch / 2)}" r="${n(pitch * 0.44)}" fill="#fff"/></pattern>
    <mask id="avatar-dots"><rect x="${n(grid.left)}" y="${n(grid.top)}" width="${n(gridWidth)}" height="${n(gridHeight)}" fill="url(#avatar-holes)"/></mask>
    <filter id="avatar-grey"><feColorMatrix type="saturate" values="0"/></filter>`
        : ''
    }
  </defs>`

  const photo =
    mode === 'dots'
      ? `<g mask="url(#avatar-dots)">${image} filter="url(#avatar-grey)"/></g>`
      : `${image}/><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(radius + 3.5)}" stroke="${theme.accent}" stroke-width="1.5"/>`

  return `${panelFrame(theme, box)}${ghostPattern('avatar-ghost', theme, grid.left, grid.top, pitch, pitch * 0.36)}${defs}<rect x="${n(grid.left)}" y="${n(grid.top)}" width="${n(gridWidth)}" height="${n(gridHeight)}" fill="url(#avatar-ghost)" mask="url(#avatar-outside)"/>${photo}${revealX({ x: grid.left, y: grid.top, width: gridWidth, height: gridHeight, steps: grid.columns, duration: grid.columns * 28, delay: box.delay ?? 0, fill: theme.panel })}`
}

/** "Hi, I'm Ada. Engineer in London.": the intro in a sentence, for its description and alt text. */
export function introGreeting(profile: Profile): string {
  const about = [profile.role, profile.location && `in ${profile.location}`].filter(Boolean).join(' ')
  return `Hi, I'm ${profile.name}.${about ? ` ${about}.` : ''}`
}

/**
 * The hero card: "Hi, I'm …", role and location, an optional tagline and bio, highlight tags, and a
 * logo panel on the right with the initials in LED dots or the GitHub avatar.
 * `avatar` is a data URI; without one, the panel shows the initials.
 */
export function renderIntro(profile: Profile, theme: Theme, avatar: string | null): string {
  // The name is as large as fits, up to 50px.
  const nameWidth = measureText(theme, profile.name, { size: 1, weight: 800, letterSpacing: -0.025, estimate: 0.62 })
  const nameSize = Math.min(50, (TEXT_MAX_X - TEXT_X) / nameWidth)
  let body = `
  <g class="fade"${delayStyle(60)}>
    <text x="${TEXT_X}" y="72" class="lbl">HI, I’M</text>
    <text x="${TEXT_X - 2}" y="124" style="font-size:${n(nameSize)}px;font-weight:800;letter-spacing:-0.025em;fill:${theme.text}">${escapeXml(profile.name)}</text>
  </g>`

  let y = 124
  let details = ''
  const roleLine = [profile.role, profile.location].filter(Boolean)
  if (roleLine.length > 0) {
    y = 156
    const [first, second] = roleLine
    details += `<text x="${TEXT_X}" y="${y}" class="lead">${escapeXml(first!)}${second ? `<tspan style="fill:${theme.muted};font-weight:500"> · ${escapeXml(second)}</tspan>` : ''}</text>`
  }
  if (profile.tagline) {
    y += 32
    details += `<text x="${TEXT_X}" y="${y}" class="mt" style="font-size:12px">${escapeXml(fitText(theme, profile.tagline, TEXT_MAX_X - TEXT_X, { size: 12, mono: true }))}</text>`
  }
  if (profile.bio) {
    const lines = wrapText(theme, profile.bio, TEXT_MAX_X - TEXT_X, { size: 14.5 }, 3)
    y += profile.tagline ? 28 : 32
    details += lines.map((line, index) => `<text x="${TEXT_X}" y="${y + index * 21}" class="bio" style="font-size:14.5px">${escapeXml(line)}</text>`).join('')
    y += (lines.length - 1) * 21
  }
  body += `
  <g class="fade"${delayStyle(180)}>${details}</g>`

  let bottom = y + 6
  if (profile.highlights.length > 0) {
    const flow = tagFlow(
      theme,
      profile.highlights.map((label) => ({ label, color: theme.accent })),
      { x: TEXT_X, y: y + 20, maxX: TEXT_MAX_X, delay: 300, step: 80 },
    )
    body += `\n  ${flow.svg}`
    bottom = flow.lastRowY + TAG_HEIGHT
  }

  const height = Math.max(MIN_HEIGHT, Math.ceil(bottom + 30))
  const box = { x: LOGO_X, y: 24, width: LOGO_WIDTH, height: height - 48, delay: 250 }
  body += `\n  ${
    profile.logo !== 'initials' && avatar
      ? avatarPanel(theme, avatar, profile.logo, { ...box, pitch: 9 })
      : ledPanel(theme, profile.initials, { ...box, pitch: 7 })
  }`

  return cardFrame({
    theme,
    width: FULL_WIDTH,
    height,
    header: false,
    title: profile.name,
    description: `${introGreeting(profile)}${profile.bio ? ` ${profile.bio}` : ''}`,
    body,
  })
}
