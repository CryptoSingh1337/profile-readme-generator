import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { CardInput } from './cards/types.ts'
import type { Settings } from './config.ts'
import { bucketCommits, getGitHubActivity, type CommitStats, type ContributionDay, type GitHubActivity } from './github.ts'
import { cardFiles, toMarkdown, toPreviewHtml, type Block } from './readme.ts'
import { getAllTimeSinceToday, getLast7DaysStats, getLast7DaysSummaries } from './wakatime.ts'

/** Card files the generator writes. Stale-card cleanup only ever deletes files matching this. */
export const CARD_FILE =
  /^(?:intro|link-[a-z0-9-]+|overview|ai|languages|editors|daily|commit-clock|commit-days|contributions|terminal|currently|stack|project-\d+)-(?:light|dark)\.svg$/

export async function fetchWakaData(apiKey: string, { summaries }: { summaries: boolean }, now = new Date()): Promise<CardInput> {
  const [allTime, stats, days] = await Promise.all([
    getAllTimeSinceToday(apiKey),
    getLast7DaysStats(apiKey),
    summaries ? getLast7DaysSummaries(apiKey) : Promise.resolve(undefined),
  ])
  return { allTime, stats, now, ...(days ? { summaries: days } : {}) }
}

/** What the GitHub cards draw. Commit times are already counted in the profile's timezone. */
export interface GitHubInput {
  calendar: ContributionDay[]
  commits: CommitStats
  timeZone: string
}

export async function fetchGitHubData(login: string, token: string, { commits }: { commits: boolean }, now = new Date()): Promise<GitHubActivity> {
  const activity = await getGitHubActivity(login, token, { now, commits })
  if (activity.restricted > 0) {
    console.log(
      `GitHub counts ${activity.restricted} private contributions this token can't read: they are in the contributions calendar but not the commit cards.`,
    )
  }
  return activity
}

/** The cards' view of the activity: commit times counted by hour and weekday in `timeZone`. */
export const githubInput = (activity: GitHubActivity, timeZone: string): GitHubInput => ({
  calendar: activity.calendar,
  commits: bucketCommits(activity.commitTimes, timeZone),
  timeZone,
})

export interface OutputFile {
  path: string
  content: string
}

export interface OutputPlan {
  readme: OutputFile
  cardsDir: string
  cards: OutputFile[]
  preview?: OutputFile
}

/** Where every file goes. Card paths in the README are relative to the README's folder. */
export function planOutput(blocks: Block[], settings: Pick<Settings, 'outDir' | 'readmePath' | 'cardsDir' | 'preview'>): OutputPlan {
  const root = path.resolve(settings.outDir)
  const cardsDir = path.join(root, settings.cardsDir)
  const readmeDir = path.posix.dirname(settings.readmePath)
  const cardsHref = path.posix.relative(readmeDir, settings.cardsDir)
  const cards = [...cardFiles(blocks)].map(([name, content]) => ({ path: path.join(cardsDir, name), content }))

  return {
    readme: { path: path.join(root, settings.readmePath), content: toMarkdown(blocks, cardsHref) },
    cardsDir,
    cards,
    ...(settings.preview ? { preview: { path: path.join(root, 'preview.html'), content: toPreviewHtml(blocks, settings.cardsDir) } } : {}),
  }
}

/** Deletes card files in `dir` that this run didn't write. Other files in the folder are left alone. */
export async function removeStaleCards(dir: string, keep: Set<string>): Promise<string[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  const stale = names.filter((name) => CARD_FILE.test(name) && !keep.has(name)).map((name) => path.join(dir, name))
  await Promise.all(stale.map((file) => rm(file)))
  return stale
}

/** Writes the README, cards and preview, then removes cards that are no longer used. */
export async function writeOutput(plan: OutputPlan): Promise<{ written: string[]; removed: string[] }> {
  const files = [plan.readme, ...plan.cards, ...(plan.preview ? [plan.preview] : [])]
  await mkdir(plan.cardsDir, { recursive: true })
  await Promise.all([...new Set(files.map((file) => path.dirname(file.path)))].map((dir) => mkdir(dir, { recursive: true })))
  await Promise.all(files.map((file) => writeFile(file.path, file.content, 'utf8')))
  const removed = await removeStaleCards(plan.cardsDir, new Set(plan.cards.map((card) => path.basename(card.path))))
  return { written: files.map((file) => file.path), removed }
}
