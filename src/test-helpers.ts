import assert from 'node:assert/strict'
import { CARD_MARGIN } from './svg/primitives.ts'

/** Checks that a rendered card is well-formed SVG with no broken values. */
export function assertWellFormed(card: string, label: string): void {
  assert.ok(card.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), `${label}: starts with <svg>`)
  assert.ok(card.trimEnd().endsWith('</svg>'), `${label}: ends with </svg>`)
  // Embedded fonts and images are base64, which can spell "NaN" by chance.
  const svg = card.replace(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g, 'data:')
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|\[object /, `${label}: no broken values`)
  // Every "&" must start an entity; a raw "&" breaks the XML.
  assert.doesNotMatch(svg, /&(?!(amp|lt|gt|quot|apos);)/, `${label}: no unescaped &`)
  // Tags must balance, apart from self-closing ones.
  const opened = (svg.match(/<(?![/!?])[a-zA-Z]+(?:[^>]*[^/>])?>/g) ?? []).length
  const closed = (svg.match(/<\/[a-zA-Z]+>/g) ?? []).length
  assert.equal(opened, closed, `${label}: balanced tags`)
}

/** The height of a rendered card, without the clear margin its SVG has around it. */
export const heightOf = (svg: string): number => Number(/^<svg[^>]* height="([\d.]+)"/.exec(svg)?.[1]) - CARD_MARGIN * 2
