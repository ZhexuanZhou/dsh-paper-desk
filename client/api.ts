import type { ReportComment } from '../src/topicDiscussion.js'
import type { ReproductionSnapshot } from '../src/types.js'
/**
 * Typed client for the PaperDesk HTTP API (`/api/paper-desk/*`).
 * The only module in the browser half that performs fetch calls.
 */
import type {
  AnnotationDocument,
  AnnotationPatch,
  AssistPayload,
  AssistRequest,
  AssistTask,
  CardsDocument,
  ChatMessage,
  ChatsDocument,
  NewPaperChat,
  ComparisonSummary,
  CardContextTurn,
  NewNoteCard,
  NewRelation,
  NoteCard,
  PaperComparison,
  PaperRelation,
  RelationKind,
  RelationsDocument,
  CloudInfo,
  EffectiveSettings,
  ExtractedText,
  NoteAppendInput,
  NewAnnotation,
  NotesDocument,
  CitationSyncResult,
  NotesWriteResult,
  PaperDetail,
  PaperMeta,
  PaperStatus,
  PaperSummary,
  ScanDelta,
  SearchHit,
  StatusPayload,
  SyncStatus,
} from '../src/types.js'
import type { ResearchSnapshot, ResearchTopic } from '../src/types.js'
import type { DiscoveryProvider, DiscoveryResult } from '../src/types.js'

export interface DiscoveryScope {
  mode: 'incremental' | 'none'
  newIds: string[]
  neighborIds: string[]
  scopeIds: string[]
  totalPapers: number
  analyzedPapers: number
}

const BASE = '/api/paper-desk'

/** Every non-2xx response becomes this error with the server payload attached. */
export class ApiError extends Error {
  readonly status: number
  readonly payload: unknown

  constructor(status: number, message: string, payload: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

/** Settings file shape accepted by `POST /settings`. */
export interface SettingsPatch {
  libraryPath?: string
  language?: 'zh' | 'en'
  enrich?: boolean
  autoImportInbox?: boolean
  maxPdfBytes?: number
  citationSync?: boolean
}

/** `GET/POST /settings` payload. */
export interface SettingsPayload {
  /** Absolute path of `settings.json`. */
  file: string
  effective: EffectiveSettings
  /** Values actually present in the settings file (overrides only). */
  loaded: SettingsPatch
}

export interface PapersQuery {
  offset?: number
  q?: string
  tag?: string
  tags?: readonly string[]
  status?: PaperStatus | 'all'
  sort?: 'added' | 'title' | 'year' | 'updated'
  limit?: number
}

export interface PapersPayload {
  count: number
  papers: PaperSummary[]
  tags: { tag: string; count: number }[]
}

export interface ImportResult {
  id: string
  meta: PaperMeta
  duplicated: boolean
  enrichmentWarning?: string
}

export interface ConflictResolution {
  ok: boolean
  message?: string
  sync: SyncStatus
}

export interface InboxResult {
  imported: string[]
  papers: PaperSummary[]
}

export interface RevealResult {
  ok: boolean
  message?: string
}

async function readError(res: Response): Promise<ApiError> {
  let payload: unknown
  let message = `${res.status} ${res.statusText}`
  try {
    payload = await res.json()
    if (payload !== null && typeof payload === 'object' && 'error' in payload) {
      const value = (payload as { error: unknown }).error
      if (typeof value === 'string' && value.length > 0) message = value
    }
  } catch {
    // Non-JSON error body: keep the status line.
  }
  return new ApiError(res.status, message, payload)
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      accept: 'application/json',
      ...(init?.body !== undefined && typeof init.body === 'string'
        ? { 'content-type': 'application/json' }
        : {}),
      ...init?.headers,
    },
  })
  if (!res.ok) throw await readError(res)
  return (await res.json()) as T
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text.length > 0 ? `?${text}` : ''
}

export const api = {
  reproduction(id: string, libraryPath: string): Promise<ReproductionSnapshot> { return requestJson(`/reproduction${query({ id, libraryPath })}`) },
  saveReproduction(id: string, libraryPath: string, body: { markdown: string; expectedHash: string; instructions?: string; generationSourceHash?: string }): Promise<ReproductionSnapshot> {
    return requestJson(`/reproduction${query({ id, libraryPath })}`, { method: 'PUT', body: JSON.stringify(body) })
  },
  reproductionPrompt(id: string, libraryPath: string, body: { intent: 'generate' | 'discussion'; instructions?: string; question?: string; comments?: ReportComment[]; language: 'zh' | 'en' }): Promise<{ prompt: string; hash: string; sourceHash: string; instructions: string; excerptPages: number[]; textWarning: string | null }> {
    return requestJson(`/reproduction/prompt${query({ id, libraryPath })}`, { method: 'POST', body: JSON.stringify(body) })
  },
  exportReproduction(id: string, libraryPath: string, expectedHash: string, language: 'zh' | 'en'): Promise<{ markdown: string; hash: string }> {
    return requestJson(`/reproduction/export${query({ id, libraryPath, expectedHash, language })}`)
  },
  research(): Promise<ResearchSnapshot> { return requestJson('/research') },
  saveTopic(topic: Omit<ResearchTopic, 'id' | 'updatedAt'> & { id?: string }, baseHash: string): Promise<ResearchSnapshot> {
    return requestJson('/research', { method: 'POST', body: JSON.stringify({ ...topic, baseHash }) })
  },
  removeTopic(id: string, baseHash: string): Promise<ResearchSnapshot> { return requestJson('/research', { method: 'DELETE', body: JSON.stringify({ id, baseHash }) }) },
  topicPrompt(id: string, question: string, paperIds?: string[], includeAnalysis = true, intent: 'analysis' | 'discussion' = 'discussion', comments: ReportComment[] = []): Promise<{ prompt: string; inputHash: string; analysisHash: string }> { return requestJson('/research/prompt', { method: 'POST', body: JSON.stringify({ id, question, includeAnalysis, intent, comments, ...(paperIds ? { paperIds } : {}) }) }) },
  topicStatus(id: string, status: 'active' | 'completed', markRead: boolean, baseHash: string): Promise<ResearchSnapshot> { return requestJson('/research/status', { method: 'POST', body: JSON.stringify({ id, status, markRead, baseHash }) }) },
  saveTopicAnalysis(id: string, inputHash: string, paperIds: string[], markdown: string, expectedHash: string): Promise<ResearchSnapshot> { return requestJson('/research/analysis', { method: 'POST', body: JSON.stringify({ id, inputHash, paperIds, markdown, expectedHash }) }) },
  topicHistory(topicId: string, kind: string): Promise<{ hash: string; revisions: { id: string; createdAt: string; kind: string }[] }> { return requestJson(`/research/history${query({ topicId, kind })}`) },
  topicRevision(topicId: string, kind: string, id: string): Promise<{ content: string | null }> { return requestJson('/research/history', { method: 'POST', body: JSON.stringify({ topicId, kind, id }) }) },
  restoreTopicDocument(topicId: string, kind: string, id: string, expectedHash: string): Promise<ResearchSnapshot> { return requestJson('/research/history', { method: 'PUT', body: JSON.stringify({ topicId, kind, id, expectedHash }) }) },
  discover(q: string, provider: DiscoveryProvider = 'arxiv'): Promise<DiscoveryResult> { return requestJson(`/research/discover${query({ q, provider })}`) },
  subscribe(query: string, baseHash: string, provider: DiscoveryProvider = 'arxiv'): Promise<ResearchSnapshot> { return requestJson('/research/subscriptions', { method: 'POST', body: JSON.stringify({ query, provider, baseHash }) }) },
  unsubscribe(id: string, baseHash: string): Promise<ResearchSnapshot> { return requestJson('/research/subscriptions', { method: 'DELETE', body: JSON.stringify({ id, baseHash }) }) },
  checkSubscription(id: string, checkedAt: string, baseHash: string): Promise<ResearchSnapshot> { return requestJson('/research/subscriptions/check', { method: 'POST', body: JSON.stringify({ id, checkedAt, baseHash }) }) },
  /** Panel status: configuration, counts, cloud provider. */
  status(): Promise<StatusPayload> {
    return requestJson<StatusPayload>('/status')
  },

  settings(): Promise<SettingsPayload> {
    return requestJson<SettingsPayload>('/settings')
  },

  saveSettings(patch: SettingsPatch): Promise<SettingsPayload> {
    return requestJson<SettingsPayload>('/settings', {
      method: 'POST',
      body: JSON.stringify(patch),
    })
  },

  papers(params: PapersQuery = {}): Promise<PapersPayload> {
    return requestJson<PapersPayload>(
      `/papers${query({
        q: params.q,
        tag: params.tag,
        tags: params.tags?.length ? JSON.stringify(params.tags) : undefined,
        status: params.status === 'all' ? undefined : params.status,
        sort: params.sort,
        limit: params.limit,
        offset: params.offset,
      })}`,
    )
  },

  paper(id: string): Promise<PaperDetail> {
    return requestJson<PaperDetail>(`/paper${query({ id })}`)
  },

  /** Download and import a paper from an arXiv/PDF URL. */
  importUrl(url: string): Promise<ImportResult> {
    return requestJson<ImportResult>('/papers/url', {
      method: 'POST',
      body: JSON.stringify({ url }),
    })
  },

  patchPaper(id: string, patch: Partial<PaperMeta>, expected?: Partial<PaperMeta>, libraryPath?: string): Promise<{ meta: PaperMeta }> {
    return requestJson<{ meta: PaperMeta }>(`/paper${query({ id })}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...patch, ...(expected ? { expected } : {}), ...(libraryPath ? { libraryPath } : {}) }),
    })
  },

  metadataUndo(id: string): Promise<import('../src/types.js').MetadataUndo> {
    return requestJson(`/paper/undo${query({ id })}`)
  },

  undoMetadata(id: string, revisionId: string, expectedHash: string, libraryPath?: string): Promise<{ meta: PaperMeta; undo: import('../src/types.js').MetadataUndo }> {
    return requestJson(`/paper/undo${query({ id })}`, { method: 'POST', body: JSON.stringify({ revisionId, expectedHash, libraryPath }) })
  },

  deletePaper(id: string): Promise<{ trashed: string }> {
    return requestJson<{ trashed: string }>(`/paper${query({ id })}`, { method: 'DELETE' })
  },

  /** Import an uploaded PDF (drag & drop / file input). */
  async importUpload(file: File, enrich?: boolean): Promise<ImportResult> {
    const res = await fetch(`${BASE}/papers${query({ enrich: enrich === false ? '0' : '1' })}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/pdf',
        'x-file-name': encodeURIComponent(file.name),
        accept: 'application/json',
      },
      body: await file.arrayBuffer(),
    })
    if (!res.ok) throw await readError(res)
    return (await res.json()) as ImportResult
  },

  /** Import a PDF already on the Host (absolute path). */
  importPath(path: string, enrich?: boolean): Promise<ImportResult> {
    return requestJson<ImportResult>(
      `/papers${query({ path, enrich: enrich === false ? '0' : '1' })}`,
      { method: 'POST' },
    )
  },

  history(id: string, kind: import('../src/types.js').DocumentKind, libraryPath?: string): Promise<{ currentHash: string; versions: import('../src/types.js').RevisionSummary[] }> {
    return requestJson(`/history${query({ id, kind, libraryPath })}`)
  },
  historyVersion(id: string, kind: import('../src/types.js').DocumentKind, revisionId: string, libraryPath?: string): Promise<import('../src/types.js').Revision> {
    return requestJson(`/history/version${query({ id, kind, revisionId, libraryPath })}`)
  },
  restoreVersion(id: string, kind: import('../src/types.js').DocumentKind, revisionId: string, expectedHash: string, libraryPath?: string): Promise<{ ok: boolean; hash: string; changed: boolean }> {
    return requestJson(`/history/restore${query({ id, kind, libraryPath })}`, { method: 'POST', body: JSON.stringify({ revisionId, expectedHash }) })
  },

  notes(id: string): Promise<NotesDocument> {
    return requestJson<NotesDocument>(`/notes${query({ id })}`)
  },

  saveNotes(id: string, markdown: string, baseHash?: string): Promise<NotesWriteResult> {
    return requestJson<NotesWriteResult>(`/notes${query({ id })}`, {
      method: 'PUT',
      body: JSON.stringify({ markdown, baseHash }),
    })
  },

  appendNote(
    id: string,
    input: { section?: NoteAppendInput['section']; text: string; page?: number; by?: 'agent' | 'user' },
  ): Promise<NotesWriteResult> {
    return requestJson<NotesWriteResult>(`/notes/append${query({ id })}`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  enrichLlm(id: string): Promise<{ meta: PaperMeta; enrich: { ok: boolean; changed: string[]; message?: string } }> {
    return requestJson(`/enrich/llm${query({ id })}`, { method: 'POST' })
  },

  enrich(id: string): Promise<{ meta: PaperMeta; enrich: { ok: boolean; changed: string[]; source: string; message?: string } }> {
    return requestJson(`/enrich${query({ id })}`, { method: 'POST' })
  },

  text(id: string, force?: boolean): Promise<{ text: ExtractedText }> {
    return requestJson<{ text: ExtractedText }>(
      `/text${query({ id, force: force === true ? '1' : undefined })}`,
      { method: 'POST' },
    )
  },

  search(q: string, limit?: number): Promise<{ count: number; hits: SearchHit[] }> {
    return requestJson<{ count: number; hits: SearchHit[] }>(`/search${query({ q, limit })}`)
  },

  sync(): Promise<SyncStatus> {
    return requestJson<SyncStatus>('/sync')
  },

  scan(): Promise<{ delta: ScanDelta; lastScanAt: string | null }> {
    return requestJson<{ delta: ScanDelta; lastScanAt: string | null }>('/sync/scan', { method: 'POST' })
  },

  resolveConflict(relPath: string, action: 'use-conflict' | 'discard-conflict'): Promise<ConflictResolution> {
    return requestJson<ConflictResolution>('/sync/conflicts', {
      method: 'POST',
      body: JSON.stringify({ relPath, action }),
    })
  },

  downloadEvicted(relPath: string): Promise<{ ok: boolean; message?: string }> {
    return requestJson<{ ok: boolean; message?: string }>('/sync/download', {
      method: 'POST',
      body: JSON.stringify({ relPath }),
    })
  },

  importInbox(): Promise<InboxResult> {
    return requestJson<InboxResult>('/inbox', { method: 'POST' })
  },

  bibtex(ids?: string[]): Promise<string> {
    const suffix = ids !== undefined && ids.length > 0 ? query({ ids: ids.join(',') }) : ''
    return fetch(`${BASE}/bibtex${suffix}`).then(async (res) => {
      if (!res.ok) throw await readError(res)
      return res.text()
    })
  },

  assist(
    paperId: string,
    task: AssistTask,
    extra?: string,
    context?: { quote?: string; page?: number; question?: string },
  ): Promise<AssistPayload> {
    const body: AssistRequest = {
      paperId,
      task,
      extra,
      quote: context?.quote,
      page: context?.page,
      question: context?.question,
    }
    return requestJson<AssistPayload>('/assist', { method: 'POST', body: JSON.stringify(body) })
  },

  /* ── PDF annotations ───────────────────────────────────────────────── */

  annotations(id: string): Promise<AnnotationDocument> {
    return requestJson<AnnotationDocument>(`/annotations${query({ id })}`)
  },

  addAnnotation(id: string, input: NewAnnotation): Promise<AnnotationDocument> {
    return requestJson<AnnotationDocument>(`/annotations${query({ id })}`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateAnnotation(id: string, annotationId: string, patch: AnnotationPatch): Promise<AnnotationDocument> {
    return requestJson<AnnotationDocument>(`/annotations${query({ id, annotationId })}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteAnnotation(id: string, annotationId: string): Promise<AnnotationDocument> {
    return requestJson<AnnotationDocument>(`/annotations${query({ id, annotationId })}`, {
      method: 'DELETE',
    })
  },

  /* ── per-paper AI conversations ────────────────────────────────────── */

  chats(id: string): Promise<ChatsDocument> {
    return requestJson<ChatsDocument>(`/chats${query({ id })}`)
  },

  addChat(id: string, input: NewPaperChat): Promise<ChatsDocument> {
    return requestJson<ChatsDocument>(`/chats${query({ id })}`, { method: 'POST', body: JSON.stringify(input) })
  },

  updateChat(
    id: string,
    chatId: string,
    patch: { title?: string; messages?: ChatMessage[] },
  ): Promise<ChatsDocument> {
    return requestJson<ChatsDocument>(`/chats${query({ id, chatId })}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteChat(id: string, chatId: string): Promise<ChatsDocument> {
    return requestJson<ChatsDocument>(`/chats${query({ id, chatId })}`, { method: 'DELETE' })
  },

  /* ── note cards ────────────────────────────────────────────────────── */

  cards(id: string): Promise<CardsDocument> {
    return requestJson<CardsDocument>(`/cards${query({ id })}`)
  },

  addCard(id: string, input: NewNoteCard): Promise<CardsDocument> {
    return requestJson<CardsDocument>(`/cards${query({ id })}`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateCard(
    id: string,
    cardId: string,
    patch: Partial<Pick<NoteCard, 'title' | 'body' | 'tags' | 'pages' | 'context'>>,
    expectedUpdatedAt?: string,
  ): Promise<CardsDocument> {
    return requestJson<CardsDocument>(`/cards${query({ id, cardId })}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...patch, expectedUpdatedAt }),
    })
  },

  editCards(id: string, operations: readonly Record<string, unknown>[], expectedHash: string): Promise<CardsDocument> {
    return requestJson(`/cards/edit${query({ id })}`, { method: 'POST', body: JSON.stringify({ operations, expectedHash }) })
  },

  synthesizeCard(id: string, turns: readonly CardContextTurn[]): Promise<{ title: string; body: string; tags: string[]; pages: number[] }> {
    return requestJson<{ title: string; body: string; tags: string[]; pages: number[] }>(`/cards/synthesize${query({ id })}`, {
      method: 'POST',
      body: JSON.stringify({ turns }),
    })
  },

  summarizeCards(id: string): Promise<{ text: string }> {
    return requestJson<{ text: string }>(`/cards/summary${query({ id })}`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
  },

  deleteCard(id: string, cardId: string, expectedUpdatedAt?: string): Promise<CardsDocument> {
    return requestJson<CardsDocument>(`/cards${query({ id, cardId, expectedUpdatedAt })}`, { method: 'DELETE' })
  },

  /* ── paper relation graph ──────────────────────────────────────────── */

  relations(): Promise<RelationsDocument> {
    return requestJson<RelationsDocument>('/relations')
  },

  addRelation(input: NewRelation): Promise<RelationsDocument> {
    return requestJson<RelationsDocument>('/relations', { method: 'POST', body: JSON.stringify(input) })
  },

  updateRelation(
    relationId: string,
    patch: { kind?: RelationKind; label?: string; note?: string },
  ): Promise<RelationsDocument> {
    return requestJson<RelationsDocument>(`/relations${query({ relationId })}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteRelation(relationId: string): Promise<RelationsDocument> {
    return requestJson<RelationsDocument>(`/relations${query({ relationId })}`, { method: 'DELETE' })
  },

  /** Every stored relation (the graph endpoint is the same document). */
  graph(): Promise<{ papers: unknown; relations: RelationsDocument }> {
    return requestJson<{ papers: unknown; relations: RelationsDocument }>('/graph')
  },

  /* ── saved comparisons ─────────────────────────────────────────────── */

  comparisons(): Promise<{ comparisons: ComparisonSummary[] }> {
    return requestJson<{ comparisons: ComparisonSummary[] }>('/comparisons')
  },

  comparison(id: string): Promise<PaperComparison> {
    return requestJson<PaperComparison>(`/comparisons${query({ id })}`)
  },

  saveComparison(input: { title: string; paperIds: string[]; markdown: string }): Promise<PaperComparison> {
    return requestJson<PaperComparison>('/comparisons', { method: 'POST', body: JSON.stringify(input) })
  },

  deleteComparison(id: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(`/comparisons${query({ id })}`, { method: 'DELETE' })
  },

  /** Prompt for AI relation discovery (then run it in an AI thread). */
  discoverAssist(paperIds?: readonly string[]): Promise<AssistPayload> {
    const body: AssistRequest =
      paperIds === undefined
        ? { paperId: '', task: 'discover' }
        : { paperId: '', task: 'discover', paperIds: [...paperIds] }
    return requestJson<AssistPayload>('/assist', { method: 'POST', body: JSON.stringify(body) })
  },

  /** New/changed papers plus their neighbours, for an incremental discovery run. */
  discoveryScope(): Promise<DiscoveryScope> {
    return requestJson<DiscoveryScope>('/relations/discovery-scope')
  },

  /** Remember that these papers were included in a completed discovery run. */
  markDiscoveryAnalysed(ids: readonly string[]): Promise<DiscoveryScope> {
    return requestJson<DiscoveryScope>('/relations/discovery-mark', {
      method: 'POST',
      body: JSON.stringify({ ids: [...ids] }),
    })
  },

  /** Parse PDF reference lists and create cites edges for library papers. */
  citationsSync(ids?: string[]): Promise<CitationSyncResult> {
    return requestJson<CitationSyncResult>('/relations/citations', {
      method: 'POST',
      body: JSON.stringify(ids === undefined ? {} : { ids }),
    })
  },

  /** Prompt for comparing papers (then run it in an AI thread). */
  compareAssist(paperIds: string[]): Promise<AssistPayload> {
    const body: AssistRequest = { paperId: paperIds[0] ?? '', task: 'compare', paperIds }
    return requestJson<AssistPayload>('/assist', { method: 'POST', body: JSON.stringify(body) })
  },

  /** URL of a bundled pdf.js asset (base PDF.js build, cmaps, fonts, CSS). */
  pdfjsUrl(relPath: string): string {
    const clean = relPath.replace(/^\/+/, '')
    return `${BASE}/pdfjs/${clean}`
  },

  reveal(id: string): Promise<RevealResult> {
    return requestJson<RevealResult>('/reveal', { method: 'POST', body: JSON.stringify({ id }) })
  },

  /** Inline URL for the PDF viewer iframe. */
  pdfUrl(id: string): string {
    return `${BASE}/file${query({ id })}`
  },

  /** `GET /status` cloud info without the rest (sync badge helper). */
  async cloud(): Promise<CloudInfo> {
    const status = await this.status()
    return status.cloud
  },
}

export type Api = typeof api
