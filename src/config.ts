import { parseArgs } from 'node:util'

export const CARD_NAMES = ['overview', 'languages', 'editors', 'ai'] as const
export type CardName = (typeof CARD_NAMES)[number]

export interface Config {
  /** Undefined only in demo mode, which uses built-in sample data. */
  apiKey: string | undefined
  outputDir: string
  cards: CardName[]
  languagesCount: number
  excludeLanguages: string[]
  showAiCost: boolean
  demo: boolean
  preview: boolean
}

export class ConfigError extends Error {
  override name = 'ConfigError'
}

type Env = Record<string, string | undefined>

/** Splits a comma- or newline-separated list, trimming blanks. */
export function parseList(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

function parseBoolean(name: string, value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback
  const normalized = value.trim().toLowerCase()
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true
  if (['false', '0', 'no', 'off'].includes(normalized)) return false
  throw new ConfigError(`${name} must be true or false, got "${value}"`)
}

function parseCards(value: string | undefined): CardName[] {
  if (value === undefined) return [...CARD_NAMES]

  const names = parseList(value).map((name) => name.toLowerCase())
  if (names.length === 0) {
    throw new ConfigError(`CARDS is empty. Pick at least one of: ${CARD_NAMES.join(', ')}`)
  }

  const unknown = names.filter((name) => !(CARD_NAMES as readonly string[]).includes(name))
  if (unknown.length > 0) {
    throw new ConfigError(`Unknown card(s): ${unknown.join(', ')}. Available cards: ${CARD_NAMES.join(', ')}`)
  }
  return [...new Set(names)] as CardName[]
}

function parseCount(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return 6
  const count = Number(value)
  if (!Number.isInteger(count) || count < 1 || count > 12) {
    throw new ConfigError(`LANGUAGES_COUNT must be a whole number from 1 to 12, got "${value}"`)
  }
  return count
}

/**
 * Reads settings from CLI flags (`--demo`, `--preview`, `--out <dir>`) and environment variables.
 * The GitHub Action passes its inputs as these environment variables.
 */
export function loadConfig(argv: string[] = process.argv.slice(2), env: Env = process.env): Config {
  const { values } = parseArgs({
    args: argv,
    options: {
      demo: { type: 'boolean', default: false },
      preview: { type: 'boolean', default: false },
      out: { type: 'string' },
    },
    strict: true,
  })

  const demo = values.demo ?? false
  const apiKey = (env['WAKATIME_API_KEY'] || env['WAKATIME_OAUTH_TOKEN'])?.trim() || undefined
  if (!apiKey && !demo) {
    throw new ConfigError(
      'Missing WakaTime API key. Set the wakatime-api-key action input, or WAKATIME_API_KEY in .env for local runs.',
    )
  }

  return {
    apiKey,
    outputDir: values.out ?? (env['OUTPUT_DIR']?.trim() || 'output'),
    cards: parseCards(env['CARDS']),
    languagesCount: parseCount(env['LANGUAGES_COUNT']),
    excludeLanguages: parseList(env['EXCLUDE_LANGUAGES'] ?? ''),
    showAiCost: parseBoolean('SHOW_AI_COST', env['SHOW_AI_COST'], false),
    demo,
    preview: values.preview ?? false,
  }
}
