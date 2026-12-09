import { formatDuration, formatInteger, formatPercent, formatUsd } from '../format.ts'
import { colorFor } from '../svg/colors.ts'
import {
  cardFrame,
  cells,
  CELLS_HEIGHT,
  emptyMessage,
  escapeXml,
  HALF_WIDTH,
  keySquare,
  n,
  PAD,
  revealX,
  SEGMENT,
  SEGMENT_GAP,
  segmentedMeter,
  segmentsFor,
  truncate,
} from '../svg/primitives.ts'
import type { Stats } from '../wakatime.ts'
import type { HalfCard } from './types.ts'

const CELLS_Y = 140
const MODELS_Y = 236
const MODEL_STEP = 26
const MAX_MODELS = 4
const EMPTY_HEIGHT = 140

function summarize(stats: Stats) {
  const aiLines = stats.ai_additions ?? 0
  const humanLines = stats.human_additions ?? 0
  const sessions = stats.ai_sessions ?? 0
  const aiCategory = stats.categories.find((category) => category.name.trim().toLowerCase() === 'ai coding')
  const models = (stats.ai_model_breakdown ?? [])
    .filter((model) => model.lines > 0)
    .sort((a, b) => b.lines - a.lines)
    .slice(0, MAX_MODELS)
  const empty = aiLines + humanLines === 0 && sessions === 0 && !aiCategory
  const naturalHeight = empty
    ? EMPTY_HEIGHT
    : models.length > 0
      ? MODELS_Y + (models.length - 1) * MODEL_STEP + 24
      : CELLS_Y + CELLS_HEIGHT + 24
  return { aiLines, humanLines, sessions, aiCategory, models, empty, naturalHeight }
}

/** AI-written vs hand-written lines, AI coding time, sessions and prompts, and lines per model. */
export const ai: HalfCard = {
  naturalHeight: ({ stats }) => summarize(stats).naturalHeight,

  render({ stats }, theme, { showAiCost }, height) {
    const { aiLines, humanLines, sessions, aiCategory, models, empty, naturalHeight } = summarize(stats)
    const cardHeight = height ?? naturalHeight
    const frame = { theme, height: cardHeight, title: 'AI-assisted coding', badge: 'last 7 days' }

    if (empty) {
      return cardFrame({
        ...frame,
        description: 'No AI-assisted coding in the last 7 days.',
        body: emptyMessage(HALF_WIDTH, (cardHeight + 52) / 2 + 4, 'No AI-assisted coding in the last 7 days'),
      })
    }

    const totalLines = aiLines + humanLines
    const aiFraction = totalLines > 0 ? aiLines / totalLines : 0
    const prompts = stats.ai_prompt_events_total ?? 0

    // Split meter: AI segments in the accent over a track that stands for the hand-written lines.
    const split = segmentsFor(HALF_WIDTH - PAD * 2)
    const lit = aiFraction > 0 ? Math.max(1, Math.round(aiFraction * split.count)) : 0
    const dash = `stroke-width="12" stroke-dasharray="${SEGMENT} ${SEGMENT_GAP}"`
    const splitMeter = `<line x1="${PAD}" y1="98" x2="${PAD + split.width}" y2="98" stroke="${theme.text}" stroke-opacity="${totalLines > 0 ? 0.45 : n(theme.ghost * 1.4)}" ${dash}/>${
      lit > 0 ? `<line x1="${PAD}" y1="98" x2="${PAD + lit * (SEGMENT + SEGMENT_GAP) - SEGMENT_GAP}" y2="98" stroke="${theme.accent}" ${dash}/>` : ''
    }${revealX({ x: PAD - 0.5, y: 91, width: split.width + 1, height: 14, steps: split.count, duration: 900, delay: 120, fill: theme.background })}`

    const extra = Math.max(0, cardHeight - naturalHeight)
    const cellsY = CELLS_Y + (models.length > 0 ? extra / 2 : extra)
    const modelsY = MODELS_Y + extra
    const maxModelLines = Math.max(1, ...models.map((model) => model.lines))

    const modelRows = models
      .map((model, index) => {
        const y = modelsY + index * MODEL_STEP
        const delay = 560 + index * 90
        return `
  <g class="fade" style="animation-delay:${delay}ms">
    ${keySquare(PAD, y - 9, colorFor('model', model.name, theme))}
    <text x="${PAD + 16}" y="${n(y)}" class="nm">${escapeXml(truncate(model.name, 12))}</text>
    <text x="${HALF_WIDTH - PAD}" y="${n(y)}" text-anchor="end" class="mt">${escapeXml(`${formatInteger(model.lines)} LINES`)}</text>
  </g>
  ${segmentedMeter({ x: 120, y: y - 8, width: 228, height: 6, fraction: model.lines / maxModelLines, color: index === 0 ? theme.accent : theme.text, opacity: index === 0 ? 1 : 0.8, theme, delay: delay + 80 })}`
      })
      .join('')

    const body = `
  <g class="fade" style="animation-delay:60ms">
    <text x="${PAD}" y="78" class="lbl">LINES WRITTEN BY AI</text>
    <text x="${HALF_WIDTH - PAD}" y="80" text-anchor="end" class="val" style="fill:${theme.accent}">${escapeXml(totalLines > 0 ? formatPercent(aiFraction * 100) : '—')}</text>
  </g>
  ${splitMeter}
  <g class="fade" style="animation-delay:320ms">
    ${keySquare(PAD, 118, theme.accent)}
    <text x="${PAD + 14}" y="126" class="mt">${escapeXml(`${formatInteger(aiLines)} BY AI`)}</text>
    <text x="${HALF_WIDTH - PAD - 14}" y="126" text-anchor="end" class="mt">${escapeXml(`${formatInteger(humanLines)} BY HAND`)}</text>
    ${keySquare(HALF_WIDTH - PAD - 8, 118, theme.text, 8, 0.45)}
  </g>
  ${cells(
    theme,
    [
      { label: 'AI time', value: aiCategory ? formatDuration(aiCategory.total_seconds) : '—', ...(aiCategory ? { note: formatPercent(aiCategory.percent) } : {}) },
      { label: 'Sessions', value: formatInteger(sessions) },
      { label: 'Prompts', value: formatInteger(prompts) },
      ...(showAiCost && stats.ai_model_total_cost !== undefined ? [{ label: 'Est. cost', value: formatUsd(stats.ai_model_total_cost) }] : []),
    ],
    { y: cellsY, delay: 380 },
  )}${modelRows}`

    const lineSummary =
      totalLines > 0
        ? `${formatInteger(aiLines)} lines written by AI and ${formatInteger(humanLines)} by hand (${formatPercent(aiFraction * 100)} AI)`
        : 'no lines written'

    return cardFrame({
      ...frame,
      description: `AI-assisted coding in the last 7 days: ${lineSummary}; ${aiCategory ? `${formatDuration(aiCategory.total_seconds)} of AI coding time; ` : ''}${formatInteger(sessions)} sessions and ${formatInteger(prompts)} prompts.`,
      body,
    })
  },
}
