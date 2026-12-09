export type ThemeName = 'light' | 'dark'

export const THEME_NAMES: readonly ThemeName[] = ['light', 'dark']

export interface Theme {
  name: ThemeName
  /** Card background gradient, top-left → bottom-right. */
  background: readonly [string, string]
  /** Accent gradient used for titles, the border and the hero number. */
  accent: readonly [string, string, string]
  text: string
  muted: string
  divider: string
  track: string
  trackOpacity: number
  tileFill: string
  tileFillOpacity: number
  tileStroke: string
  tileStrokeOpacity: number
  borderOpacity: number
  glowOpacity: number
  /** Color for hand-written lines on the AI card. */
  human: string
}

export const THEMES: Record<ThemeName, Theme> = {
  dark: {
    name: 'dark',
    background: ['#0d1117', '#13172b'],
    accent: ['#c084fc', '#f472b6', '#22d3ee'],
    text: '#e6edf3',
    muted: '#8b949e',
    divider: '#30363d',
    track: '#ffffff',
    trackOpacity: 0.08,
    tileFill: '#ffffff',
    tileFillOpacity: 0.035,
    tileStroke: '#ffffff',
    tileStrokeOpacity: 0.09,
    borderOpacity: 0.55,
    glowOpacity: 0.22,
    human: '#fbbf24',
  },
  light: {
    name: 'light',
    background: ['#ffffff', '#f7f4ff'],
    accent: ['#7c3aed', '#db2777', '#0891b2'],
    text: '#1f2328',
    muted: '#59636e',
    divider: '#d1d9e0',
    track: '#1f2328',
    trackOpacity: 0.07,
    tileFill: '#8b5cf6',
    tileFillOpacity: 0.045,
    tileStroke: '#1f2328',
    tileStrokeOpacity: 0.08,
    borderOpacity: 0.45,
    glowOpacity: 0.13,
    human: '#d97706',
  },
}
