import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { renderAi } from './cards/ai.ts'
import { renderEditors } from './cards/editors.ts'
import { renderLanguages } from './cards/languages.ts'
import { renderOverview } from './cards/overview.ts'
import type { CardInput, CardRenderer } from './cards/types.ts'
import type { CardName, Config } from './config.ts'
import { THEME_NAMES, THEMES, type ThemeName } from './svg/theme.ts'
import { getAllTimeSinceToday, getLast7DaysStats } from './wakatime.ts'

const RENDERERS: Record<CardName, CardRenderer> = {
  overview: renderOverview,
  languages: renderLanguages,
  editors: renderEditors,
  ai: renderAi,
}

export interface RenderedCard {
  card: CardName
  theme: ThemeName
  fileName: string
  svg: string
}

export async function fetchCardInput(apiKey: string, now = new Date()): Promise<CardInput> {
  const [allTime, stats] = await Promise.all([getAllTimeSinceToday(apiKey), getLast7DaysStats(apiKey)])
  return { allTime, stats, now }
}

/** Renders every selected card in both themes. */
export function renderCards(input: CardInput, config: Pick<Config, 'cards' | 'languagesCount' | 'excludeLanguages' | 'showAiCost'>): RenderedCard[] {
  return config.cards.flatMap((card) =>
    THEME_NAMES.map((theme) => ({
      card,
      theme,
      fileName: `${card}-${theme}.svg`,
      svg: RENDERERS[card](input, THEMES[theme], config),
    })),
  )
}

/** A local page that shows every card on light and dark backgrounds, for checking the design. */
export function previewHtml(cards: RenderedCard[]): string {
  const section = (theme: ThemeName, background: string) => `
  <section style="background:${background};padding:32px;border-radius:16px;margin-bottom:24px">
    <h2 style="color:${theme === 'dark' ? '#e6edf3' : '#1f2328'};margin:0 0 16px">${theme}</h2>
    <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
      ${cards
        .filter((card) => card.theme === theme)
        .map((card) => `<img src="${card.fileName}" alt="${card.card}" width="480">`)
        .join('\n      ')}
    </div>
  </section>`

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>WakaTime cards preview</title>
</head>
<body style="margin:0;padding:24px;font-family:system-ui,sans-serif;background:#888">
  ${section('light', '#ffffff')}
  ${section('dark', '#0d1117')}
</body>
</html>
`
}

/** Writes the SVGs (and optionally preview.html) and returns the paths written. */
export async function writeCards(cards: RenderedCard[], outputDir: string, preview: boolean): Promise<string[]> {
  const dir = path.resolve(outputDir)
  await mkdir(dir, { recursive: true })

  const files = cards.map((card) => ({ file: path.join(dir, card.fileName), content: card.svg }))
  if (preview) files.push({ file: path.join(dir, 'preview.html'), content: previewHtml(cards) })

  await Promise.all(files.map(({ file, content }) => writeFile(file, content, 'utf8')))
  return files.map(({ file }) => file)
}
