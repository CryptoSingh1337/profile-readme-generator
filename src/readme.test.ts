import assert from 'node:assert/strict'
import { mkdtemp, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { ConfigError, loadSettings } from './config.ts'
import { demoGitHub, demoInput } from './demo-data.ts'
import { planOutput, removeStaleCards, writeOutput } from './generate.ts'
import { loadProfile, parseProfile } from './profile.ts'
import { buildBlocks, cardFiles, toMarkdown, tokenValues, type Block } from './readme.ts'
import { assertWellFormed, heightOf } from './test-helpers.ts'

const now = new Date('2026-12-09T00:30:00Z')
const example = await loadProfile('examples/profile.json')
const build = (profile = example, withData = true) =>
  buildBlocks({ profile, ...(withData ? { waka: demoInput(), github: demoGitHub() } : {}), avatar: null, now })

const names = (block: Block) => (block.kind === 'full' ? [block.image.name] : block.kind === 'row' ? block.images.map((image) => image.name) : [block.kind])

describe('buildBlocks', () => {
  it('follows the default layout and pairs half cards', () => {
    const { blocks, warnings } = build()
    assert.deepEqual(blocks.map(names), [
      ['intro'],
      ['link-website', 'link-github', 'link-linkedin', 'link-email'],
      ['overview', 'ai'],
      ['languages', 'editors'],
      ['daily'],
      ['commit-clock', 'commit-days'],
      ['contributions'],
      ['terminal'],
      ['currently'],
      ['stack'],
      ['project-1', 'project-2'],
      ['footer'],
    ])
    assert.deepEqual(warnings, [])
  })

  it('draws both cards of a pair at the same height', () => {
    for (const block of build().blocks) {
      if (block.kind !== 'row' || block.images.length !== 2) continue
      for (const theme of ['light', 'dark'] as const) {
        const [a, b]: number[] = block.images.map((image) => heightOf(image.svg[theme]))
        assert.equal(a, b, `${block.images.map((image) => image.name).join('|')} ${theme}`)
      }
    }
  })

  it('renders every card file as valid SVG', () => {
    for (const [name, svg] of cardFiles(build().blocks)) assertWellFormed(svg, name)
  })

  it('pairs only the half cards that are next to each other', () => {
    const profile = parseProfile({ name: 'A', layout: ['overview', { markdown: '## Hi' }, 'languages', 'editors', 'ai'] })
    assert.deepEqual(build(profile).blocks.map(names), [['overview'], ['markdown'], ['languages', 'editors'], ['ai']])
  })

  it('skips empty sections and warns only when the layout named them', () => {
    const quiet = buildBlocks({ profile: parseProfile({ name: 'A', wakatime: { cards: [] } }), github: demoGitHub(), avatar: null, now })
    assert.deepEqual(quiet.blocks.map(names), [['intro'], ['commit-clock', 'commit-days'], ['contributions'], ['footer']])
    assert.deepEqual(quiet.warnings, [])

    const loud = build(parseProfile({ name: 'A', layout: ['intro', 'links', 'stack'] }), false)
    assert.deepEqual(loud.blocks.map(names), [['intro']])
    assert.equal(loud.warnings.length, 2)
    assert.match(loud.warnings[0]!, /Skipped "links"/)
  })

  it('fills terminal tokens from WakaTime', () => {
    assert.deepEqual(tokenValues(demoInput(), example), {
      total_hours: '1,847 hrs',
      since: 'Oct 2024',
      week_total: '38h 36m',
      daily_average: '5h 30m',
      top_language: 'TypeScript',
      top_editor: 'VS Code',
    })
    const terminal = build().blocks.find((block) => block.kind === 'full' && block.image.name === 'terminal')
    assert.ok(terminal?.kind === 'full')
    assert.match(terminal.image.svg.dark, /coding for 1,847 hrs since Oct 2024 · 38h 36m this week/)
  })

  it('credits WakaTime and GitHub in the footer only when they were used', () => {
    const footer = (blocks: Block[]) => JSON.stringify(blocks.find((block) => block.kind === 'footer'))
    assert.match(footer(build().blocks), /stats from .*WakaTime.* and .*GitHub.*, updated Dec 9, 2026/)
    assert.doesNotMatch(footer(build(parseProfile({ name: 'A', layout: ['footer'] }), false).blocks), /WakaTime|GitHub/)
    const githubOnly = buildBlocks({ profile: parseProfile({ name: 'A', layout: ['contributions', 'footer'] }), github: demoGitHub(), avatar: null, now })
    assert.match(footer(githubOnly.blocks), /stats from <a href=\\"https:\/\/github.com\\">GitHub<\/a>, updated/)
  })

  it('pairs the commit cards with any half card next to them', () => {
    const profile = parseProfile({ name: 'A', layout: ['overview', 'commit-clock', 'commit-days'] })
    const { blocks } = build(profile)
    assert.deepEqual(blocks.map(names), [['overview', 'commit-clock'], ['commit-days']])
    const [overview, clock] = (blocks[0] as Extract<Block, { kind: 'row' }>).images
    assert.equal(heightOf(overview!.svg.dark), heightOf(clock!.svg.dark))
  })

  it('embeds the fonts unless the profile asks for system fonts', () => {
    const svg = (font: string) => cardFiles(build(parseProfile({ name: 'A', font, layout: ['intro', 'contributions'] })).blocks)
    const inter = svg('inter')
    assert.match(inter.get('intro-dark.svg')!, /font-family: 'Inter'/)
    assert.match(inter.get('contributions-dark.svg')!, /font-family: 'JetBrains Mono'; font-style/)
    const system = svg('system')
    for (const card of system.values()) assert.doesNotMatch(card, /@font-face|'Inter'/)
  })
})

describe('toMarkdown', () => {
  it('writes <picture> elements with paths relative to the README, linked where set', () => {
    const markdown = toMarkdown(build().blocks, '../cards')
    assert.match(markdown, /^<!-- Generated by profile-readme-generator/)
    assert.match(markdown, /\n<div>\n {2}<a href="https:\/\/example\.com"><picture><source media="\(prefers-color-scheme: dark\)" srcset="\.\.\/cards\/intro-dark\.svg"><img alt="Hi, I'm Alex Rivera\. Backend engineer in Lisbon, Portugal\." src="\.\.\/cards\/intro-light\.svg" width="100%" align="top"><\/picture><\/a>\n<\/div>\n/)
    assert.match(markdown, /<a href="mailto:alex@example\.com">/)
    assert.match(markdown, /src="\.\.\/cards\/overview-light\.svg" width="49\.95%" align="top"/)
    assert.match(markdown, /src="\.\.\/cards\/link-github-light\.svg" height="54" align="top"/)
    assert.doesNotMatch(markdown, /<a href="[^"]*">\s*<picture>\s*<source[^>]*overview-dark/)
  })

  it('leaves no whitespace after the image inside a link, which GitHub underlines', () => {
    const markdown = toMarkdown(build().blocks, 'profile-cards')
    assert.match(markdown, /src="profile-cards\/link-github-light\.svg" height="54" align="top"><\/picture><\/a>\n/)
    assert.doesNotMatch(markdown, /\s(<\/picture>)?<\/a>/)
  })

  it('puts every card block in a <div> and joins a pair with nothing GitHub would render between them', () => {
    const markdown = toMarkdown(build().blocks, 'profile-cards')
    assert.doesNotMatch(markdown, /<p[^>]*>\s*(<a [^>]*>)?<picture>/)
    assert.match(markdown, /overview-light\.svg" width="49\.95%" align="top"><\/picture><!--\n {2}--><picture>/)
    // Link buttons keep a space between them so they wrap on narrow screens.
    assert.match(markdown, /link-website-light\.svg" height="54" align="top"><\/picture><\/a>\n {2}<a href="https:\/\/github\.com\/example">/)
  })

  it('escapes attributes and keeps markdown blocks as written', () => {
    const profile = parseProfile({
      name: 'A "quoted" <name>',
      url: 'https://example.com/?a=1&b=2',
      layout: ['intro', { markdown: '### Hello & welcome' }],
    })
    const markdown = toMarkdown(build(profile, false).blocks, 'profile-cards')
    assert.match(markdown, /<a href="https:\/\/example\.com\/\?a=1&amp;b=2">/)
    assert.match(markdown, /alt="Hi, I'm A &quot;quoted&quot; &lt;name&gt;\."/)
    assert.match(markdown, /\n\n### Hello & welcome\n/)
  })
})

describe('output', () => {
  it('writes the README and cards and removes only stale card files', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'profile-readme-'))
    const settings = { outDir: dir, readmePath: 'README.md', cardsDir: 'profile-cards', preview: true }
    await writeOutput(planOutput(build().blocks, settings))
    const cardsDir = path.join(dir, 'profile-cards')
    await writeFile(path.join(cardsDir, 'notes.svg'), '<svg/>')
    await writeFile(path.join(cardsDir, 'project-3-dark.svg'), '<svg/>')

    const smaller = parseProfile({ name: 'A', layout: ['intro', 'footer'] })
    const { removed } = await writeOutput(planOutput(build(smaller, false).blocks, settings))
    assert.ok(removed.some((file) => file.endsWith('project-3-dark.svg')))
    assert.deepEqual((await readdir(cardsDir)).sort(), ['intro-dark.svg', 'intro-light.svg', 'notes.svg'])
    assert.deepEqual((await readdir(dir)).sort(), ['README.md', 'preview.html', 'profile-cards'])
  })

  it('links cards relative to a README in a subfolder', () => {
    const plan = planOutput(build().blocks, { outDir: '/repo', readmePath: 'docs/README.md', cardsDir: 'assets/cards', preview: false })
    assert.match(plan.readme.content, /srcset="\.\.\/assets\/cards\/intro-dark\.svg"/)
    assert.equal(plan.readme.path, path.join('/repo', 'docs/README.md'))
  })

  it('does not fail when the cards folder does not exist yet', async () => {
    assert.deepEqual(await removeStaleCards(path.join(tmpdir(), 'no-such-folder-xyz'), new Set()), [])
  })
})

describe('loadSettings', () => {
  it('applies defaults', () => {
    const settings = loadSettings([], {})
    assert.equal(settings.apiKey, undefined)
    assert.equal(settings.configPath, 'profile.json')
    assert.equal(settings.readmePath, 'README.md')
    assert.equal(settings.cardsDir, 'profile-cards')
    assert.equal(settings.outDir, '.')
    assert.equal(settings.githubToken, undefined)
  })

  it('reads a GitHub token from GITHUB_TOKEN, GH_TOKEN or GITHUB_PAT', () => {
    assert.equal(loadSettings([], { GH_TOKEN: 'a', GITHUB_PAT: 'b' }).githubToken, 'a')
    assert.equal(loadSettings([], { GITHUB_PAT: 'b' }).githubToken, 'b')
    assert.equal(loadSettings([], { GITHUB_TOKEN: 'c', GITHUB_PAT: 'b' }).githubToken, 'c')
  })

  it('reads the action inputs and CLI flags', () => {
    const settings = loadSettings(['--out', 'output', '--config', 'examples/profile.json', '--preview'], {
      WAKATIME_OAUTH_TOKEN: 'waka_tok_x',
      README_PATH: 'out/README.md',
      CARDS_DIR: 'out/cards/',
      GITHUB_REPOSITORY_OWNER: 'octocat',
      GITHUB_TOKEN: ' ghp_x ',
    })
    assert.equal(settings.githubToken, 'ghp_x')
    assert.equal(settings.apiKey, 'waka_tok_x')
    assert.equal(settings.configPath, 'examples/profile.json')
    assert.equal(settings.outDir, 'output')
    assert.equal(settings.readmePath, 'out/README.md')
    assert.equal(settings.cardsDir, 'out/cards')
    assert.equal(settings.githubOwner, 'octocat')
    assert.equal(settings.preview, true)
  })

  it('rejects paths outside the repository', () => {
    assert.throws(() => loadSettings([], { CARDS_DIR: '../elsewhere' }), ConfigError)
    assert.throws(() => loadSettings([], { CARDS_DIR: '/tmp/cards' }), ConfigError)
    assert.throws(() => loadSettings([], { CARDS_DIR: '.' }), ConfigError)
    assert.throws(() => loadSettings([], { README_PATH: 'cards/README.md', CARDS_DIR: 'cards' }), /must not be inside CARDS_DIR/)
  })
})
