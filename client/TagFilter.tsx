import { useEffect, useId, useRef, useState } from 'react'
import type { TagCount } from '../src/tags.js'
import { matchesTagName, tagKey } from '../src/tags.js'
import { useT } from './i18n.js'
import { IconClose, IconSearch } from './icons.js'
import { tagStyle } from './tagStyle.js'

export function TagFilter({ tags, selected, onChange }: {
  tags: readonly TagCount[]
  selected: readonly string[]
  onChange: (tags: string[]) => void
}) {
  const t = useT(), id = useId()
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false), [search, setSearch] = useState('')
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const remove = (tag: string) => onChange(selected.filter((item) => tagKey(item) !== tagKey(tag)))
  const visible = tags.filter((item) => matchesTagName(item.tag, search))
  return <div ref={root} className="pd-tag-filter" onKeyDown={(event) => {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus() }
  }}>
    <div className="pd-tag-filter-anchor"><button ref={trigger} type="button" className="pd-tag-filter-trigger" aria-expanded={open} aria-controls={id} aria-haspopup="dialog" onClick={() => { setOpen((value) => !value); setSearch('') }}>
      <IconSearch size={14} /><span>{selected.length ? t('tags.selectedCount', { n: selected.length }) : t('tags.filter')}</span><span aria-hidden="true">⌄</span>
    </button>
    {open ? <div id={id} className="pd-tag-filter-panel" role="dialog" aria-label={t('tags.filter')}>
      <label className="pd-tag-filter-search"><IconSearch size={14} /><input autoFocus type="search" placeholder={t('tags.search')} aria-label={t('tags.search')} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <div className="pd-tag-filter-options" role="group" aria-label={t('tags.options')}>
        {visible.map(({ tag, count }) => <label className="pd-tag-filter-option" key={tagKey(tag)}><input type="checkbox" checked={selected.some((item) => tagKey(item) === tagKey(tag))} onChange={(event) => event.target.checked ? onChange([...selected, tag]) : remove(tag)} /><span className="pd-tag pd-tag-hue" style={tagStyle(tag)}>{tag}</span><small>{t('tags.paperCount', { n: count })}</small></label>)}
        {!visible.length ? <p className="pd-field-hint">{t(tags.length ? 'tags.noMatch' : 'tags.empty')}</p> : null}
      </div>
      <footer><span>{t('tags.matchAll')}</span><button type="button" className="pd-tag-clear" disabled={!selected.length} onClick={() => onChange([])}>{t('tags.clear')}</button></footer>
    </div> : null}</div>
    {selected.length ? <div className="pd-tag-filter-selected"><span className="pd-tag-filter-hint">{t('tags.matchAll')}</span>{selected.map((tag) => <button type="button" key={tagKey(tag)} className="pd-tag pd-tag-hue pd-tag-button" style={tagStyle(tag)} aria-label={t('tags.remove', { tag })} title={t('tags.remove', { tag })} onClick={() => remove(tag)}>{tag}<IconClose size={10} /></button>)}<button type="button" className="pd-tag-clear" onClick={() => onChange([])}>{t('tags.clear')}</button></div> : null}
  </div>
}
