import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ai } from './cards/ai.ts'
import { COMMIT_CARD_HEIGHT, renderCommitClock, renderCommitDays } from './cards/commits.ts'
import { CONTRIBUTIONS_HEIGHT, renderContributions, summarizeContributions } from './cards/contributions.ts'
import { renderCurrently } from './cards/currently.ts'
import { renderDaily } from './cards/daily.ts'
import { editors } from './cards/editors.ts'
import { renderIntro } from './cards/intro.ts'
import { languages } from './cards/languages.ts'
import { renderLink } from './cards/link.ts'
import { overview } from './cards/overview.ts'
import { PROJECT_HEIGHT, renderProject } from './cards/project.ts'
import { renderStack } from './cards/stack.ts'
import { fillTokens, renderTerminal } from './cards/terminal.ts'
import type { CardOptions, HalfCard } from './cards/types.ts'
import { demoGitHub, demoInput, demoStats, demoSummaries } from './demo-data.ts'
import type { CommitStats, ContributionDay } from './github.ts'
import { parseProfile } from './profile.ts'
import { FONT_NAMES } from './svg/fonts.ts'
import { FULL_WIDTH, measureText, PAD, tagWidth } from './svg/primitives.ts'
import { ACCENT_NAMES, makeTheme, THEME_NAMES } from './svg/theme.ts'
import { assertWellFormed, heightOf } from './test-helpers.ts'
import { authHeader, type Stats } from './wakatime.ts'

const options: CardOptions = { cards: [], languagesCount: 6, excludeLanguages: [], showAiCost: false }
const dark = makeTheme('dark', 'mono')
const HALF: Record<string, HalfCard> = { overview, ai, languages, editors }
const totals = { total: 50 * 3600, dailyAverage: 7 * 3600 }

const profile = parseProfile({
  name: 'Ada Lovelace',
  role: 'Engineer',
  location: 'London',
  tagline: '@ada · on GitHub since 2019',
  bio: 'Writes programs for engines that do not exist yet, mostly about Bernoulli numbers and other fine things.',
  highlights: ['math', 'engines'],
  terminal: { commands: [{ command: 'uptime', output: ['{total_hours} since {since}'] }] },
  currently: [{ label: 'Learning', items: ['Rust'] }],
  stack: [{ group: 'Languages', items: ['TypeScript', 'Go'] }],
  projects: [{ name: 'engine', description: 'An analytical engine.', url: 'https://example.com', tags: ['Go'] }],
  links: [{ type: 'github', url: 'https://github.com/ada', primary: true }],
})

describe('cards', () => {
  it('render valid SVG in every accent, mode and font', () => {
    const github = demoGitHub()
    for (const [accent, mode, font] of ACCENT_NAMES.flatMap((a) => THEME_NAMES.flatMap((m) => FONT_NAMES.map((f) => [a, m, f] as const)))) {
      const theme = makeTheme(mode, accent, font)
      const label = `${accent}/${mode}/${font}`
      assertWellFormed(renderCommitClock(github.commits, theme), `commit clock ${label}`)
      assertWellFormed(renderCommitDays(github.commits, theme), `commit days ${label}`)
      assertWellFormed(renderContributions(github.calendar, theme), `contributions ${label}`)
      for (const [name, card] of Object.entries(HALF)) assertWellFormed(card.prepare(demoInput(), options).render(theme), `${name} ${label}`)
      assertWellFormed(renderDaily(demoSummaries(), theme, totals), `daily ${label}`)
      assertWellFormed(renderIntro(profile, theme, null), `intro ${label}`)
      assertWellFormed(renderIntro({ ...profile, logo: 'photo' }, theme, 'data:image/png;base64,AAAA'), `intro photo ${label}`)
      assertWellFormed(renderIntro({ ...profile, logo: 'dots' }, theme, 'data:image/png;base64,AAAA'), `intro dots ${label}`)
      assertWellFormed(renderLink(profile.links[0]!, theme), `link ${label}`)
      assertWellFormed(renderTerminal(profile.terminal!, theme, { total_hours: '1 hr', since: 'Oct 2024' }), `terminal ${label}`)
      assertWellFormed(renderCurrently(profile.currently, theme), `currently ${label}`)
      assertWellFormed(renderStack(profile.stack, theme), `stack ${label}`)
      assertWellFormed(renderProject(profile.projects[0]!, theme), `project ${label}`)
    }
  })

  it('draw half cards at the height they are given', () => {
    for (const [name, card] of Object.entries(HALF)) {
      const natural = card.prepare(demoInput(), options).naturalHeight
      assert.equal(heightOf(card.prepare(demoInput(), options).render(dark)), natural, `${name} natural`)
      assert.equal(heightOf(card.prepare(demoInput(), options).render(dark, natural + 40)), natural + 40, `${name} taller`)
    }
    assert.equal(heightOf(renderProject(profile.projects[0]!, dark)), PROJECT_HEIGHT)
  })

  it('escapes names from the API', () => {
    const input = demoInput({
      languages: [{ ...demoStats().languages[0]!, name: 'C<&>"' }],
      editors: [{ ...demoStats().editors[0]!, name: "Tom's <Editor>" }],
    })
    for (const [name, card] of Object.entries(HALF)) {
      const svg = card.prepare(input, options).render(dark)
      assertWellFormed(svg, name)
      assert.doesNotMatch(svg, /C<&>|<Editor>/)
    }
    assert.match(languages.prepare(input, options).render(dark), /C&lt;&amp;&gt;&quot;/)
  })

  it('escapes text from profile.json', () => {
    const odd = parseProfile({ name: 'A & <B>', bio: 'x "y" <z>', stack: [{ group: '<g>', items: ['a&b'] }] })
    assertWellFormed(renderIntro(odd, dark, null), 'intro')
    assertWellFormed(renderStack(odd.stack, dark), 'stack')
    assert.match(renderIntro(odd, dark, null), /A &amp; &lt;B&gt;/)
  })

  it('shows empty states instead of broken charts when there is no activity', () => {
    const input = demoInput({
      total_seconds: 0,
      daily_average: 0,
      best_day: null,
      languages: [],
      editors: [],
      operating_systems: [],
      categories: [],
      ai_additions: 0,
      human_additions: 0,
      ai_sessions: 0,
      ai_model_breakdown: [],
    })
    for (const [name, card] of Object.entries(HALF)) assertWellFormed(card.prepare(input, options).render(dark), name)
    assert.match(languages.prepare(input, options).render(dark), /NO CODING ACTIVITY IN THE LAST 7 DAYS/)
    assert.match(editors.prepare(input, options).render(dark), /NO CODING ACTIVITY IN THE LAST 7 DAYS/)
    assert.match(ai.prepare(input, options).render(dark), /NO AI-ASSISTED CODING IN THE LAST 7 DAYS/)
    assert.match(overview.prepare(input, options).render(dark), /—/)
    const zeroDays = demoSummaries().map((day) => ({ ...day, grand_total: { total_seconds: 0 } }))
    assertWellFormed(renderDaily(zeroDays, dark, totals), 'daily zero')
    assertWellFormed(renderDaily([], dark, totals), 'daily none')
  })

  it('treats missing AI fields as no AI activity', () => {
    const { ai_additions, human_additions, ai_sessions, ai_prompt_events_total, ai_model_breakdown, ...stats } = demoStats({ categories: [] })
    void [ai_additions, human_additions, ai_sessions, ai_prompt_events_total, ai_model_breakdown]
    const svg = ai.prepare({ ...demoInput(), stats: stats as Stats }, options).render(dark)
    assertWellFormed(svg, 'ai')
    assert.match(svg, /NO AI-ASSISTED CODING/)
  })

  it('shows the estimated cost only when enabled', () => {
    assert.doesNotMatch(ai.prepare(demoInput(), options).render(dark), /EST\. COST/)
    const shown = ai.prepare(demoInput(), { ...options, showAiCost: true }).render(dark)
    assert.match(shown, /EST\. COST/)
    assert.match(shown, /\$96/)
  })

  it('leaves out excluded languages', () => {
    const svg = languages.prepare(demoInput(), { ...options, excludeLanguages: ['typescript'] }).render(dark)
    assert.doesNotMatch(svg, />TypeScript</)
    assert.match(svg, />Go</)
  })

  it('highlights the best day on the daily chart', () => {
    const svg = renderDaily(demoSummaries(), makeTheme('dark', 'signal'), totals)
    assert.match(svg, /THU 3/)
    assert.match(svg, /fill:#ff6a1a;font-weight:600">THU 3/)
  })

  it('takes the daily total and average from /stats, to match the overview card', () => {
    const svg = renderDaily(demoSummaries(), makeTheme('dark', 'mono'), totals)
    assert.match(svg, /TOTAL <tspan[^>]*>50H</)
    assert.match(svg, /DAILY AVG <tspan[^>]*>7H</)
  })

  it('uses initials without an avatar and the photo with one', () => {
    const photo = { ...profile, logo: 'photo' as const }
    assert.doesNotMatch(renderIntro(photo, dark, null), /<image/)
    assert.match(renderIntro(photo, dark, 'data:image/png;base64,AAAA'), /<image href="data:image\/png;base64,AAAA"/)
    assert.doesNotMatch(renderIntro(profile, dark, 'data:image/png;base64,AAAA'), /<image/)
  })
})

/** Commit stats with `count` commits in each of the given hours, on Mondays. */
const commitsAt = (hours: Record<number, number>): CommitStats => {
  const byHour = Array.from({ length: 24 }, (_, hour) => hours[hour] ?? 0)
  const total = byHour.reduce((sum, count) => sum + count, 0)
  return { hours: byHour, weekdays: [total, 0, 0, 0, 0, 0, 0], total }
}

describe('commit cards', () => {
  it('calls a night owl when at least half the commits are between 6 PM and 6 AM', () => {
    const owl = renderCommitClock(commitsAt({ 1: 6, 22: 4, 10: 10 }), dark)
    assert.match(owl, /Night owl: 50% of 20 commits/)
    assert.match(owl, /6 PM – 6 AM/)
    assert.match(owl, /PEAK 10:00 · 10 COMMITS/)
    const bird = renderCommitClock(commitsAt({ 9: 7, 23: 3 }), dark)
    assert.match(bird, /Early bird: 70% of 10 commits/)
  })

  it('names the busiest weekday and the weekend share', () => {
    const svg = renderCommitDays({ hours: commitsAt({ 1: 10 }).hours, weekdays: [1, 1, 1, 1, 1, 3, 2], total: 10 }, dark)
    assert.match(svg, /Most commits are made on Saturday: 3 of 10 commits in the last 12 months \(30%\); weekends 50%/)
    assert.match(svg, />3 OF 10 COMMITS · WEEKENDS 50%</)
  })

  it('shows an empty state without commits', () => {
    const none = commitsAt({})
    for (const svg of [renderCommitClock(none, dark), renderCommitDays(none, dark)]) {
      assertWellFormed(svg, 'empty commit card')
      assert.match(svg, /NO COMMITS IN THE LAST 12 MONTHS/)
    }
  })

  it('draw at the height they are given', () => {
    const { commits } = demoGitHub()
    assert.equal(heightOf(renderCommitClock(commits, dark)), COMMIT_CARD_HEIGHT)
    assert.equal(heightOf(renderCommitClock(commits, dark, COMMIT_CARD_HEIGHT + 60)), COMMIT_CARD_HEIGHT + 60)
    assert.equal(heightOf(renderCommitDays(commits, dark, COMMIT_CARD_HEIGHT + 60)), COMMIT_CARD_HEIGHT + 60)
  })

  it('never show repository names', () => {
    const svg = renderCommitClock(demoGitHub().commits, dark) + renderCommitDays(demoGitHub().commits, dark)
    assert.doesNotMatch(svg, /repo/i)
  })
})

/** Days from `start` with the given counts; levels as GitHub would set them. */
const calendar = (start: string, counts: number[]): ContributionDay[] =>
  counts.map((count, index) => ({
    date: new Date(Date.parse(`${start}T00:00:00Z`) + index * 86_400_000).toISOString().slice(0, 10),
    count,
    level: count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 9 ? 3 : 4,
  }))

describe('contributions', () => {
  it('sums the year and finds the best day and streaks', () => {
    const summary = summarizeContributions(calendar('2026-12-01', [1, 2, 0, 4, 9, 1, 1, 0]))
    assert.equal(summary.total, 18)
    assert.equal(summary.best?.date, '2026-12-05')
    assert.equal(summary.longestStreak, 4)
    // Today (the last day) has nothing yet, so the streak up to yesterday still counts.
    assert.equal(summary.currentStreak, 4)
    assert.equal(summarizeContributions(calendar('2026-12-01', [1, 0, 0])).currentStreak, 0)
  })

  it('starts the first week on the weekday of the first day, Sunday on top', () => {
    // 2026-12-02 is a Wednesday: row 3 of the first column.
    const svg = renderContributions(calendar('2026-12-02', [9, 0, 0, 0, 0]), dark)
    const dots = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="[\d.]+" fill="[^"]+" fill-opacity="1"\/>/g)]
    const first = dots[0]!
    assert.equal(Number(first[2]), 145.4) // 88 + 3 rows × 16.4 + half a pitch
    assert.equal(Number(first[1]), 72.2) // 64 + half a pitch
  })

  it('keeps 54 weeks inside the card', () => {
    // A leap-length span starting on a Saturday needs 54 columns.
    const svg = renderContributions(calendar('2025-12-06', Array.from({ length: 366 }, (_, index) => index % 4)), dark)
    const xs = [...svg.matchAll(/<circle cx="([\d.]+)"/g)].map((match) => Number(match[1]))
    assert.ok(Math.max(...xs) < FULL_WIDTH - PAD, `rightmost dot at ${Math.max(...xs)}`)
    assert.equal(heightOf(svg), CONTRIBUTIONS_HEIGHT)
  })

  it('shades days by the GitHub level and shows an empty state without a calendar', () => {
    const theme = makeTheme('dark', 'signal')
    const svg = renderContributions(calendar('2026-12-06', [0, 1, 4, 7, 12]), theme)
    for (const opacity of ['0.3', '0.52', '0.76', '1']) assert.match(svg, new RegExp(`fill="${theme.accent}" fill-opacity="${opacity}"`))
    assert.match(svg, new RegExp(`fill="${theme.text}" fill-opacity="${Math.round(theme.ghost * 1.6 * 100) / 100}"`))
    assert.match(renderContributions([], dark), /NO CONTRIBUTIONS YET/)
  })
})

describe('fonts', () => {
  const inter = makeTheme('dark', 'mono', 'inter')
  const system = makeTheme('dark', 'mono', 'system')

  it('measures embedded text from the font metrics', () => {
    // JetBrains Mono: every glyph is 0.6em.
    assert.equal(measureText(inter, 'abc', { size: 10, mono: true }), 18)
    // Inter: "i" is narrower than "m", and bold is wider than regular.
    assert.ok(measureText(inter, 'iiii', { size: 14 }) < measureText(inter, 'mmmm', { size: 14 }) / 2)
    assert.ok(measureText(inter, 'Profile', { size: 14, weight: 700 }) > measureText(inter, 'Profile', { size: 14 }))
    // Letter spacing adds per character.
    assert.equal(measureText(inter, 'ab', { size: 10, mono: true, letterSpacing: 0.1 }), 14)
  })

  it('keeps the estimates for system fonts', () => {
    assert.equal(measureText(system, 'abcd', { size: 10 }), 20.8)
    assert.equal(measureText(system, 'abcd', { size: 10, mono: true }), 24)
  })

  it('sizes tags to their text', () => {
    for (const label of ['Go', 'TypeScript', 'WWWWWWWW', 'illicit']) {
      assert.equal(tagWidth(inter, label), Math.ceil(measureText(inter, label, { size: 12.5, weight: 500 }) + 32))
    }
    assert.ok(tagWidth(inter, 'illicit') < tagWidth(inter, 'WWWWWWW'))
  })

  it('embeds JetBrains Mono only in cards that use it', () => {
    const button = { type: 'website' as const, url: 'https://example.com', label: 'Website', primary: false }
    assert.doesNotMatch(renderLink(button, inter), /JetBrains Mono'; font-style/)
    assert.match(renderLink(button, inter), /font-family: 'Inter'; font-style/)
    assert.match(renderLink({ ...button, sublabel: '@me' }, inter), /font-family: 'JetBrains Mono'; font-style/)
    assert.doesNotMatch(renderLink(button, system), /@font-face/)
  })
})

describe('fillTokens', () => {
  it('replaces known tokens and leaves the rest', () => {
    assert.equal(fillTokens('{total_hours} since {since}, {other}', { total_hours: '5 hrs', since: 'Oct 2024' }), '5 hrs since Oct 2024, {other}')
  })
})

describe('authHeader', () => {
  it('sends OAuth tokens as Bearer', () => assert.equal(authHeader('waka_tok_abc'), 'Bearer waka_tok_abc'))
  it('sends API keys as Basic auth', () => assert.equal(authHeader('waka_abc'), `Basic ${btoa('waka_abc')}`))
})
