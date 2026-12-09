import { formatDuration, formatInteger, formatPercent, formatUsd } from '../format.ts'
import { colorFor } from '../svg/colors.ts'
import {
  barGradient,
  CONTENT_WIDTH,
  cardFrame,
  dot,
  emptyMessage,
  escapeXml,
  PAD,
  progressBar,
  stackedBar,
  tileRow,
  truncate,
  WIDTH,
} from '../svg/primitives.ts'
import type { CardRenderer } from './types.ts'

const MODELS_Y = 222
const MODEL_STEP = 24
const MAX_MODELS = 4

/** AI-written vs hand-written lines, AI coding time, sessions and prompts, and lines per model. */
export const renderAi: CardRenderer = ({ stats }, theme, { showAiCost }) => {
  const aiLines = stats.ai_additions ?? 0
  const humanLines = stats.human_additions ?? 0
  const totalLines = aiLines + humanLines
  const sessions = stats.ai_sessions ?? 0
  const prompts = stats.ai_prompt_events_total ?? 0
  const aiCategory = stats.categories.find((category) => category.name.trim().toLowerCase() === 'ai coding')
  const frame = { theme, title: 'AI-Assisted Coding', badge: 'last 7 days' }

  if (totalLines === 0 && sessions === 0 && !aiCategory) {
    return cardFrame({
      ...frame,
      height: 140,
      description: 'No AI-assisted coding in the last 7 days.',
      body: emptyMessage(92, 'No AI-assisted coding in the last 7 days'),
    })
  }

  const aiFraction = totalLines > 0 ? aiLines / totalLines : 0
  const split = stackedBar('ai-split', {
    x: PAD,
    y: 86,
    width: CONTENT_WIDTH,
    height: 12,
    segments: [
      { fraction: aiFraction, fill: 'url(#accent)' },
      { fraction: totalLines > 0 ? 1 - aiFraction : 0, fill: theme.human },
    ],
    theme,
    delay: 120,
  })

  const tiles = [
    {
      label: 'AI time',
      value: aiCategory ? formatDuration(aiCategory.total_seconds) : '—',
      ...(aiCategory ? { note: formatPercent(aiCategory.percent) } : {}),
    },
    { label: 'Sessions', value: formatInteger(sessions) },
    { label: 'Prompts', value: formatInteger(prompts) },
    ...(showAiCost && stats.ai_model_total_cost !== undefined
      ? [{ label: 'Est. cost', value: formatUsd(stats.ai_model_total_cost) }]
      : []),
  ]

  const models = (stats.ai_model_breakdown ?? [])
    .filter((model) => model.lines > 0)
    .sort((a, b) => b.lines - a.lines)
    .slice(0, MAX_MODELS)
  const maxModelLines = Math.max(1, ...models.map((model) => model.lines))
  const modelColors = models.map((model) => colorFor('model', model.name, theme))

  const modelRows = models
    .map((model, index) => {
      const y = MODELS_Y + index * MODEL_STEP
      const delay = 420 + index * 80
      return `
  <g class="fade" style="animation-delay:${delay}ms">
    ${dot(PAD + 5, y - 4.5, modelColors[index]!)}
    <text x="${PAD + 18}" y="${y}" class="name">${escapeXml(truncate(model.name, 12))}</text>
    ${progressBar({ x: 130, y: y - 8, width: 230, height: 7, fraction: model.lines / maxModelLines, fill: `url(#model-bar-${index})`, theme, delay: delay + 100 })}
    <text x="${WIDTH - PAD}" y="${y}" text-anchor="end" class="meta">${escapeXml(`${formatInteger(model.lines)} lines`)}</text>
  </g>`
    })
    .join('')

  const lineSummary =
    totalLines > 0
      ? `${formatInteger(aiLines)} lines written by AI and ${formatInteger(humanLines)} by hand (${formatPercent(aiFraction * 100)} AI)`
      : 'no lines written'

  const body = `
  <g class="fade" style="animation-delay:60ms">
    <text x="${PAD}" y="74" class="label">LINES WRITTEN BY AI</text>
    <text x="${WIDTH - PAD}" y="75" text-anchor="end" class="value" style="font-size:16px;fill:url(#accent)">${escapeXml(totalLines > 0 ? formatPercent(aiFraction * 100) : '—')}</text>
  </g>
  ${split.body}
  <g class="fade" style="animation-delay:220ms">
    ${dot(PAD + 4, 117.5, theme.accent[0], 4)}
    <text x="${PAD + 14}" y="122" class="meta">${escapeXml(`${formatInteger(aiLines)} by AI`)}</text>
    <text x="${WIDTH - PAD - 14}" y="122" text-anchor="end" class="meta">${escapeXml(`${formatInteger(humanLines)} by hand`)}</text>
    ${dot(WIDTH - PAD - 4, 117.5, theme.human, 4)}
  </g>
  ${tileRow(tiles, { y: 138, height: 56, theme, delay: 280 })}${modelRows}`

  const height = models.length > 0 ? MODELS_Y + (models.length - 1) * MODEL_STEP + 22 : 220

  return cardFrame({
    ...frame,
    height,
    description: `AI-assisted coding in the last 7 days: ${lineSummary}; ${aiCategory ? `${formatDuration(aiCategory.total_seconds)} of AI coding time; ` : ''}${formatInteger(sessions)} sessions and ${formatInteger(prompts)} prompts.`,
    defs: split.defs + modelColors.map((color, index) => barGradient(`model-bar-${index}`, color)).join(''),
    body,
  })
}

