import path from 'node:path'
import { ConfigError, loadSettings } from './config.ts'
import { demoGitHub, demoInput } from './demo-data.ts'
import { fetchGitHubData, fetchWakaData, githubInput, planOutput, writeOutput } from './generate.ts'
import { fetchAvatar, GitHubError } from './github.ts'
import { NetworkError } from './http.ts'
import { githubNeeds, isTimeZone, loadProfile, ProfileError, wakaNeeds } from './profile.ts'
import { buildBlocks } from './readme.ts'
import { WakaTimeError } from './wakatime.ts'

const inActions = process.env['GITHUB_ACTIONS'] === 'true'
const warn = (message: string) => console.warn(inActions ? `::warning title=Profile README::${message}` : `Warning: ${message}`)

async function main(): Promise<void> {
  const settings = loadSettings()
  // Demo output must be the same everywhere, so it doesn't take the username from the Actions runner.
  const profile = await loadProfile(settings.configPath, { githubOwner: settings.demo ? undefined : settings.githubOwner })
  const now = new Date()

  const wakaNeed = wakaNeeds(profile)
  const githubNeed = githubNeeds(profile)
  const usesGitHub = githubNeed.reasons.length > 0
  if (!settings.demo) {
    if (wakaNeed.stats && !settings.apiKey) {
      throw new ConfigError(
        `The profile uses ${wakaNeed.reasons.join(', ')}, which need WakaTime data, but no API key was given. Set the wakatime-api-key input (WAKATIME_API_KEY in .env for local runs), or take those out of profile.json.`,
      )
    }
    if (usesGitHub && !settings.githubToken) {
      throw new ConfigError(
        `The profile uses ${githubNeed.reasons.join(', ')}, which need a GitHub token. The action passes the workflow's token by default; for local runs set GITHUB_TOKEN in .env. Or take "github" out of the layout in ${settings.configPath}.`,
      )
    }
    if (usesGitHub && !profile.github) {
      throw new ConfigError(`The profile uses ${githubNeed.reasons.join(', ')}, which need your GitHub username. Set "github" in ${settings.configPath}.`)
    }
  }

  // Downloaded alongside the stats below; fetchAvatar never rejects.
  let avatarDownload: Promise<string | null> | null = null
  if (profile.logo !== 'initials') {
    if (settings.demo) {
      console.log('Demo mode: drawing initials instead of downloading the GitHub avatar.')
    } else if (profile.github) {
      avatarDownload = fetchAvatar(profile.github)
    } else {
      warn(`logo is "${profile.logo}" but there is no GitHub username to fetch the avatar for. Set "github" in ${settings.configPath}; using initials for now.`)
    }
  }

  const [waka, activity, avatar] = await Promise.all([
    wakaNeed.stats ? (settings.demo ? demoInput() : fetchWakaData(settings.apiKey!, wakaNeed, now)) : undefined,
    usesGitHub && !settings.demo ? fetchGitHubData(profile.github!, settings.githubToken!, { commits: githubNeed.commits }, now) : undefined,
    avatarDownload,
  ])

  // GitHub gives commit times in UTC. The commit cards count them in the profile's timezone, else WakaTime's, else UTC.
  let github = usesGitHub && settings.demo ? demoGitHub() : undefined
  if (activity) {
    const wakaZone = waka?.stats.timezone
    const timeZone = profile.timezone ?? (wakaZone && isTimeZone(wakaZone) ? wakaZone : 'UTC')
    github = githubInput(activity, timeZone)
    if (githubNeed.commits && !profile.timezone) {
      console.log(`Commit times are shown in ${timeZone}${timeZone === 'UTC' ? '' : ' (from WakaTime)'}. Set "timezone" in ${settings.configPath} to change it.`)
    }
  }

  const { blocks, warnings } = buildBlocks({ profile, ...(waka ? { waka } : {}), ...(github ? { github } : {}), avatar, now: waka?.now ?? now })
  warnings.forEach(warn)

  const { written, removed } = await writeOutput(planOutput(blocks, settings))
  console.log(`Wrote ${written.length} files${settings.demo ? ' from demo data' : ''}:`)
  for (const file of written) console.log(`  ${path.relative(process.cwd(), file)}`)
  for (const file of removed) console.log(`  removed ${path.relative(process.cwd(), file)}`)
}

try {
  await main()
} catch (error) {
  const expected =
    error instanceof ConfigError ||
    error instanceof ProfileError ||
    error instanceof WakaTimeError ||
    error instanceof GitHubError ||
    error instanceof NetworkError
  const message = expected ? (error as Error).message : String((error as Error)?.stack ?? error)
  // In GitHub Actions, this shows up as an error annotation on the run.
  console.error(inActions ? `::error title=Profile README::${message}` : message)
  process.exitCode = 1
}
