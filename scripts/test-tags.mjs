import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const root = await mkdtemp(path.join(os.tmpdir(), 'paperdesk-tags-'))
const oldHome = process.env.DSH_HOME
process.env.DSH_HOME = path.join(root, 'home')
let server, checks = 0
const check = (label, actual, expected) => { assert.deepEqual(actual, expected, label); checks++; console.log(`ok ${label}`) }
try {
  const { queryPapers, listTags } = await import('../lib/search.js')
  const { buildRoutes } = await import('../lib/http.js')
  const file = path.join(root, 'tag-contract.mjs')
  await build({ stdin: { contents: "export * from './src/tags.ts'; export * from './client/tagStyle.ts'", resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', outfile: file })
  const { tagKey, matchesTagName, hasAllTags, tagStyle } = await import(pathToFileURL(file))
  check('partial multiword lookup ignores case', matchesTagName('Retrieval-Augmented-Generation', 'RET gen'), true)
  check('different partial lookup also works', matchesTagName('Flow Methods', 'flow met'), true)
  check('lookup does not invent unrelated semantic aliases', matchesTagName('Generation', 'retrieval'), false)
  check('Unicode width and surrounding space preserve identity', tagKey(' ＲＡＧ '), tagKey('rag'))
  check('selecting multiple tags requires both', hasAllTags(['Flow Methods'], ['flow methods', 'generation']), false)
  check('case variants retain the same presentation', tagStyle(' Flow Methods '), tagStyle('flow methods'))
  const library = path.join(root, 'library')
  const fixture = async (id, tags, status = 'unread') => {
    const meta = { id, title: `Fixture ${id}`, authors: [], year: 2026, venue: '', doi: '', url: '', abstract: '', keywords: [], tags, status, rating: 0, addedAt: '2026-12-07T00:00:00Z', updatedAt: '2026-12-07T00:00:00Z', pdfFile: null, pdfSha256: null, pageCount: null, source: 'import', sourceUrl: '' }
    await mkdir(path.join(library, 'papers', id), { recursive: true })
    await writeFile(path.join(library, 'papers', id, 'meta.json'), JSON.stringify(meta))
  }
  await Promise.all([
    fixture('both-a', ['Flow Methods', 'flow methods', 'Generation']),
    fixture('flow-only', ['Flow Methods']),
    fixture('generation-only', ['Generation']),
    fixture('both-e', ['FLOW METHODS', 'generation'], 'read'),
    fixture('similar-name', ['Flow Methods Extended']),
    fixture('punctuation', ['commas, brackets[]', 'Generation']),
    ...Array.from({ length: 201 }, (_, n) => fixture(`decoy-${n}`, ['Other'])),
  ])
  const ids = async (options) => (await queryPapers(library, options)).map((paper) => paper.id).sort()
  check('legacy single-tag contract remains supported', await ids({ tag: 'flow methods' }), ['both-a', 'both-e', 'flow-only'])
  check('multi-tag intersection spans case variants', await ids({ tags: ['Flow Methods', 'Generation'] }), ['both-a', 'both-e'])
  check('changing case and unrelated tag order preserves intersection', await ids({ tags: ['GENERATION', 'FLOW METHODS'] }), ['both-a', 'both-e'])
  check('filter is applied before the response limit', (await ids({ tags: ['Flow Methods', 'Generation'], limit: 1 })).length, 1)
  check('exact selected tags do not match similar names', await ids({ tags: ['Flow Methods Extended', 'Generation'] }), [])
  check('status and tag intersection compose', await ids({ tags: ['Flow Methods', 'Generation'], status: 'read' }), ['both-e'])
  check('legacy and new tag fields compose', await ids({ tag: 'generation', tags: ['Flow Methods'] }), ['both-a', 'both-e'])
  const before = await readFile(path.join(library, 'papers', 'both-a', 'meta.json'), 'utf8')
  const catalog = await listTags(library)
  check('global catalog counts papers, not repeated spellings', catalog.find((entry) => tagKey(entry.tag) === 'flow methods')?.count, 3)
  check('case variants share one catalog entry', catalog.filter((entry) => tagKey(entry.tag) === 'flow methods').length, 1)
  check('catalog grouping preserves source metadata', await readFile(path.join(library, 'papers', 'both-a', 'meta.json'), 'utf8'), before)

  const config = { libraryPath: library, language: 'zh', enrich: false, autoImportInbox: false, maxPdfBytes: 0, citationSync: false }
  const route = buildRoutes(config)[0]
  server = createServer((req, res) => void route.handler(req, res))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}/api/paper-desk`
  const request = async (params) => { const response = await fetch(`${base}/papers?${new URLSearchParams(params)}`); return { status: response.status, body: await response.json() } }
  const filtered = await request({ tags: JSON.stringify(['flow methods', 'generation']) })
  check('actual HTTP route supports multi-tag intersection', [filtered.status, filtered.body.papers.map((paper) => paper.id).sort()], [200, ['both-a', 'both-e']])
  check('HTTP returns the full catalog after filtering', filtered.body.tags.find((entry) => entry.tag === 'Other')?.count, 201)
  check('punctuation-bearing tags survive structured query encoding', (await request({ tags: JSON.stringify(['commas, brackets[]', 'Generation']) })).body.papers.map((paper) => paper.id), ['punctuation'])
  check('clearing all selected tags restores normal results', (await request({ tags: '[]', limit: '1000' })).body.papers.length, 207)
  check('malformed array cannot silently remove a filter', (await request({ tags: '[broken' })).status, 400)
  check('scalar array substitute is rejected', (await request({ tags: '"Generation"' })).status, 400)
  check('nonstring array entries are rejected', (await request({ tags: 'null' })).status, 400)
  check('mixed-type array entries are rejected', (await request({ tags: '["Generation",3]' })).status, 400)
  const status = await (await fetch(`${base}/status`)).json()
  check('runtime advertises the multi-tag contract', status.features.multiTagFilter, true)
  console.log(`${checks} tag checks passed`)
} finally {
  if (server) await new Promise((resolve) => server.close(resolve))
  if (oldHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = oldHome
  await rm(root, { recursive: true, force: true })
}
