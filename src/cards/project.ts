import type { Project } from '../profile.ts'
import { colorFor } from '../svg/colors.ts'
import { cardFrame, delayStyle, escapeXml, fitText, HALF_WIDTH, PAD, tagFlow, wrapText } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'

export const PROJECT_HEIGHT = 200
const CONTENT_WIDTH = HALF_WIDTH - PAD * 2

/** A featured project: name, a two-line description and tags. Always the same height, so pairs line up. */
export function renderProject(project: Project, theme: Theme): string {
  const name = fitText(theme, project.name, project.url ? CONTENT_WIDTH - 32 : CONTENT_WIDTH, { size: 20, weight: 700, letterSpacing: -0.01 })
  const description = project.description ? wrapText(theme, project.description, CONTENT_WIDTH, { size: 14 }, 2) : []
  const arrow = project.url
    ? `<path d="M444 86l10-10m-7 0h7v7" stroke="${theme.accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
    : ''

  // Only the tags that fit on one line.
  const tags = tagFlow(
    theme,
    project.tags.map((label) => ({ label, color: colorFor('tech', label, theme) })),
    { x: PAD, y: PROJECT_HEIGHT - 50, maxX: HALF_WIDTH - PAD, delay: 240, step: 70, maxRows: 1 },
  )

  const body = `
  <g class="fade"${delayStyle(80)}><text x="${PAD}" y="88" class="val">${escapeXml(name)}</text>${arrow}</g>
  <g class="fade"${delayStyle(160)}>${description.map((line, index) => `<text x="${PAD}" y="${116 + index * 20}" class="bio">${escapeXml(line)}</text>`).join('')}</g>
  ${tags.svg}`

  return cardFrame({
    theme,
    height: PROJECT_HEIGHT,
    title: 'Project',
    badge: project.badge ?? '',
    description: `${project.name}${project.description ? `: ${project.description}` : ''}${project.tags.length ? ` (${project.tags.join(', ')})` : ''}`,
    body,
  })
}
