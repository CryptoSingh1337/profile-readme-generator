import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { deriveInitials, expandLayout, githubNeeds, loadProfile, parseProfile, PROFILE_KEYS, ProfileError, wakaNeeds } from './profile.ts'

const parse = (raw: object) => parseProfile(raw, { file: 'profile.json' })

describe('parseProfile', () => {
  it('needs only a name and fills in defaults', () => {
    const profile = parse({ name: '  Ada Lovelace ' })
    assert.equal(profile.name, 'Ada Lovelace')
    assert.equal(profile.initials, 'AL')
    assert.equal(profile.logo, 'initials')
    assert.equal(profile.accent, 'mono')
    assert.deepEqual(profile.links, [])
    assert.deepEqual(profile.wakatime, {
      cards: ['overview', 'ai', 'languages', 'editors', 'daily'],
      languagesCount: 6,
      excludeLanguages: [],
      showAiCost: false,
    })
    assert.equal(profile.layoutIsDefault, true)
    assert.equal(profile.terminal, undefined)
    assert.equal(profile.font, 'inter')
    assert.equal(profile.timezone, undefined)
  })

  it('checks the timezone and font', () => {
    assert.equal(parse({ name: 'A', timezone: 'Asia/Kolkata' }).timezone, 'Asia/Kolkata')
    assert.equal(parse({ name: 'A', font: 'system' }).font, 'system')
    assert.throws(() => parse({ name: 'A', timezone: 'Mars/Olympus' }), /timezone must be a timezone name/)
    assert.throws(() => parse({ name: 'A', font: 'comic-sans' }), /font must be one of: inter, system/)
  })

  it('uses the repository owner as the GitHub login unless one is set', () => {
    assert.equal(parseProfile({ name: 'A' }, { githubOwner: 'octocat' }).github, 'octocat')
    assert.equal(parseProfile({ name: 'A', github: 'ada' }, { githubOwner: 'octocat' }).github, 'ada')
  })

  it('fills link labels and turns email addresses into mailto links', () => {
    const { links } = parse({
      name: 'A',
      links: [
        { type: 'email', url: 'a@example.com' },
        { type: 'website', url: 'https://www.example.com/me' },
        { type: 'github', url: 'https://github.com/a', label: 'Code', sublabel: '@a', primary: true },
      ],
    })
    assert.deepEqual(links, [
      { type: 'email', url: 'mailto:a@example.com', label: 'Email', primary: false },
      { type: 'website', url: 'https://www.example.com/me', label: 'example.com', primary: false },
      { type: 'github', url: 'https://github.com/a', label: 'Code', sublabel: '@a', primary: true },
    ])
  })

  it('gives a default terminal title', () => {
    const profile = parse({ name: 'Ada Lovelace', github: 'AdaL', terminal: { commands: [{ command: 'whoami' }] } })
    assert.equal(profile.terminal?.title, 'adal@profile: ~')
    assert.deepEqual(profile.terminal?.commands, [{ command: 'whoami', output: [] }])
  })

  it('rejects bad input with clear messages', () => {
    const cases: [object, RegExp][] = [
      [{}, /profile\.json: name is required/],
      [{ name: 'A', colour: 'red' }, /unknown key "colour"\. Allowed keys: \$schema, name/],
      [{ name: 'A', stack: [{ group: 'X', items: 'Go' }] }, /stack\[0\]\.items must be a list of strings/],
      [{ name: 'A', stack: [{ group: 'X', items: [] }] }, /stack\[0\]\.items must have at least one entry/],
      [{ name: 'A', links: [{ type: 'myspace', url: 'https://x.y' }] }, /links\[0\]\.type must be one of: github/],
      [{ name: 'A', links: [{ type: 'github', url: 'javascript:alert(1)' }] }, /links\[0\]\.url must start with https:\/\//],
      [{ name: 'A', links: [{ type: 'other', url: 'https://x.y' }] }, /links\[0\]\.label is required/],
      [{ name: 'A', links: [{ type: 'email', url: 'nope' }] }, /links\[0\]\.url must be an email address/],
      [{ name: 'A', projects: [{ name: 'p', url: 'ftp://x' }] }, /projects\[0\]\.url must start with https:\/\//],
      [{ name: 'A', accent: 'pink' }, /accent must be one of: mono, signal, cobalt, mint/],
      [{ name: 'A', logo: 'avatar' }, /logo must be one of: initials, photo, dots/],
      [{ name: 'A', initials: 'ABCD' }, /initials must be at most 3 characters/],
      [{ name: 'A', initials: 'A!' }, /initials must be 1 to 3 letters or digits/],
      [{ name: 'A', github: 'not a login' }, /github must be a GitHub username/],
      [{ name: 'A', wakatime: { cards: ['overview', 'commits'] } }, /wakatime\.cards has unknown card "commits"/],
      [{ name: 'A', wakatime: { languagesCount: 0 } }, /wakatime\.languagesCount must be a whole number from 1 to 12/],
      [{ name: 'A', layout: ['intro', 'hero'] }, /layout\[1\] is "hero", which is not a section/],
      [{ name: 'A', layout: [] }, /layout must have at least one section/],
      [{ name: 'A', terminal: { commands: [] } }, /terminal\.commands must have at least one command/],
      [{ name: 'A', terminal: { commands: [{ command: 'x', output: ['{weather}'] }] } }, /terminal\.commands\[0\]\.output\[0\] uses unknown token \{weather\}/],
    ]
    for (const [raw, message] of cases) assert.throws(() => parse(raw), (error: Error) => error instanceof ProfileError && message.test(error.message), String(message))
    assert.throws(() => parseProfile([]), /must contain a JSON object/)
  })
})

describe('deriveInitials', () => {
  it('takes the first and last word', () => assert.equal(deriveInitials('Saransh Kumar'), 'SK'))
  it('takes the capitals of a single word', () => assert.equal(deriveInitials('CryptoSingh1337'), 'CS'))
  it('drops accents', () => assert.equal(deriveInitials('Émile Zola'), 'EZ'))
  it('falls back when nothing is usable', () => assert.equal(deriveInitials('李'), 'HI'))
})

describe('layout and WakaTime needs', () => {
  it('expands "wakatime" into its cards', () => {
    const profile = parse({ name: 'A', wakatime: { cards: ['languages', 'overview'] }, layout: ['intro', 'wakatime', { markdown: 'hi' }] })
    assert.deepEqual(expandLayout(profile), ['intro', 'languages', 'overview', { markdown: 'hi' }])
    assert.equal(profile.layoutIsDefault, false)
  })

  it('expands "github" into the commit cards and the calendar', () => {
    assert.deepEqual(expandLayout(parse({ name: 'A', layout: ['github', 'footer'] })), ['commit-clock', 'commit-days', 'contributions', 'footer'])
    assert.deepEqual(expandLayout(parse({ name: 'A' })).slice(0, 10), [
      'intro',
      'links',
      'overview',
      'ai',
      'languages',
      'editors',
      'daily',
      'commit-clock',
      'commit-days',
      'contributions',
    ])
  })

  it('needs GitHub data only for its cards, and commit times only for the commit cards', () => {
    assert.deepEqual(githubNeeds(parse({ name: 'A', layout: ['intro'] })), { calendar: false, commits: false, reasons: [] })
    assert.deepEqual(githubNeeds(parse({ name: 'A', layout: ['contributions'] })), { calendar: true, commits: false, reasons: ['the contributions card'] })
    assert.equal(githubNeeds(parse({ name: 'A', layout: ['commit-days'] })).commits, true)
  })

  it('needs WakaTime only for its cards or terminal tokens', () => {
    assert.deepEqual(wakaNeeds(parse({ name: 'A', layout: ['intro'] })), { stats: false, summaries: false, reasons: [] })
    assert.deepEqual(wakaNeeds(parse({ name: 'A', layout: ['intro', 'terminal'], terminal: { commands: [{ command: 'x', output: ['{week_total}'] }] } })), {
      stats: true,
      summaries: false,
      reasons: ['terminal tokens'],
    })
    assert.equal(wakaNeeds(parse({ name: 'A' })).summaries, true)
    assert.equal(wakaNeeds(parse({ name: 'A', wakatime: { cards: ['overview'] } })).summaries, false)
  })
})

describe('files', () => {
  it('accepts examples/profile.json', async () => {
    const profile = await loadProfile('examples/profile.json')
    assert.equal(profile.name, 'Alex Rivera')
  })

  it('reports a missing file and invalid JSON clearly', async () => {
    await assert.rejects(loadProfile('does-not-exist.json'), /does-not-exist\.json not found/)
    const broken = path.join(await mkdtemp(path.join(tmpdir(), 'profile-')), 'profile.json')
    await writeFile(broken, '{ "name": "A", }')
    await assert.rejects(loadProfile(broken), /profile\.json is not valid JSON/)
  })

  it('keeps profile.schema.json in sync with the validator', async () => {
    const schema = JSON.parse(await readFile('profile.schema.json', 'utf8')) as { properties: Record<string, unknown>; required: string[] }
    assert.deepEqual(Object.keys(schema.properties).sort(), [...PROFILE_KEYS].sort())
    assert.deepEqual(schema.required, ['name'])
  })
})
