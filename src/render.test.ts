import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CARD_NAMES, ConfigError, loadConfig } from './config.ts'
import { demoInput, demoStats } from './demo-data.ts'
import { renderCards } from './generate.ts'
import { authHeader, type Stats } from './wakatime.ts'

const options = { cards: [...CARD_NAMES], languagesCount: 6, excludeLanguages: [], showAiCost: false }

function assertWellFormed(svg: string, label: string) {
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), `${label}: starts with <svg>`)
  assert.ok(svg.trimEnd().endsWith('</svg>'), `${label}: ends with </svg>`)
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|\[object /, `${label}: no broken values`)
  // Every "&" must start an entity; a raw "&" breaks the XML.
  assert.doesNotMatch(svg, /&(?!(amp|lt|gt|quot|apos);)/, `${label}: no unescaped &`)
}

describe('renderCards', () => {
  it('renders every card in both themes', () => {
    const cards = renderCards(demoInput(), options)
    assert.equal(cards.length, CARD_NAMES.length * 2)
    assert.deepEqual(
      cards.map((card) => card.fileName),
      CARD_NAMES.flatMap((name) => [`${name}-light.svg`, `${name}-dark.svg`]),
    )
    for (const card of cards) assertWellFormed(card.svg, card.fileName)
  })

  it('escapes names from the API', () => {
    const input = demoInput({
      languages: [{ ...demoStats().languages[0]!, name: 'C<&>"' }],
      editors: [{ ...demoStats().editors[0]!, name: "Tom's <Editor>" }],
    })
    for (const card of renderCards(input, options)) {
      assertWellFormed(card.svg, card.fileName)
      assert.doesNotMatch(card.svg, /C<&>|<Editor>/)
    }
    const languages = renderCards(input, { ...options, cards: ['languages'] })[0]!.svg
    assert.match(languages, /C&lt;&amp;&gt;&quot;/)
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
    const byName = Object.fromEntries(renderCards(input, options).map((card) => [card.fileName, card.svg]))
    for (const [file, svg] of Object.entries(byName)) assertWellFormed(svg, file)
    assert.match(byName['languages-dark.svg']!, /No coding activity in the last 7 days/)
    assert.match(byName['editors-dark.svg']!, /No coding activity in the last 7 days/)
    assert.match(byName['ai-dark.svg']!, /No AI-assisted coding in the last 7 days/)
    assert.match(byName['overview-dark.svg']!, /—/)
  })

  it('treats missing AI fields as no AI activity', () => {
    const { ai_additions, human_additions, ai_sessions, ai_prompt_events_total, ai_model_breakdown, ...stats } =
      demoStats({ categories: [] })
    void [ai_additions, human_additions, ai_sessions, ai_prompt_events_total, ai_model_breakdown]
    const input = { ...demoInput(), stats: stats as Stats }
    const svg = renderCards(input, { ...options, cards: ['ai'] })[0]!.svg
    assertWellFormed(svg, 'ai')
    assert.match(svg, /No AI-assisted coding/)
  })

  it('shows the estimated cost only when enabled', () => {
    const hidden = renderCards(demoInput(), { ...options, cards: ['ai'] })[0]!.svg
    const shown = renderCards(demoInput(), { ...options, cards: ['ai'], showAiCost: true })[0]!.svg
    assert.doesNotMatch(hidden, /EST\. COST/)
    assert.match(shown, /EST\. COST/)
    assert.match(shown, /\$96/)
  })

  it('leaves out excluded languages', () => {
    const svg = renderCards(demoInput(), { ...options, cards: ['languages'], excludeLanguages: ['typescript'] })[0]!.svg
    assert.doesNotMatch(svg, />TypeScript</)
    assert.match(svg, />Go</)
  })
})

describe('loadConfig', () => {
  const env = { WAKATIME_API_KEY: 'waka_test' }

  it('applies defaults', () => {
    const config = loadConfig([], env)
    assert.deepEqual(config.cards, [...CARD_NAMES])
    assert.equal(config.outputDir, 'output')
    assert.equal(config.languagesCount, 6)
    assert.deepEqual(config.excludeLanguages, [])
    assert.equal(config.showAiCost, false)
  })

  it('reads the action inputs', () => {
    const config = loadConfig([], {
      ...env,
      OUTPUT_DIR: 'wakatime',
      CARDS: 'AI, overview,ai',
      LANGUAGES_COUNT: '4',
      EXCLUDE_LANGUAGES: 'Markdown, JSON\nYAML',
      SHOW_AI_COST: 'true',
    })
    assert.equal(config.outputDir, 'wakatime')
    assert.deepEqual(config.cards, ['ai', 'overview'])
    assert.equal(config.languagesCount, 4)
    assert.deepEqual(config.excludeLanguages, ['Markdown', 'JSON', 'YAML'])
    assert.equal(config.showAiCost, true)
  })

  it('falls back to WAKATIME_OAUTH_TOKEN', () => {
    assert.equal(loadConfig([], { WAKATIME_OAUTH_TOKEN: 'waka_tok_x' }).apiKey, 'waka_tok_x')
  })

  it('does not need a key in demo mode', () => {
    assert.equal(loadConfig(['--demo'], {}).apiKey, undefined)
  })

  it('rejects bad input with clear messages', () => {
    assert.throws(() => loadConfig([], {}), ConfigError)
    assert.throws(() => loadConfig([], { ...env, CARDS: '' }), /CARDS is empty/)
    assert.throws(() => loadConfig([], { ...env, CARDS: 'overview,projects' }), /Unknown card\(s\): projects/)
    assert.throws(() => loadConfig([], { ...env, LANGUAGES_COUNT: '0' }), /LANGUAGES_COUNT/)
    assert.throws(() => loadConfig([], { ...env, SHOW_AI_COST: 'maybe' }), /SHOW_AI_COST/)
  })
})

describe('authHeader', () => {
  it('sends OAuth tokens as Bearer', () => assert.equal(authHeader('waka_tok_abc'), 'Bearer waka_tok_abc'))
  it('sends API keys as Basic auth', () => assert.equal(authHeader('waka_abc'), `Basic ${btoa('waka_abc')}`))
})
