import { readFile } from 'node:fs/promises'
import { FONT_NAMES, type FontName } from './svg/fonts.ts'
import { ACCENT_NAMES, type AccentName } from './svg/theme.ts'

export const WAKATIME_CARDS = ['overview', 'ai', 'languages', 'editors', 'daily'] as const
export type WakaCardName = (typeof WAKATIME_CARDS)[number]

/** Cards drawn from GitHub's API, in the order the `github` layout group puts them. */
export const GITHUB_CARDS = ['commit-clock', 'commit-days', 'contributions'] as const
export type GitHubCardName = (typeof GITHUB_CARDS)[number]

export const SECTIONS = [
  'intro',
  'links',
  'wakatime',
  ...WAKATIME_CARDS,
  'github',
  ...GITHUB_CARDS,
  'terminal',
  'currently',
  'stack',
  'projects',
  'footer',
] as const
export type SectionName = (typeof SECTIONS)[number]
export type LayoutItem = SectionName | { markdown: string }
/** A layout with the `wakatime` and `github` groups replaced by the cards they stand for. */
export type ExpandedLayoutItem = Exclude<SectionName, 'wakatime' | 'github'> | { markdown: string }

export const DEFAULT_LAYOUT: readonly SectionName[] = [
  'intro',
  'links',
  'wakatime',
  'github',
  'terminal',
  'currently',
  'stack',
  'projects',
  'footer',
]

export const LINK_TYPES = [
  'github',
  'linkedin',
  'x',
  'mastodon',
  'bluesky',
  'email',
  'website',
  'blog',
  'youtube',
  'devto',
  'medium',
  'stackoverflow',
  'other',
] as const
export type LinkType = (typeof LINK_TYPES)[number]

/** Labels used when a link has none. `website` uses the URL's host; `other` needs a label. */
const LINK_LABELS: Record<LinkType, string | undefined> = {
  github: 'GitHub',
  linkedin: 'LinkedIn',
  x: 'X',
  mastodon: 'Mastodon',
  bluesky: 'Bluesky',
  email: 'Email',
  website: undefined,
  blog: 'Blog',
  youtube: 'YouTube',
  devto: 'DEV',
  medium: 'Medium',
  stackoverflow: 'Stack Overflow',
  other: undefined,
}

export const LOGOS = ['initials', 'photo', 'dots'] as const
export type Logo = (typeof LOGOS)[number]

/** Placeholders the terminal card fills in from WakaTime. */
export const TERMINAL_TOKENS = ['total_hours', 'since', 'week_total', 'daily_average', 'top_language', 'top_editor'] as const
export type TerminalToken = (typeof TERMINAL_TOKENS)[number]

export interface Link {
  type: LinkType
  url: string
  label: string
  sublabel?: string
  primary: boolean
}

export interface TerminalCommand {
  command: string
  output: string[]
}

export interface Project {
  name: string
  description?: string
  url?: string
  badge?: string
  tags: string[]
}

export interface WakaTimeOptions {
  cards: WakaCardName[]
  languagesCount: number
  excludeLanguages: string[]
  showAiCost: boolean
}

export interface Profile {
  name: string
  role?: string
  location?: string
  /** A short monospace line under the role, e.g. "@handle · on GitHub since 2019". */
  tagline?: string
  bio?: string
  highlights: string[]
  url?: string
  /** GitHub login, for the photo logo and the GitHub cards. Defaults to the repository owner when run as an Action. */
  github?: string
  logo: Logo
  initials: string
  accent: AccentName
  font: FontName
  /** IANA timezone for the commit cards, e.g. "Asia/Kolkata". Falls back to WakaTime's, then UTC. */
  timezone?: string
  links: Link[]
  terminal?: { title: string; commands: TerminalCommand[] }
  currently: { label: string; items: string[] }[]
  stack: { group: string; items: string[] }[]
  projects: Project[]
  wakatime: WakaTimeOptions
  layout: LayoutItem[]
  /** False when `layout` was written in the file, so empty sections it names are worth a warning. */
  layoutIsDefault: boolean
}

/** Top-level keys of profile.json. profile.schema.json must list the same ones (a test checks). */
export const PROFILE_KEYS = [
  '$schema',
  'name',
  'role',
  'location',
  'tagline',
  'bio',
  'highlights',
  'url',
  'github',
  'logo',
  'initials',
  'accent',
  'font',
  'timezone',
  'links',
  'terminal',
  'currently',
  'stack',
  'projects',
  'wakatime',
  'layout',
] as const

export class ProfileError extends Error {
  override name = 'ProfileError'
}

type JsonObject = Record<string, unknown>

const at = (path: string, key: string | number): string =>
  typeof key === 'number' ? `${path}[${key}]` : path ? `${path}.${key}` : key

/** Reads typed values out of parsed JSON, failing with the file name and the path of the bad value. */
class Reader {
  readonly file: string

  constructor(file: string) {
    this.file = file
  }

  fail(path: string, message: string): never {
    throw new ProfileError(`${this.file}: ${path} ${message}`)
  }

  object(value: unknown, path: string): JsonObject {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) this.fail(path, 'must be an object')
    return value as JsonObject
  }

  keys(object: JsonObject, allowed: readonly string[], path: string): void {
    for (const key of Object.keys(object)) {
      if (!allowed.includes(key)) {
        const where = path ? ` in ${path}` : ''
        throw new ProfileError(`${this.file}: unknown key "${key}"${where}. Allowed keys: ${allowed.join(', ')}`)
      }
    }
  }

  string(object: JsonObject, key: string, path: string, { required = false, max = 300 } = {}): string | undefined {
    const value = object[key]
    const where = at(path, key)
    if (value === undefined || value === null) {
      if (required) this.fail(where, 'is required')
      return undefined
    }
    if (typeof value !== 'string') this.fail(where, 'must be a string')
    const text = value.trim()
    if (!text) {
      if (required) this.fail(where, 'must not be empty')
      return undefined
    }
    if ([...text].length > max) this.fail(where, `must be at most ${max} characters`)
    return text
  }

  list(object: JsonObject, key: string, path: string, max = 50): unknown[] {
    const value = object[key]
    if (value === undefined || value === null) return []
    if (!Array.isArray(value)) this.fail(at(path, key), 'must be a list')
    if (value.length > max) this.fail(at(path, key), `must have at most ${max} entries`)
    return value
  }

  strings(object: JsonObject, key: string, path: string, { max = 30, maxLength = 120 } = {}): string[] {
    const value = object[key]
    const where = at(path, key)
    if (value === undefined || value === null) return []
    if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) this.fail(where, 'must be a list of strings')
    if (value.length > max) this.fail(where, `must have at most ${max} entries`)
    const items = (value as string[]).map((item) => item.trim()).filter(Boolean)
    const long = items.find((item) => [...item].length > maxLength)
    if (long) this.fail(where, `has an entry longer than ${maxLength} characters: "${long.slice(0, 40)}…"`)
    return items
  }

  boolean(object: JsonObject, key: string, path: string, fallback: boolean): boolean {
    const value = object[key]
    if (value === undefined || value === null) return fallback
    if (typeof value !== 'boolean') this.fail(at(path, key), 'must be true or false')
    return value
  }

  integer(object: JsonObject, key: string, path: string, { min, max, fallback }: { min: number; max: number; fallback: number }): number {
    const value = object[key]
    if (value === undefined || value === null) return fallback
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      this.fail(at(path, key), `must be a whole number from ${min} to ${max}`)
    }
    return value
  }

  oneOf<T extends string>(object: JsonObject, key: string, path: string, options: readonly T[], fallback?: T): T {
    const value = object[key]
    if ((value === undefined || value === null) && fallback !== undefined) return fallback
    if (typeof value !== 'string' || !(options as readonly string[]).includes(value)) {
      this.fail(at(path, key), `must be one of: ${options.join(', ')}`)
    }
    return value as T
  }

  url(value: string, path: string, { allowMailto = false } = {}): string {
    let parsed: URL
    try {
      parsed = new URL(value)
    } catch {
      this.fail(path, `must be a full URL such as https://example.com, got "${value}"`)
    }
    const allowed = allowMailto ? ['https:', 'http:', 'mailto:'] : ['https:', 'http:']
    if (!allowed.includes(parsed.protocol)) {
      this.fail(path, `must start with ${allowMailto ? 'https://, http:// or mailto:' : 'https:// or http://'}`)
    }
    return value
  }
}

/** Two letters for the LED monogram: first and last word ("Saransh Kumar" → "SK"), or the capitals of one word. */
export function deriveInitials(name: string): string {
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '')
  const words = plain.split(/[^A-Za-z0-9]+/).filter(Boolean)
  let letters = ''
  if (words.length >= 2) {
    letters = `${words[0]![0]}${words.at(-1)![0]}`
  } else {
    const word = words[0] ?? ''
    const capitals = word.match(/[A-Z]/g) ?? []
    letters = capitals.length >= 2 ? `${capitals[0]}${capitals[1]}` : word.slice(0, 2)
  }
  return letters.toUpperCase() || 'HI'
}

const TOKEN_PATTERN = /\{([^{}\s]+)\}/g

/** The `{token}` names used in a string. */
export const tokensIn = (text: string): string[] => [...text.matchAll(TOKEN_PATTERN)].map((match) => match[1]!)

function parseLinks(reader: Reader, root: JsonObject): Link[] {
  return reader.list(root, 'links', '', 12).map((raw, index) => {
    const path = at('links', index)
    const link = reader.object(raw, path)
    reader.keys(link, ['type', 'url', 'label', 'sublabel', 'primary'], path)
    const type = reader.oneOf(link, 'type', path, LINK_TYPES)
    let url = reader.string(link, 'url', path, { required: true, max: 500 })!
    if (type === 'email' && !/^mailto:/i.test(url)) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url)) reader.fail(at(path, 'url'), 'must be an email address')
      url = `mailto:${url}`
    }
    reader.url(url, at(path, 'url'), { allowMailto: true })

    const label =
      reader.string(link, 'label', path, { max: 40 }) ??
      LINK_LABELS[type] ??
      (type === 'website' ? new URL(url).hostname.replace(/^www\./, '') : reader.fail(at(path, 'label'), 'is required for links of type "other"'))
    const sublabel = reader.string(link, 'sublabel', path, { max: 40 })
    return { type, url, label, primary: reader.boolean(link, 'primary', path, false), ...(sublabel ? { sublabel } : {}) }
  })
}

function parseTerminal(reader: Reader, root: JsonObject, name: string, github: string | undefined): Profile['terminal'] {
  if (root['terminal'] === undefined || root['terminal'] === null) return undefined
  const terminal = reader.object(root['terminal'], 'terminal')
  reader.keys(terminal, ['title', 'commands'], 'terminal')
  const commands = reader.list(terminal, 'commands', 'terminal', 8).map((raw, index) => {
    const path = at('terminal.commands', index)
    const command = reader.object(raw, path)
    reader.keys(command, ['command', 'output'], path)
    const parsed = {
      command: reader.string(command, 'command', path, { required: true, max: 100 })!,
      output: reader.strings(command, 'output', path, { max: 6, maxLength: 160 }),
    }
    ;[parsed.command, ...parsed.output].forEach((line, lineIndex) => {
      const unknown = tokensIn(line).find((token) => !(TERMINAL_TOKENS as readonly string[]).includes(token))
      if (unknown) {
        const where = lineIndex === 0 ? at(path, 'command') : at(at(path, 'output'), lineIndex - 1)
        reader.fail(where, `uses unknown token {${unknown}}. Available tokens: ${TERMINAL_TOKENS.map((t) => `{${t}}`).join(' ')}`)
      }
    })
    return parsed
  })
  if (commands.length === 0) reader.fail('terminal.commands', 'must have at least one command')
  const handle = (github ?? name.split(/\s+/)[0] ?? 'me').toLowerCase()
  return { title: reader.string(terminal, 'title', 'terminal', { max: 60 }) ?? `${handle}@profile: ~`, commands }
}

function parseGroups<K extends 'label' | 'group'>(reader: Reader, root: JsonObject, section: 'currently' | 'stack', key: K) {
  return reader.list(root, section, '', 10).map((raw, index) => {
    const path = at(section, index)
    const group = reader.object(raw, path)
    reader.keys(group, [key, 'items'], path)
    const items = reader.strings(group, 'items', path, { max: 20, maxLength: 80 })
    if (items.length === 0) reader.fail(at(path, 'items'), 'must have at least one entry')
    return { [key]: reader.string(group, key, path, { required: true, max: 24 })!, items } as Record<K, string> & { items: string[] }
  })
}

function parseProjects(reader: Reader, root: JsonObject): Project[] {
  return reader.list(root, 'projects', '', 8).map((raw, index) => {
    const path = at('projects', index)
    const project = reader.object(raw, path)
    reader.keys(project, ['name', 'description', 'url', 'badge', 'tags'], path)
    const url = reader.string(project, 'url', path, { max: 500 })
    if (url) reader.url(url, at(path, 'url'))
    const description = reader.string(project, 'description', path, { max: 200 })
    const badge = reader.string(project, 'badge', path, { max: 16 })
    return {
      name: reader.string(project, 'name', path, { required: true, max: 40 })!,
      tags: reader.strings(project, 'tags', path, { max: 6, maxLength: 24 }),
      ...(description ? { description } : {}),
      ...(url ? { url } : {}),
      ...(badge ? { badge } : {}),
    }
  })
}

function parseWakaTime(reader: Reader, root: JsonObject): WakaTimeOptions {
  const raw = root['wakatime'] ?? {}
  const wakatime = reader.object(raw, 'wakatime')
  reader.keys(wakatime, ['cards', 'languagesCount', 'excludeLanguages', 'showAiCost'], 'wakatime')
  let cards: WakaCardName[] = [...WAKATIME_CARDS]
  if (wakatime['cards'] !== undefined) {
    const names = reader.strings(wakatime, 'cards', 'wakatime').map((name) => name.toLowerCase())
    const unknown = names.find((name) => !(WAKATIME_CARDS as readonly string[]).includes(name))
    if (unknown) reader.fail('wakatime.cards', `has unknown card "${unknown}". Available cards: ${WAKATIME_CARDS.join(', ')}`)
    cards = [...new Set(names)] as WakaCardName[]
  }
  return {
    cards,
    languagesCount: reader.integer(wakatime, 'languagesCount', 'wakatime', { min: 1, max: 12, fallback: 6 }),
    excludeLanguages: reader.strings(wakatime, 'excludeLanguages', 'wakatime', { max: 50, maxLength: 60 }),
    showAiCost: reader.boolean(wakatime, 'showAiCost', 'wakatime', false),
  }
}

function parseLayout(reader: Reader, root: JsonObject): LayoutItem[] {
  if (root['layout'] === undefined || root['layout'] === null) return [...DEFAULT_LAYOUT]
  const items = reader.list(root, 'layout', '', 40)
  if (items.length === 0) reader.fail('layout', 'must have at least one section')
  return items.map((item, index) => {
    const path = at('layout', index)
    if (typeof item === 'string') {
      if (!(SECTIONS as readonly string[]).includes(item)) {
        reader.fail(path, `is "${item}", which is not a section. Use one of: ${SECTIONS.join(', ')}, or { "markdown": "…" }`)
      }
      return item as SectionName
    }
    const block = reader.object(item, path)
    reader.keys(block, ['markdown'], path)
    return { markdown: reader.string(block, 'markdown', path, { required: true, max: 5000 })! }
  })
}

const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/

/** True for an IANA timezone name such as "Asia/Kolkata" that this Node.js knows. */
export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name })
    return true
  } catch {
    return false
  }
}

/** Validates parsed profile.json and fills in defaults. */
export function parseProfile(
  raw: unknown,
  { file = 'profile.json', githubOwner }: { file?: string; githubOwner?: string | undefined } = {},
): Profile {
  const reader = new Reader(file)
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ProfileError(`${file}: must contain a JSON object, like { "name": "Your Name" }`)
  }
  const root = raw as JsonObject
  reader.keys(root, PROFILE_KEYS, '')

  const name = reader.string(root, 'name', '', { required: true, max: 40 })!
  const github = reader.string(root, 'github', '', { max: 39 }) ?? (githubOwner?.trim() || undefined)
  if (github && !GITHUB_LOGIN.test(github)) reader.fail('github', `must be a GitHub username, got "${github}"`)

  const initials = reader.string(root, 'initials', '', { max: 3 })
  if (initials && !/^[A-Za-z0-9]{1,3}$/.test(initials)) reader.fail('initials', 'must be 1 to 3 letters or digits')

  const url = reader.string(root, 'url', '', { max: 500 })
  if (url) reader.url(url, 'url')

  const timezone = reader.string(root, 'timezone', '', { max: 60 })
  if (timezone && !isTimeZone(timezone)) reader.fail('timezone', `must be a timezone name such as "Europe/Berlin" or "Asia/Kolkata", got "${timezone}"`)

  const optional = (key: 'role' | 'location' | 'tagline' | 'bio', max: number) => {
    const value = reader.string(root, key, '', { max })
    return value ? { [key]: value } : {}
  }
  const terminal = parseTerminal(reader, root, name, github)

  return {
    name,
    ...optional('role', 60),
    ...optional('location', 40),
    ...optional('tagline', 80),
    ...optional('bio', 300),
    highlights: reader.strings(root, 'highlights', '', { max: 8, maxLength: 32 }),
    ...(url ? { url } : {}),
    ...(github ? { github } : {}),
    logo: reader.oneOf(root, 'logo', '', LOGOS, 'initials'),
    initials: initials?.toUpperCase() ?? deriveInitials(name),
    accent: reader.oneOf(root, 'accent', '', ACCENT_NAMES, 'mono'),
    font: reader.oneOf(root, 'font', '', FONT_NAMES, 'inter'),
    ...(timezone ? { timezone } : {}),
    links: parseLinks(reader, root),
    ...(terminal ? { terminal } : {}),
    currently: parseGroups(reader, root, 'currently', 'label'),
    stack: parseGroups(reader, root, 'stack', 'group'),
    projects: parseProjects(reader, root),
    wakatime: parseWakaTime(reader, root),
    layout: parseLayout(reader, root),
    layoutIsDefault: root['layout'] === undefined || root['layout'] === null,
  }
}

/** Reads and validates a profile.json file. */
export async function loadProfile(file: string, options: { githubOwner?: string | undefined } = {}): Promise<Profile> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new ProfileError(`${file} not found. Create it (see examples/profile.json) or point the config input at it.`)
    }
    throw error
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    throw new ProfileError(`${file} is not valid JSON: ${(error as Error).message}`)
  }
  return parseProfile(raw, { file, ...options })
}

/** The layout with `wakatime` and `github` replaced by their cards. */
export function expandLayout(profile: Profile): ExpandedLayoutItem[] {
  return profile.layout.flatMap((item): ExpandedLayoutItem[] => {
    if (item === 'wakatime') return profile.wakatime.cards
    if (item === 'github') return [...GITHUB_CARDS]
    return [item]
  })
}

/** Which GitHub data the profile needs: the contribution calendar, and commit times for the commit cards. */
export function githubNeeds(profile: Profile): { calendar: boolean; commits: boolean; reasons: string[] } {
  const layout = expandLayout(profile)
  const cards = GITHUB_CARDS.filter((card) => layout.includes(card))
  return {
    calendar: cards.includes('contributions'),
    commits: cards.includes('commit-clock') || cards.includes('commit-days'),
    reasons: cards.map((card) => `the ${card} card`),
  }
}

/** Which WakaTime data the profile needs: stats for any card or terminal token, summaries for the daily chart. */
export function wakaNeeds(profile: Profile): { stats: boolean; summaries: boolean; reasons: string[] } {
  const layout = expandLayout(profile)
  const cards = WAKATIME_CARDS.filter((card) => layout.includes(card))
  const usesTokens =
    layout.includes('terminal') &&
    (profile.terminal?.commands ?? []).some((command) => [command.command, ...command.output].some((line) => tokensIn(line).length > 0))
  const reasons = [...cards.map((card) => `the ${card} card`), ...(usesTokens ? ['terminal tokens'] : [])]
  return { stats: reasons.length > 0, summaries: cards.includes('daily'), reasons }
}
