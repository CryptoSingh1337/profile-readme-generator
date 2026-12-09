import path from 'node:path'
import { parseArgs } from 'node:util'

export interface Settings {
  /** WakaTime secret API key or OAuth token. Only needed when the profile uses WakaTime data. */
  apiKey: string | undefined
  /** Path of profile.json. */
  configPath: string
  /** Folder that the README and cards paths are relative to. The action uses the repository root. */
  outDir: string
  /** README path, relative to `outDir`. */
  readmePath: string
  /** Folder for the SVG cards, relative to `outDir`. The generator owns the card files in it. */
  cardsDir: string
  /** Default GitHub login for the photo logo and GitHub cards (the repository owner in GitHub Actions). */
  githubOwner: string | undefined
  /** GitHub token for the GitHub cards. Only needed when the profile uses them. */
  githubToken: string | undefined
  /** Use built-in sample WakaTime data and skip network calls. */
  demo: boolean
  /** Also write preview.html next to the README. */
  preview: boolean
}

export class ConfigError extends Error {
  override name = 'ConfigError'
}

type Env = Record<string, string | undefined>

/** A relative path that stays inside the output folder. */
function relativePath(name: string, value: string): string {
  const normalized = path.posix.normalize(value.trim().replaceAll('\\', '/')).replace(/\/+$/, '')
  if (!normalized || normalized === '.' || path.posix.isAbsolute(normalized) || normalized.startsWith('../') || normalized === '..') {
    throw new ConfigError(`${name} must be a relative path inside the repository, got "${value}"`)
  }
  return normalized
}

/**
 * Reads settings from CLI flags (`--demo`, `--preview`, `--out <dir>`, `--config <file>`) and
 * environment variables. The GitHub Action passes its inputs as these environment variables.
 */
export function loadSettings(argv: string[] = process.argv.slice(2), env: Env = process.env): Settings {
  const { values } = parseArgs({
    args: argv,
    options: {
      demo: { type: 'boolean', default: false },
      preview: { type: 'boolean', default: false },
      out: { type: 'string' },
      config: { type: 'string' },
    },
    strict: true,
  })

  const readmePath = relativePath('README_PATH', env['README_PATH']?.trim() || 'README.md')
  const cardsDir = relativePath('CARDS_DIR', env['CARDS_DIR']?.trim() || 'profile-cards')
  if (readmePath === cardsDir || readmePath.startsWith(`${cardsDir}/`)) {
    throw new ConfigError(`README_PATH (${readmePath}) must not be inside CARDS_DIR (${cardsDir})`)
  }

  return {
    apiKey: (env['WAKATIME_API_KEY'] || env['WAKATIME_OAUTH_TOKEN'])?.trim() || undefined,
    configPath: values.config ?? (env['PROFILE_CONFIG']?.trim() || 'profile.json'),
    outDir: values.out ?? '.',
    readmePath,
    cardsDir,
    githubOwner: env['GITHUB_REPOSITORY_OWNER']?.trim() || undefined,
    // The action passes its github-token input as GITHUB_TOKEN; GH_TOKEN and GITHUB_PAT are for local .env files.
    githubToken: (env['GITHUB_TOKEN'] || env['GH_TOKEN'] || env['GITHUB_PAT'])?.trim() || undefined,
    demo: values.demo ?? false,
    preview: values.preview ?? false,
  }
}
