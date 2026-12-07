import type { CSSProperties } from 'react'
import { tagKey } from '../src/tags.js'

/** Stable presentation across every paper and surface, independent of list order. */
export function tagStyle(tag: string): CSSProperties {
  let hash = 2166136261
  for (const character of tagKey(tag)) {
    hash ^= character.codePointAt(0)!
    hash = Math.imul(hash, 16777619)
  }
  return { '--pd-tag-hue': String((hash >>> 0) % 360) } as CSSProperties
}
