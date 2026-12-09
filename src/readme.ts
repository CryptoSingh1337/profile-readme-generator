import { ai } from './cards/ai.ts'
import { prepareCommitCard } from './cards/commits.ts'
import { renderContributions } from './cards/contributions.ts'
import { describeCurrently, renderCurrently } from './cards/currently.ts'
import { renderDaily } from './cards/daily.ts'
import { editors } from './cards/editors.ts'
import { introGreeting, renderIntro } from './cards/intro.ts'
import { languages, prepareLanguages } from './cards/languages.ts'
import { LINK_SVG_HEIGHT, renderLink } from './cards/link.ts'
import { overview } from './cards/overview.ts'
import { PROJECT_HEIGHT, renderProject } from './cards/project.ts'
import { renderStack } from './cards/stack.ts'
import { renderTerminal, type TokenValues } from './cards/terminal.ts'
import { topShares, type CardInput, type GitHubInput, type HalfCard, type PreparedCard } from './cards/types.ts'
import { formatDuration, formatHours, formatLongDate, formatMonthYear } from './format.ts'
import { expandLayout, type Profile } from './profile.ts'
import { escapeXml } from './svg/primitives.ts'
import { makeTheme, THEME_NAMES, type Theme, type ThemeName } from './svg/theme.ts'

export const PROJECT_URL = 'https://github.com/CryptoSingh1337/profile-readme-generator'

export interface RenderContext {
  profile: Profile
  /** WakaTime data. Needed when the layout has WakaTime cards or the terminal uses tokens. */
  waka?: CardInput
  /** GitHub activity. Needed when the layout has GitHub cards. */
  github?: GitHubInput
  /** The GitHub avatar as a data URI, for the photo logos. */
  avatar: string | null
  now: Date
}

export interface CardImage {
  /** File name without the theme, e.g. "intro" for intro-light.svg and intro-dark.svg. */
  name: string
  alt: string
  /** Size attribute of the <img>, e.g. width="100%". */
  size: string
  href?: string
  svg: Record<ThemeName, string>
}

export type Block =
  | { kind: 'full'; image: CardImage }
  /**
   * A centered row: a pair of half cards, written edge to edge, or the link buttons, which are
   * `spaced` so there is a gap between them and they can wrap onto more lines.
   */
  | { kind: 'row'; images: CardImage[]; spaced: boolean }
  | { kind: 'markdown'; text: string }
  | { kind: 'footer'; html: string }

/** A half-width card waiting to be paired with the next one. */
interface HalfSpec extends PreparedCard {
  name: string
  alt: string
  href?: string
}

const WAKA_HALF_CARDS: Record<'overview' | 'ai' | 'languages' | 'editors', { card: HalfCard; alt: string }> = {
  overview: { card: overview, alt: 'Coding activity: total coding time, this week, daily average and best day' },
  ai: { card: ai, alt: 'AI-assisted coding: lines written by AI and by hand, sessions, prompts and models' },
  languages: { card: languages, alt: 'Languages used in the last 7 days' },
  editors: { card: editors, alt: 'Editors and operating systems used in the last 7 days' },
}

/** Sections drawn as half cards, two to a row. Anything else ends the row being filled. */
const HALF_SECTIONS: ReadonlySet<string> = new Set([...Object.keys(WAKA_HALF_CARDS), 'commit-clock', 'commit-days'])

const FULL_SIZE = 'width="100%"'
/** A hair under half, so rounding can never make a pair wider than the page and wrap the second card. */
const HALF_SIZE = 'width="49.95%"'

/** Escapes text for a double-quoted HTML attribute. Apostrophes stay readable. */
const attr = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** Values for the terminal's `{token}` placeholders. */
export function tokenValues(waka: CardInput, profile: Profile): TokenValues {
  const { allTime, stats } = waka
  return {
    total_hours: formatHours(allTime.total_seconds),
    since: formatMonthYear(allTime.range?.start_date ?? ''),
    week_total: formatDuration(stats.total_seconds),
    daily_average: formatDuration(stats.daily_average),
    top_language: prepareLanguages(stats.languages, profile.wakatime.excludeLanguages, 1)[0]?.name ?? 'nothing yet',
    top_editor: topShares(stats.editors, 1, 'Other')[0]?.name ?? 'nothing yet',
  }
}

/** Turns the profile's layout into README blocks, rendering every card in both themes. */
export function buildBlocks(context: RenderContext): { blocks: Block[]; warnings: string[] } {
  const { profile, waka, github, avatar, now } = context
  const blocks: Block[] = []
  const warnings: string[] = []
  let pending: HalfSpec[] = []

  const themes = THEME_NAMES.map((name) => [name, makeTheme(name, profile.accent, profile.font)] as const)
  const bothThemes = (render: (theme: Theme) => string): Record<ThemeName, string> =>
    Object.fromEntries(themes.map(([name, theme]) => [name, render(theme)])) as Record<ThemeName, string>

  const skip = (section: string, reason: string) => {
    if (!profile.layoutIsDefault) warnings.push(`Skipped "${section}" in layout: ${reason}.`)
  }
  const needWaka = (section: string): CardInput => {
    if (!waka) throw new Error(`The ${section} card needs WakaTime data, but none was loaded.`)
    return waka
  }
  const needGitHub = (section: string): GitHubInput => {
    if (!github) throw new Error(`The ${section} card needs GitHub data, but none was loaded.`)
    return github
  }
  const full = (name: string, alt: string, render: (theme: Theme) => string, href?: string) =>
    blocks.push({ kind: 'full', image: { name, alt, size: FULL_SIZE, ...(href ? { href } : {}), svg: bothThemes(render) } })

  // Pairs up half cards; both cards in a pair get the taller one's natural height.
  const flush = () => {
    for (let index = 0; index < pending.length; index += 2) {
      const pair = pending.slice(index, index + 2)
      const height = Math.max(...pair.map((spec) => spec.naturalHeight))
      blocks.push({
        kind: 'row',
        images: pair.map((spec) => ({
          name: spec.name,
          alt: spec.alt,
          size: HALF_SIZE,
          ...(spec.href ? { href: spec.href } : {}),
          svg: bothThemes((theme) => spec.render(theme, height)),
        })),
        spaced: false,
      })
    }
    pending = []
  }

  for (const item of expandLayout(profile)) {
    if (typeof item === 'object' || !HALF_SECTIONS.has(item)) flush()
    if (typeof item === 'object') {
      blocks.push({ kind: 'markdown', text: item.markdown })
      continue
    }

    switch (item) {
      case 'overview':
      case 'ai':
      case 'languages':
      case 'editors': {
        const { card, alt } = WAKA_HALF_CARDS[item]
        pending.push({ name: item, alt, ...card.prepare(needWaka(item), profile.wakatime) })
        break
      }

      case 'commit-clock':
      case 'commit-days': {
        const { commits, timeZone } = needGitHub(item)
        const alt =
          item === 'commit-clock'
            ? `Commit clock: when in the day I commit, over the last 12 months (${timeZone} time)`
            : 'Commit days: commits per weekday over the last 12 months'
        pending.push({ name: item, alt, ...prepareCommitCard(item, commits) })
        break
      }

      case 'contributions': {
        const { calendar } = needGitHub(item)
        const href = profile.github ? `https://github.com/${profile.github}` : undefined
        full('contributions', 'GitHub contributions over the last 12 months', (theme) => renderContributions(calendar, theme), href)
        break
      }

      case 'intro':
        full('intro', introGreeting(profile), (theme) => renderIntro(profile, theme, avatar), profile.url)
        break

      case 'links': {
        if (profile.links.length === 0) {
          skip('links', 'profile.json has no links')
          break
        }
        const seen = new Map<string, number>()
        blocks.push({
          kind: 'row',
          images: profile.links.map((link, index) => {
            const count = (seen.get(link.type) ?? 0) + 1
            seen.set(link.type, count)
            return {
              name: count === 1 ? `link-${link.type}` : `link-${link.type}-${count}`,
              alt: link.sublabel ? `${link.label} ${link.sublabel}` : link.label,
              size: `height="${LINK_SVG_HEIGHT}"`,
              href: link.url,
              svg: bothThemes((theme) => renderLink(link, theme, index * 80)),
            }
          }),
          spaced: true,
        })
        break
      }

      case 'daily': {
        const { summaries = [], stats } = needWaka(item)
        const totals = { total: stats.total_seconds, dailyAverage: stats.daily_average }
        full('daily', 'Coding time per day over the last 7 days', (theme) => renderDaily(summaries, theme, totals))
        break
      }

      case 'terminal': {
        const terminal = profile.terminal
        if (!terminal) {
          skip('terminal', 'profile.json has no terminal')
          break
        }
        const tokens = waka ? tokenValues(waka, profile) : {}
        const alt = `Terminal: ${terminal.commands.map((command) => `$ ${command.command}`).join(', ')}`
        full('terminal', alt, (theme) => renderTerminal(terminal, theme, tokens))
        break
      }

      case 'currently':
        if (profile.currently.length === 0) {
          skip('currently', 'profile.json has no currently entries')
          break
        }
        full('currently', describeCurrently(profile.currently), (theme) => renderCurrently(profile.currently, theme))
        break

      case 'stack':
        if (profile.stack.length === 0) {
          skip('stack', 'profile.json has no stack')
          break
        }
        full('stack', `Tech stack: ${profile.stack.flatMap(({ items }) => items).join(', ')}`, (theme) => renderStack(profile.stack, theme))
        break

      case 'projects':
        if (profile.projects.length === 0) {
          skip('projects', 'profile.json has no projects')
          break
        }
        profile.projects.forEach((project, index) =>
          pending.push({
            name: `project-${index + 1}`,
            alt: `${project.name}${project.description ? `: ${project.description}` : ''}`,
            ...(project.url ? { href: project.url } : {}),
            naturalHeight: PROJECT_HEIGHT,
            render: (theme) => renderProject(project, theme),
          }),
        )
        // Projects pair up among themselves.
        flush()
        break

      case 'footer': {
        const sources = [waka && '<a href="https://wakatime.com">WakaTime</a>', github && '<a href="https://github.com">GitHub</a>'].filter(Boolean)
        const stats = sources.length > 0 ? ` · stats from ${sources.join(' and ')}, updated ${formatLongDate(now)}` : ''
        blocks.push({
          kind: 'footer',
          html: `Generated by <a href="${PROJECT_URL}">profile-readme-generator</a> from profile.json${stats}`,
        })
        break
      }
    }
  }
  flush()
  return { blocks, warnings }
}

/** Every SVG file the blocks use, as file name → content. */
export function cardFiles(blocks: Block[]): Map<string, string> {
  const files = new Map<string, string>()
  for (const block of blocks) {
    const images = block.kind === 'full' ? [block.image] : block.kind === 'row' ? block.images : []
    for (const image of images) {
      for (const theme of THEME_NAMES) files.set(`${image.name}-${theme}.svg`, image.svg[theme])
    }
  }
  return files
}

const cardPath = (cardsHref: string, image: CardImage, theme: ThemeName) =>
  `${cardsHref ? `${cardsHref}/` : ''}${encodeURIComponent(`${image.name}-${theme}.svg`)}`

/**
 * One card's <img>, linked where set, on one line: whitespace inside a link renders as an underlined
 * space beside the card. align="top" stops the line from leaving room for text descenders under it.
 */
function cardHtml(image: CardImage, src: string, wrap: (img: string) => string = (img) => img): string {
  const img = wrap(`<img alt="${attr(image.alt)}" src="${attr(src)}" ${image.size} align="top">`)
  return image.href ? `<a href="${attr(image.href)}">${img}</a>` : img
}

/**
 * The HTML of a card block, shared by the README and the preview. Each block is a <div>, which GitHub
 * gives no margin, so the only space between cards is the clear margin inside their SVGs and every gap
 * is the same. A pair of half cards is joined by an empty comment, because any whitespace between them
 * would add a gap and push the second card onto its own line.
 */
function blockHtml(block: Extract<Block, { kind: 'full' | 'row' }>, card: (image: CardImage) => string): string {
  if (block.kind === 'full') return `<div>\n  ${card(block.image)}\n</div>`
  return `<div align="center">\n  ${block.images.map(card).join(block.spaced ? '\n  ' : '<!--\n  -->')}\n</div>`
}

const footerHtml = (html: string) => `<p align="center"><sub>${html}</sub></p>`

/**
 * The README. Cards are <picture> elements that switch to the dark SVG in GitHub's dark mode.
 * `cardsHref` is the cards folder relative to the README, e.g. "profile-cards".
 */
export function toMarkdown(blocks: Block[], cardsHref: string): string {
  const picture = (image: CardImage) =>
    cardHtml(
      image,
      cardPath(cardsHref, image, 'light'),
      (img) => `<picture><source media="(prefers-color-scheme: dark)" srcset="${attr(cardPath(cardsHref, image, 'dark'))}">${img}</picture>`,
    )
  const parts = ['<!-- Generated by profile-readme-generator from profile.json. Edit that file, not this one. -->']
  for (const block of blocks) {
    if (block.kind === 'markdown') parts.push(block.text)
    else if (block.kind === 'footer') parts.push(footerHtml(block.html))
    else parts.push(blockHtml(block, picture))
  }
  return `${parts.join('\n\n')}\n`
}

/**
 * A local page that shows the README as it looks on GitHub in light and dark mode, side by side.
 * Markdown blocks are shown as plain text because there is no markdown renderer here.
 */
export function toPreviewHtml(blocks: Block[], cardsHref: string): string {
  const readme = (theme: ThemeName) =>
    blocks
      .map((block) => {
        if (block.kind === 'markdown') return `<pre class="md">${escapeXml(block.text)}</pre>`
        if (block.kind === 'footer') return footerHtml(block.html)
        return blockHtml(block, (image) => cardHtml(image, cardPath(cardsHref, image, theme)))
      })
      .join('\n')

  const column = (theme: ThemeName, background: string, ink: string, border: string) => `
    <section style="background:${background};color:${ink}">
      <h2>${theme}</h2>
      <div class="readme" style="border-color:${border}">
      ${readme(theme)}
      </div>
    </section>`

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Profile README preview</title>
  <style>
    body { margin: 0; font: 14px/1.5 -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; display: flex; flex-wrap: wrap; }
    section { flex: 1 1 840px; padding: 24px; }
    h2 { margin: 0 0 12px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.6; }
    /* The README box on a GitHub profile, with the markdown styles that affect the layout. */
    .readme { max-width: 846px; margin: 0 auto; border: 1px solid; border-radius: 6px; padding: 24px; font-size: 16px; line-height: 1.5; }
    .readme p { margin: 0 0 16px; }
    .readme img { max-width: 100%; box-sizing: content-box; }
    .readme a { color: inherit; }
    .readme sub { opacity: 0.7; }
    .md { white-space: pre-wrap; font-size: 12px; opacity: 0.8; border: 1px dashed; padding: 8px; border-radius: 6px; }
  </style>
</head>
<body>${column('light', '#ffffff', '#1f2328', '#d1d9e0')}${column('dark', '#0d1117', '#f0f6fc', '#3d444d')}
</body>
</html>
`
}
