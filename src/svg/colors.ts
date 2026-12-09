import type { Theme } from './theme.ts'

/** Colors from GitHub Linguist, keyed by the lowercased WakaTime language name. */
const LANGUAGE_COLORS: Record<string, string> = {
  typescript: '#3178c6',
  javascript: '#f1e05a',
  python: '#3572a5',
  java: '#b07219',
  kotlin: '#a97bff',
  go: '#00add8',
  rust: '#dea584',
  c: '#555555',
  'c++': '#f34b7d',
  'c#': '#178600',
  ruby: '#701516',
  php: '#4f5d95',
  swift: '#f05138',
  'objective-c': '#438eff',
  dart: '#00b4ab',
  scala: '#c22d40',
  groovy: '#4298b8',
  elixir: '#6e4a7e',
  erlang: '#b83998',
  haskell: '#5e5086',
  clojure: '#db5855',
  lua: '#000080',
  r: '#198ce7',
  julia: '#a270ba',
  perl: '#0298c3',
  zig: '#ec915c',
  html: '#e34c26',
  css: '#563d7c',
  scss: '#c6538c',
  sass: '#a53b70',
  less: '#1d365d',
  'vue.js': '#41b883',
  vue: '#41b883',
  svelte: '#ff3e00',
  astro: '#ff5a03',
  jsx: '#f1e05a',
  tsx: '#3178c6',
  bash: '#89e051',
  shell: '#89e051',
  'shell script': '#89e051',
  zsh: '#89e051',
  powershell: '#012456',
  sql: '#e38c00',
  graphql: '#e10098',
  docker: '#384d54',
  dockerfile: '#384d54',
  terraform: '#844fba',
  hcl: '#844fba',
  nix: '#7e7eff',
  makefile: '#427819',
  'jupyter notebook': '#da5b0b',
  solidity: '#aa6746',
  markdown: '#083fa1',
  json: '#292929',
  yaml: '#cb171e',
  xml: '#0060ac',
  toml: '#9c4221',
}

const EDITOR_COLORS: Record<string, string> = {
  'claude code': '#d97757',
  'vs code': '#007acc',
  'visual studio code': '#007acc',
  'visual studio': '#5c2d91',
  cursor: '#7c6cf2',
  windsurf: '#09b6a2',
  zed: '#2f80ed',
  'intellij idea': '#fe315d',
  pycharm: '#21d789',
  webstorm: '#07c3f2',
  goland: '#0d7bf7',
  phpstorm: '#b345f1',
  rider: '#dd1265',
  clion: '#21d789',
  rubymine: '#fc2555',
  datagrip: '#22d88f',
  'android studio': '#3ddc84',
  xcode: '#147efb',
  vim: '#019733',
  neovim: '#57a143',
  emacs: '#7f5ab6',
  'sublime text': '#ff9800',
  'notepad++': '#90e59a',
  eclipse: '#2c2255',
}

const OS_COLORS: Record<string, string> = {
  mac: '#a78bfa',
  macos: '#a78bfa',
  windows: '#38bdf8',
  linux: '#fbbf24',
  ubuntu: '#e95420',
  android: '#3ddc84',
  ios: '#9ca3af',
  wsl: '#38bdf8',
}

const MODEL_COLORS: Record<string, string> = {
  opus: '#d97757',
  sonnet: '#e9a06d',
  haiku: '#f2c49b',
  claude: '#d97757',
}

/** Frameworks, databases and tools for the stack and project tags. Languages fall back to LANGUAGE_COLORS. */
const TECH_COLORS: Record<string, string> = {
  react: '#61dafb',
  'next.js': '#000000',
  'nuxt.js': '#00dc82',
  'node.js': '#5fa04e',
  express: '#000000',
  angular: '#dd0031',
  svelte: '#ff3e00',
  'tailwind css': '#06b6d4',
  django: '#092e20',
  flask: '#000000',
  fastapi: '#009688',
  spring: '#6db33f',
  'spring boot': '#6db33f',
  'spring mvc': '#6db33f',
  'spring ai': '#6db33f',
  hibernate: '#59666c',
  javafx: '#e76f00',
  grpc: '#3aa8a3',
  antlr: '#e04d37',
  postgresql: '#4169e1',
  postgres: '#4169e1',
  mysql: '#4479a1',
  sqlite: '#003b57',
  mongodb: '#47a248',
  redis: '#ff4438',
  kafka: '#231f20',
  rabbitmq: '#ff6600',
  elasticsearch: '#005571',
  clickhouse: '#faff69',
  docker: '#2496ed',
  kubernetes: '#326ce5',
  aws: '#ff9900',
  gcp: '#4285f4',
  'google cloud': '#4285f4',
  azure: '#0078d4',
  terraform: '#844fba',
  nginx: '#009639',
  linux: '#fcc624',
  git: '#f05032',
  'github actions': '#2088ff',
  jenkins: '#d24939',
  firebase: '#ffca28',
  vercel: '#000000',
  opentelemetry: '#f5a800',
  grafana: '#f46800',
}

const FALLBACK_PALETTE = [
  '#a855f7',
  '#06b6d4',
  '#ec4899',
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#f43f5e',
  '#84cc16',
  '#14b8a6',
  '#eab308',
]

export type ColorKind = 'language' | 'editor' | 'os' | 'model' | 'tech'

const KNOWN: Record<ColorKind, Record<string, string>> = {
  language: LANGUAGE_COLORS,
  editor: EDITOR_COLORS,
  os: OS_COLORS,
  model: MODEL_COLORS,
  tech: { ...EDITOR_COLORS, ...LANGUAGE_COLORS, ...TECH_COLORS },
}

/** Stable string hash (FNV-1a) so an unknown name always gets the same fallback color. */
function hash(text: string): number {
  let value = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i)
    value = Math.imul(value, 0x01000193)
  }
  return value >>> 0
}

function knownColor(kind: ColorKind, name: string): string | undefined {
  const key = name.trim().toLowerCase()
  const table = KNOWN[kind]
  if (table[key]) return table[key]
  // Model names often carry versions ("claude-opus-4"), so match by family.
  if (kind === 'model') {
    return Object.entries(table).find(([family]) => key.includes(family))?.[1]
  }
  if (kind === 'editor') {
    if (key.startsWith('vs code') || key.includes('visual studio code')) return EDITOR_COLORS['vs code']
  }
  return undefined
}

function parseHex(color: string): [number, number, number] {
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  const n = Number.parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
function luminance(color: string): number {
  const [r, g, b] = parseHex(color).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function mix(color: string, target: string, amount: number): string {
  const a = parseHex(color)
  const b = parseHex(target)
  return toHex([0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * amount) as [number, number, number])
}

/** Lightens very dark colors on the dark theme and darkens very light ones on the light theme. */
export function ensureContrast(color: string, theme: Theme): string {
  const lum = luminance(color)
  if (theme.name === 'dark' && lum < 0.06) return mix(color, '#ffffff', 0.55)
  if (theme.name === 'light' && lum > 0.75) return mix(color, '#000000', 0.3)
  return color
}

export function colorFor(kind: ColorKind, name: string, theme: Theme): string {
  const base = knownColor(kind, name) ?? FALLBACK_PALETTE[hash(`${kind}:${name.toLowerCase()}`) % FALLBACK_PALETTE.length]!
  return ensureContrast(base, theme)
}
