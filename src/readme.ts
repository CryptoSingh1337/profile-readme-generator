import { ai } from './cards/ai.ts'
import { commitCardHeight, renderCommitClock, renderCommitDays } from './cards/commits.ts'
import { renderContributions } from './cards/contributions.ts'
import { renderCurrently } from './cards/currently.ts'
import { renderDaily } from './cards/daily.ts'
import { editors } from './cards/editors.ts'
import { renderIntro } from './cards/intro.ts'
import { languages, prepareLanguages } from './cards/languages.ts'
import { LINK_HEIGHT, renderLink } from './cards/link.ts'
import { overview } from './cards/overview.ts'
import { PROJECT_HEIGHT, renderProject } from './cards/project.ts'
import { renderStack } from './cards/stack.ts'
import { renderTerminal, type TokenValues } from './cards/terminal.ts'
import { topShares, type CardInput, type HalfCard } from './cards/types.ts'
import { formatDuration, formatHours, formatLongDate, formatMonthYear } from './format.ts'
import type { GitHubInput } from './generate.ts'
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
  /** A centered row: a pair of half cards, or the link buttons. */
  | { kind: 'row'; images: CardImage[] }
  | { kind: 'markdown'; text: string }
  | { kind: 'footer'; html: string }

/** A half-width card waiting to be paired with the next one. */
interface HalfSpec {
  name: string
  alt: string
  href?: string
  naturalHeight: number
  render(theme: Theme, height: number): string
}

const WAKA_HALF_CARDS: Record<'overview' | 'ai' | 'languages' | 'editors', { card: HalfCard; alt: string }> = {
  overview: { card: overview, alt: 'Coding activity: total coding time, this week, daily average and best day' },
  ai: { card: ai, alt: 'AI-assisted coding: lines written by AI and by hand, sessions, prompts and models' },
  languages: { card: languages, alt: 'Languages used in the last 7 days' },
  editors: { card: editors, alt: 'Editors and operating systems used in the last 7 days' },
}

/** Escapes text for a double-quoted HTML attribute. Apostrophes stay readable. */
const attr = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

const bothThemes = (profile: Profile, render: (theme: Theme) => string): Record<ThemeName, string> =>
  Object.fromEntries(THEME_NAMES.map((name) => [name, render(makeTheme(name, profile.accent, profile.font))])) as Record<ThemeName, string>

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
          size: 'width="49%"',
          ...(spec.href ? { href: spec.href } : {}),
          svg: bothThemes(profile, (theme) => spec.render(theme, height)),
        })),
      })
    }
    pending = []
  }

  for (const item of expandLayout(profile)) {
    if (typeof item === 'object') {
      flush()
      blocks.push({ kind: 'markdown', text: item.markdown })
      continue
    }

    switch (item) {
      case 'overview':
      case 'ai':
      case 'languages':
      case 'editors': {
        const input = needWaka(item)
        const { card, alt } = WAKA_HALF_CARDS[item]
        pending.push({
          name: item,
          alt,
          naturalHeight: card.naturalHeight(input, profile.wakatime),
          render: (theme, height) => card.render(input, theme, profile.wakatime, height),
        })
        break
      }

      case 'commit-clock':
      case 'commit-days': {
        const { commits, timeZone } = needGitHub(item)
        const clock = item === 'commit-clock'
        pending.push({
          name: item,
          alt: clock
            ? `Commit clock: when in the day I commit, over the last 12 months (${timeZone} time)`
            : 'Commit days: commits per weekday over the last 12 months',
          naturalHeight: commitCardHeight(commits),
          render: (theme, height) => (clock ? renderCommitClock(commits, theme, height) : renderCommitDays(commits, theme, height)),
        })
        break
      }

      case 'contributions': {
        flush()
        const { calendar } = needGitHub(item)
        blocks.push({
          kind: 'full',
          image: {
            name: 'contributions',
            alt: 'GitHub contributions over the last 12 months',
            size: 'width="100%"',
            ...(profile.github ? { href: `https://github.com/${profile.github}` } : {}),
            svg: bothThemes(profile, (theme) => renderContributions(calendar, theme)),
          },
        })
        break
      }

      case 'intro': {
        flush()
        const about = [profile.role, profile.location && `in ${profile.location}`].filter(Boolean).join(' ')
        blocks.push({
          kind: 'full',
          image: {
            name: 'intro',
            alt: `Hi, I'm ${profile.name}.${about ? ` ${about}.` : ''}`,
            size: 'width="100%"',
            ...(profile.url ? { href: profile.url } : {}),
            svg: bothThemes(profile, (theme) => renderIntro(profile, theme, avatar)),
          },
        })
        break
      }

      case 'links': {
        flush()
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
              size: `height="${LINK_HEIGHT}"`,
              href: link.url,
              svg: bothThemes(profile, (theme) => renderLink(link, theme, index * 80)),
            }
          }),
        })
        break
      }

      case 'daily': {
        flush()
        const input = needWaka('daily')
        blocks.push({
          kind: 'full',
          image: {
            name: 'daily',
            alt: 'Coding time per day over the last 7 days',
            size: 'width="100%"',
            svg: bothThemes(profile, (theme) => renderDaily(input.summaries ?? [], theme, { total: input.stats.total_seconds, dailyAverage: input.stats.daily_average })),
          },
        })
        break
      }

      case 'terminal': {
        flush()
        const terminal = profile.terminal
        if (!terminal) {
          skip('terminal', 'profile.json has no terminal')
          break
        }
        const tokens = waka ? tokenValues(waka, profile) : {}
        blocks.push({
          kind: 'full',
          image: {
            name: 'terminal',
            alt: `Terminal: ${terminal.commands.map((command) => `$ ${command.command}`).join(', ')}`,
            size: 'width="100%"',
            svg: bothThemes(profile, (theme) => renderTerminal(terminal, theme, tokens)),
          },
        })
        break
      }

      case 'currently': {
        flush()
        if (profile.currently.length === 0) {
          skip('currently', 'profile.json has no currently entries')
          break
        }
        blocks.push({
          kind: 'full',
          image: {
            name: 'currently',
            alt: profile.currently.map(({ label, items }) => `${label}: ${items.join(', ')}`).join('. '),
            size: 'width="100%"',
            svg: bothThemes(profile, (theme) => renderCurrently(profile.currently, theme)),
          },
        })
        break
      }

      case 'stack': {
        flush()
        if (profile.stack.length === 0) {
          skip('stack', 'profile.json has no stack')
          break
        }
        blocks.push({
          kind: 'full',
          image: {
            name: 'stack',
            alt: `Tech stack: ${profile.stack.flatMap(({ items }) => items).join(', ')}`,
            size: 'width="100%"',
            svg: bothThemes(profile, (theme) => renderStack(profile.stack, theme)),
          },
        })
        break
      }

      case 'projects': {
        flush()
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
        flush()
        break
      }

      case 'footer': {
        flush()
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

function picture(image: CardImage, cardsHref: string, indent: string): string {
  const pic = [
    `${indent}<picture>`,
    `${indent}  <source media="(prefers-color-scheme: dark)" srcset="${attr(cardPath(cardsHref, image, 'dark'))}">`,
    `${indent}  <img alt="${attr(image.alt)}" src="${attr(cardPath(cardsHref, image, 'light'))}" ${image.size}>`,
    `${indent}</picture>`,
  ].join('\n')
  if (!image.href) return pic
  return `${indent}<a href="${attr(image.href)}">\n${picture({ ...image, href: '' }, cardsHref, `${indent}  `)}\n${indent}</a>`
}

/**
 * The README. Cards are <picture> elements that switch to the dark SVG in GitHub's dark mode.
 * `cardsHref` is the cards folder relative to the README, e.g. "profile-cards".
 */
export function toMarkdown(blocks: Block[], cardsHref: string): string {
  const parts = ['<!-- Generated by profile-readme-generator from profile.json. Edit that file, not this one. -->']
  for (const block of blocks) {
    switch (block.kind) {
      case 'full':
        parts.push(picture(block.image, cardsHref, ''))
        break
      case 'row':
        parts.push(`<p align="center">\n${block.images.map((image) => picture(image, cardsHref, '  ')).join('\n')}\n</p>`)
        break
      case 'markdown':
        parts.push(block.text)
        break
      case 'footer':
        parts.push(`<p align="center"><sub>${block.html}</sub></p>`)
        break
    }
  }
  return `${parts.join('\n\n')}\n`
}

/**
 * A local page that shows the README as it looks on GitHub in light and dark mode, side by side.
 * Markdown blocks are shown as plain text because there is no markdown renderer here.
 */
export function toPreviewHtml(blocks: Block[], cardsHref: string): string {
  const img = (image: CardImage, theme: ThemeName) => {
    const tag = `<img alt="${attr(image.alt)}" src="${attr(cardPath(cardsHref, image, theme))}" ${image.size}>`
    return image.href ? `<a href="${attr(image.href)}">${tag}</a>` : tag
  }
  const readme = (theme: ThemeName) =>
    blocks
      .map((block) => {
        switch (block.kind) {
          case 'full':
            return `<p>${img(block.image, theme)}</p>`
          case 'row':
            return `<p align="center">${block.images.map((image) => img(image, theme)).join(' ')}</p>`
          case 'markdown':
            return `<pre class="md">${escapeXml(block.text)}</pre>`
          case 'footer':
            return `<p align="center"><sub>${block.html}</sub></p>`
        }
      })
      .join('\n      ')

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
    .readme { max-width: 830px; margin: 0 auto; border: 1px solid; border-radius: 6px; padding: 16px 24px; }
    .readme p { margin: 0 0 16px; }
    .readme img { max-width: 100%; vertical-align: middle; }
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
