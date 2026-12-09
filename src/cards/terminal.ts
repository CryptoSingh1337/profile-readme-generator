import { TOKEN_PATTERN, type TerminalCommand, type TerminalToken } from '../profile.ts'
import { cardFrame, delayStyle, escapeXml, fitText, FULL_WIDTH, META_TEXT, n, revealX } from '../svg/primitives.ts'
import type { Theme } from '../svg/theme.ts'

const TEXT_X = 48
/** One character of .tm text: 0.6em of 13.5px, in JetBrains Mono and in most system monospace fonts. */
const CHAR_WIDTH = 8.1
const TERMINAL_TEXT = { size: 13.5, mono: true }
const LINE = 22
const MAX_TEXT_WIDTH = FULL_WIDTH - TEXT_X * 2

export type TokenValues = Partial<Record<TerminalToken, string>>

/** Replaces `{token}` placeholders; unknown or missing ones are left as written. */
export function fillTokens(text: string, values: TokenValues): string {
  return text.replace(TOKEN_PATTERN, (match, token: string) => values[token as TerminalToken] ?? match)
}

/** A terminal window where each command types in and its output fades in after it. */
export function renderTerminal(terminal: { title: string; commands: TerminalCommand[] }, theme: Theme, tokens: TokenValues = {}): string {
  let y = 100
  let delay = 300
  let lines = ''
  const transcript: string[] = []

  for (const { command: rawCommand, output } of terminal.commands) {
    const command = fitText(theme, fillTokens(rawCommand, tokens), MAX_TEXT_WIDTH - 2 * CHAR_WIDTH, TERMINAL_TEXT)
    const length = [...command].length
    const typing = length * 70 + 100
    lines += `
  <g class="fade"${delayStyle(delay - 150)}><text x="${TEXT_X}" y="${y}" class="tm"><tspan style="fill:${theme.accent}">$</tspan> ${escapeXml(command)}</text></g>
  ${revealX({ x: TEXT_X + 2 * CHAR_WIDTH - 1, y: y - 14, width: length * CHAR_WIDTH + 4, height: 19, steps: length, duration: typing, delay, fill: theme.window })}`
    transcript.push(`$ ${command}`)
    delay += typing + 180
    y += LINE

    for (const rawLine of output) {
      const line = fitText(theme, fillTokens(rawLine, tokens), MAX_TEXT_WIDTH, TERMINAL_TEXT)
      lines += `
  <g class="fade"${delayStyle(delay)}><text x="${TEXT_X}" y="${y}" class="tm" style="fill-opacity:0.72">${escapeXml(line)}</text></g>`
      transcript.push(line)
      delay += 110
      y += LINE
    }
    y += 6
    delay += 250
  }

  lines += `
  <g class="fade"${delayStyle(delay - 150)}><text x="${TEXT_X}" y="${y}" class="tm"><tspan style="fill:${theme.accent}">$</tspan></text><rect class="blink" x="${n(TEXT_X + 2 * CHAR_WIDTH)}" y="${y - 13}" width="8" height="17" fill="${theme.accent}"/></g>`

  const height = y + 48
  const window = `
  <g class="fade">
    <rect x="24.5" y="24.5" width="${FULL_WIDTH - 49}" height="${height - 49}" rx="10" fill="${theme.window}" stroke="${theme.line}"/>
    ${[46, 62, 78].map((x) => `<circle cx="${x}" cy="45" r="4.5" stroke="${theme.muted}" stroke-opacity="0.7"/>`).join('')}
    <text x="${FULL_WIDTH / 2}" y="49" text-anchor="middle" class="mt">${escapeXml(fitText(theme, terminal.title, 600, META_TEXT))}</text>
    <line x1="25" y1="66.5" x2="${FULL_WIDTH - 25}" y2="66.5" stroke="${theme.line}"/>
  </g>`

  return cardFrame({
    theme,
    width: FULL_WIDTH,
    height,
    header: false,
    title: terminal.title,
    description: `Terminal: ${transcript.join(' / ')}`,
    body: window + lines,
  })
}
