import type { FontName } from './fonts.ts'

/**
 * The "Instrument" look: flat panels with hairline borders and one accent color.
 * Every card is drawn twice, once per GitHub color mode, and the README picks one with <picture>.
 */

export type ThemeName = 'light' | 'dark'

export const THEME_NAMES: readonly ThemeName[] = ['light', 'dark']

export const ACCENT_NAMES = ['mono', 'signal', 'cobalt', 'mint'] as const
export type AccentName = (typeof ACCENT_NAMES)[number]

interface Mode {
  /** Card background. */
  background: string
  /** Inset surfaces: tags, the LED panel. */
  panel: string
  /** The terminal window. */
  window: string
  /** Hairline borders and rules. */
  line: string
  text: string
  muted: string
  /** Opacity of unlit LED dots and empty meter segments, drawn in the text color. */
  ghost: number
}

const MODES: Record<ThemeName, Mode> = {
  dark: {
    background: '#0b0b0c',
    panel: '#121214',
    window: '#0f0f11',
    line: '#27272b',
    text: '#ededed',
    muted: '#8b8b91',
    ghost: 0.075,
  },
  light: {
    background: '#f7f7f4',
    panel: '#efefea',
    window: '#fbfbf9',
    line: '#dadad3',
    text: '#161616',
    muted: '#67675f',
    ghost: 0.09,
  },
}

const ACCENTS: Record<AccentName, Record<ThemeName, string>> = {
  mono: { dark: MODES.dark.text, light: MODES.light.text },
  signal: { dark: '#ff6a1a', light: '#df520b' },
  cobalt: { dark: '#5b8cff', light: '#2357e6' },
  mint: { dark: '#3ee0a0', light: '#0b8f5a' },
}

export interface Theme extends Mode {
  name: ThemeName
  accent: string
  /** Text on an accent fill, e.g. the primary link button. */
  onAccent: string
  /** Embedded Inter + JetBrains Mono, or the viewer's system fonts. */
  font: FontName
}

export function makeTheme(name: ThemeName, accent: AccentName, font: FontName = 'inter'): Theme {
  const mode = MODES[name]
  const onAccent = accent === 'mono' ? mode.background : name === 'dark' ? '#0b0b0c' : '#ffffff'
  return { name, ...mode, accent: ACCENTS[accent][name], onAccent, font }
}
