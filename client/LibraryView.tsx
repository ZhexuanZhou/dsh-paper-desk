/**
 * Left pane of the PaperDesk page: search-driven paper list with status chips,
 * tag filter, sort control, import entry point and drag & drop affordances.
 * Purely presentational — all data and callbacks come from `App`.
 */
import { memo, useRef } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import type { PaperStatus, PaperSummary } from '../src/types.js'
import type { TagCount } from '../src/tags.js'
import { IconBook, IconCheck, IconImport } from './icons.js'
import { useT } from './i18n.js'
import { Button, Chip, EmptyState, IconButton, Menu, Spinner } from './ui.js'
import { tagStyle } from './tagStyle.js'
import { TagFilter } from './TagFilter.js'

export type SortKey = 'added' | 'title' | 'year' | 'updated'

const STATUS_FILTERS: readonly (PaperStatus | 'all')[] = ['all', 'unread', 'reading', 'read', 'archived']

function statusText(status: PaperStatus | 'all'): string {
  return status === 'all' ? 'status.all' : `status.${status}`
}

export interface LibraryViewProps {
  papers: readonly PaperSummary[]
  count: number
  loading: boolean
  error: string | null
  selectedId: string | null
  statusFilter: PaperStatus | 'all'
  tagFilter: readonly string[]
  tags: readonly TagCount[]
  sort: SortKey
  hasFilters: boolean
  importing: boolean
  width: number
  collapsed: boolean
  onToggleCollapsed: () => void
  onWidthChange: (width: number) => void
  onStatusFilter: (status: PaperStatus | 'all') => void
  onTagFilter: (tags: string[]) => void
  onRelatedTag: (tag: string) => void
  onSort: (sort: SortKey) => void
  onSelect: (id: string) => void
  onImport: () => void
  onRetry: () => void
  onCompare: () => void
  onRelations: () => void
}

function LibraryViewImpl(props: LibraryViewProps) {
  const t = useT()
  const {
    papers,
    count,
    loading,
    error,
    selectedId,
    statusFilter,
    tagFilter,
    tags,
    sort,
    hasFilters,
    importing,
    width,
    collapsed,
    onToggleCollapsed,
    onWidthChange,
    onStatusFilter,
    onTagFilter,
    onRelatedTag,
    onSort,
    onSelect,
    onImport,
    onRetry,
    onCompare,
    onRelations,
  } = props

  const sortOptions: { value: SortKey; label: string }[] = [
    { value: 'added', label: t('sort.added') },
    { value: 'updated', label: t('sort.updated') },
    { value: 'title', label: t('sort.title') },
    { value: 'year', label: t('sort.year') },
  ]

  const resizeFrameRef = useRef<number | null>(null)
  const sectionRef = useRef<HTMLElement | null>(null)
  const dragWidthRef = useRef(width)
  /**
   * Resize the pane by writing its width directly. Updating App state on every
   * pointermove re-rendered the whole library + reader (including the PDF
   * viewer) at 60fps and made dragging feel heavy; React only gets the final
   * width on pointerup.
   */
  const beginResize = (event: ReactPointerEvent<HTMLDivElement>): void => {
    event.preventDefault()
    const element = sectionRef.current
    if (element === null) return
    const startX = event.clientX
    const startWidth = width
    dragWidthRef.current = startWidth
    element.style.setProperty('--pd-list-width', `${startWidth}px`)

    const apply = (next: number): void => {
      dragWidthRef.current = next
      element.style.setProperty('--pd-list-width', `${next}px`)
    }
    const onMove = (moveEvent: PointerEvent): void => {
      if (resizeFrameRef.current !== null) return
      resizeFrameRef.current = window.requestAnimationFrame(() => {
        resizeFrameRef.current = null
        apply(Math.min(560, Math.max(240, startWidth + moveEvent.clientX - startX)))
      })
    }
    const onUp = (upEvent: PointerEvent): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      if (resizeFrameRef.current !== null) {
        window.cancelAnimationFrame(resizeFrameRef.current)
        resizeFrameRef.current = null
      }
      // Commit the pointer's final position even if its last animation frame was cancelled.
      apply(Math.min(560, Math.max(240, startWidth + upEvent.clientX - startX)))
      onWidthChange(dragWidthRef.current)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <section
      ref={sectionRef}
      id="pd-paper-list"
      className="pd-pane pd-pane-list"
      style={{ '--pd-list-width': `${width}px`, ...(collapsed ? { display: 'none' } : {}) } as CSSProperties}
      aria-label={t('list.title')}
    >
      <div className="pd-list-head">
        <div className="pd-list-title-row">
          <IconBook />
          <h2 className="pd-list-title">{t('list.title')}</h2>
          <span className="pd-list-count">{t('list.count', { n: count })}</span>
          <div className="pd-list-tools">
            {loading ? <Spinner size={12} label={t('list.loading')} /> : null}
            <Menu className="pd-list-sort"
              label={`${t('aria.sort')}：${sortOptions.find((option) => option.value === sort)?.label ?? ''}`}
              triggerLabel={sortOptions.find((option) => option.value === sort)?.label}
              icon={<span aria-hidden="true">⌄</span>}
              items={sortOptions.map((option) => ({
                id: option.value, label: option.label,
                icon: sort === option.value ? <IconCheck size={13} /> : <span style={{ width: 13 }} />,
                onSelect: () => onSort(option.value),
              }))} />
          </div>
        </div>
        <div className="pd-chips" role="group" aria-label={t('aria.statusFilter')}>
          {STATUS_FILTERS.map((status) => (
            <Chip
              key={status}
              active={status === statusFilter}
              onClick={() => onStatusFilter(status)}
              title={t(statusText(status))}
            >
              {t(statusText(status))}
            </Chip>
          ))}
        </div>
        <div className="pd-list-launchers">
          <Button size="sm" variant="ghost" onClick={onCompare}>
            {t('library.compare')}
          </Button>
          <Button size="sm" variant="ghost" onClick={onRelations}>
            {t('library.relations')}
          </Button>
        </div>
        <TagFilter tags={tags} selected={tagFilter} onChange={onTagFilter} />
      </div>

      <div className="pd-list-scroll">
        {error !== null ? (
          <div className="pd-detail-error" role="alert">
            <span>{t('list.error')}</span>
            <span>{error}</span>
            <Button size="sm" onClick={onRetry} loading={loading}>
              {t('common.retry')}
            </Button>
          </div>
        ) : null}

        {loading && papers.length === 0 && error === null ? (
          <div className="pd-loading-block">
            <Spinner size={14} label={t('list.loading')} />
            <span>{t('list.loading')}</span>
          </div>
        ) : null}

        {!loading && papers.length === 0 && error === null ? (
          hasFilters ? (
            <EmptyState title={t('list.filtered.title')} description={t('list.filtered.desc')} />
          ) : (
            <EmptyState
              icon={<IconBook size={20} />}
              title={t('list.empty.title')}
              description={t('list.empty.desc')}
              action={
                <Button variant="primary" icon={<IconImport />} onClick={onImport} loading={importing}>
                  {importing ? t('import.importing') : t('import.button')}
                </Button>
              }
            />
          )
        ) : null}

        {papers.length > 0 ? (
          <ul className="pd-list" role="list">
            {papers.map((paper) => (
              <li key={paper.id}>
                <div className="pd-row" data-active={paper.id === selectedId ? 'true' : 'false'}>
                <button
                  type="button"
                  className="pd-row-open"
                  aria-current={paper.id === selectedId ? 'true' : undefined}
                  onClick={() => onSelect(paper.id)}
                >
                  <span className="pd-row-top">
                    <span
                      className="pd-dot"
                      data-status={paper.status}
                      title={t(`status.${paper.status}`)}
                    />
                    <span className="pd-row-main">
                      <span className="pd-row-title">{paper.title}</span>
                      {paper.authors.length > 0 ? (
                        <span className="pd-row-authors">{paper.authors.join(', ')}</span>
                      ) : null}
                      <span className="pd-row-meta">
                        <span className="pd-row-status" data-status={paper.status}>{t(`status.${paper.status}`)}</span>
                        {paper.year !== null || paper.venue !== '' || (paper.pageCount !== null && paper.pageCount > 0) ? <span className="pd-row-meta-sep" aria-hidden="true">·</span> : null}
                        {paper.year !== null ? <span>{paper.year}</span> : null}
                        {paper.year !== null && paper.venue !== '' ? (
                          <span className="pd-row-meta-sep" aria-hidden="true">
                            ·
                          </span>
                        ) : null}
                        {paper.venue !== '' ? <span>{paper.venue}</span> : null}
                        {paper.pageCount !== null && paper.pageCount > 0 ? (
                          <>
                            {paper.year !== null || paper.venue !== '' ? (
                              <span className="pd-row-meta-sep" aria-hidden="true">
                                ·
                              </span>
                            ) : null}
                            <span>{t('list.pages', { n: paper.pageCount })}</span>
                          </>
                        ) : null}
                        {paper.rating > 0 ? (
                          <span className="pd-row-rating" title={t('reader.rating')}>
                            ★ {paper.rating}
                          </span>
                        ) : null}
                      </span>
                      {(paper.searchMatch ?? paper.notePreview) !== '' ? <span className="pd-row-note">{paper.searchMatch ?? paper.notePreview}</span> : null}
                    </span>
                  </span>
                </button>
                {paper.tags.length > 0 || paper.pdfEvicted ? <div className="pd-row-tags">
                  {paper.tags.slice(0, 4).map((tag) => <button type="button" key={`${paper.id}-${tag}`} className="pd-tag pd-tag-hue pd-tag-button" style={tagStyle(tag)} title={t('tags.related', { tag })} aria-label={t('tags.related', { tag })} onClick={() => onRelatedTag(tag)}>{tag}</button>)}
                  {paper.pdfEvicted ? <span className="pd-badge" data-kind="warn">{t('list.evicted')}</span> : null}
                </div> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}

      </div>

      <div className="pd-list-note">
        <span className="pd-list-note-line">
          <IconImport size={13} />
          {t('list.importHint')}
        </span>
      </div>
      <div className="pd-list-divider">
        <div className="pd-list-resizer" role="separator" aria-orientation="vertical"
          aria-label={t('list.resize')} onPointerDown={beginResize} title={t('list.resize')} />
        <IconButton className="pd-list-arrow" label={t('list.collapse')}
          onPointerDown={(event) => event.stopPropagation()} onClick={onToggleCollapsed}>
          <span aria-hidden="true">‹</span>
        </IconButton>
      </div>
    </section>
  )
}

/**
 * Ignore callback identity (App creates a few inline callbacks) but re-render
 * whenever data, filters or width change. This keeps typing in the global
 * search box from re-rendering the entire paper list.
 */
export const LibraryView = memo(LibraryViewImpl, (prev, next) => {
  for (const key of Object.keys(prev) as Array<keyof LibraryViewProps>) {
    const a = prev[key]
    const b = next[key]
    if (typeof a === 'function' || typeof b === 'function') continue
    if (a !== b) return false
  }
  return true
})
