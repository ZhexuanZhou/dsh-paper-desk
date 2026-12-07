/** Tag identity is case-insensitive; never infer synonyms or rewrite stored tags. */
export function tagKey(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase()
}

export function matchesTagName(tag: string, query: string): boolean {
  const name = tagKey(tag)
  return tagKey(query).split(/\s+/u).every((part) => name.includes(part))
}

export function hasAllTags(tags: readonly string[], selected: readonly string[]): boolean {
  const available = new Set(tags.map(tagKey))
  return selected.every((tag) => available.has(tagKey(tag)))
}

export interface TagCount { tag: string; count: number }
