/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */

// The generators of sets of documents that `bundle` is held to: each
// gives a description and the documents given with it, from a seed, and
// ts/test/bundle.test.ts holds the bundle of each to what the documents
// resolve to. They are here, and not in that file, so that a run of many
// sets under a seed of its own can take them as the suite does:
// tools/corpus/bundle-sets.cjs is that run.
//
// What a generator writes for a seed is its contract with every record
// that names the seed, so a change to one that moves what a seed gives
// is a new generator.

import * as U from '../dist/uri'
import { slot, step } from '../dist/model'
import type { ModelVersion } from '../dist/model'
import { OBJECT_MODEL } from '../dist/object-model'

const BASE = 'https://example.com/api/'
const info = { title: 't', version: '1' }

type GeneratedSet = { entry: any; documents: Record<string, any>; versions?: string[] }

// The first generator: schemas, parameters, responses and Path Items
// that name one another across the documents, by every form of
// reference, some of them naming nothing. What it writes need not be a
// valid description. It has to be something `resolve` reads, and the
// bundle of it has to resolve to the same. One seed is one set.
const firstSet = (seed: number) => {
  let state = seed >>> 0
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const upto = (n: number) => Math.floor(next() * n)
  const pick = <T>(list: T[]): T => list[upto(list.length)]
  const chance = (p: number) => next() < p

  const version = pick(['2.0', '3.0', '3.1', '3.1', '3.2'])
  const names = ['openapi.json', 'a.json', 'sub/b.json', 'sub/deep/c.json'].slice(0, 2 + upto(3))
  // The entry keeps what it has where its version has it. Another
  // document is a fragment, or a description of the entry's version.
  const described = new Map(names.map((name, i) => [name, 0 === i || chance(0.4)]))
  const sections = (name: string): Record<string, string[]> =>
    described.get(name)
      ? '2.0' === version
        ? { schema: ['definitions'], parameter: ['parameters'], response: ['responses'], item: ['paths'] }
        : { schema: ['components', 'schemas'], parameter: ['components', 'parameters'], response: ['components', 'responses'], item: ['paths'] }
      : { schema: ['schemas'], parameter: ['parameters'], response: ['responses'], item: ['items'] }
  const COUNT = 3
  const ids = '3.1' === version || '3.2' === version

  const uriOf = (name: string) => BASE + name
  const ref = (from: string, kind: string, deeper = false): string => {
    if (chance(0.06)) return pick(['missing.json#/x', '#/nowhere', 'a.json#/schemas/None', '#nope'])
    const to = chance(0.45) ? from : pick(names)
    let path = [...sections(to)[kind], ('item' === kind ? '/i' : kind[0].toUpperCase()) + upto(COUNT)]
    if (deeper && 'schema' === kind && chance(0.2)) path = [...path, 'properties', 'p']
    const fragment = '#' + U.pointer(path)
    if (to === from && chance(0.8)) return fragment
    return (chance(0.2) ? uriOf(to) : U.relativeTo(uriOf(from), uriOf(to))) + fragment
  }

  const schema = (from: string, depth: number): any => {
    if (0 < depth && chance(0.55)) return chance(0.25) ? { $ref: ref(from, 'schema', true), description: 'beside' } : { $ref: ref(from, 'schema', true) }
    const out: any = { type: 'object' }
    if (depth < 2) {
      out.properties = { p: schema(from, depth + 1) }
      if (chance(0.5)) out.properties.q = schema(from, depth + 1)
      if (chance(0.2)) out.allOf = [schema(from, depth + 1)]
      if ('2.0' !== version && chance(0.15)) {
        const mapping = { one: ref(from, 'schema'), two: 'S' + upto(COUNT) }
        out.discriminator = { propertyName: 'kind', mapping }
      }
    }
    if (ids && chance(0.1)) out.$anchor = 'an' + upto(4)
    if (chance(0.1)) out.externalDocs = { url: pick(['docs.html', '../up.html', 'https://docs.example.com/x']) }
    return out
  }
  const body = (from: string) =>
    '2.0' === version ? { schema: schema(from, 1) } : { content: { 'application/json': { schema: schema(from, 1) } } }
  const parameter = (from: string, i: number) =>
    '2.0' === version ? { name: 'p' + i, in: 'query', type: 'string' } : { name: 'p' + i, in: 'query', schema: schema(from, 1) }
  const response = (from: string) => ({ description: 'ok', ...body(from) })
  const item = (from: string, top: boolean): any => {
    if (!top && chance(0.3)) return chance(0.3) ? { $ref: ref(from, 'item'), summary: 'mine' } : { $ref: ref(from, 'item') }
    const op: any = {
      parameters: [chance(0.5) ? { $ref: ref(from, 'parameter') } : parameter(from, 9)],
      responses: { 200: chance(0.5) ? { $ref: ref(from, 'response') } : response(from) },
    }
    if ('2.0' !== version && chance(0.15)) op.servers = [{ url: pick(['v2', '/root', 'https://api.example.com']) }]
    if ('2.0' !== version && chance(0.2)) {
      op.callbacks = { back: { '{$request.body#/url}': chance(0.6) ? { $ref: ref(from, 'item') } : { post: { responses: {} } } } }
    }
    return { get: op }
  }

  const docs: Record<string, any> = {}
  for (const name of names) {
    const doc: any = described.get(name) ? ('2.0' === version ? { swagger: '2.0', info } : { openapi: version + '.0', info }) : {}
    const at = (path: string[]) => {
      let node = doc
      for (const seg of path) node = node[seg] ??= {}
      return node
    }
    const s = sections(name)
    for (let i = 0; i < COUNT; i++) {
      at(s.schema)['S' + i] = schema(name, 0)
      at(s.parameter)['P' + i] = parameter(name, i)
      at(s.response)['R' + i] = response(name)
      at(s.item)['/i' + i] = item(name, false)
    }
    docs[name] = doc
  }
  const entry = docs['openapi.json']
  entry.paths['/top'] = item('openapi.json', true)
  const documents: Record<string, unknown> = {}
  for (const name of names.slice(1)) documents[name] = docs[name]
  return { entry, documents }
}

// The second generator, which an independent review of `bundle` wrote to
// break it. Its sets are worse than a description is: a schema named
// where a Path Item is and a Path Item where a schema is, two schemas
// with one identifier, references to references that name nothing,
// pointers that are read on through references, a mapping value of every
// kind, and whole documents named as schemas. A seed gives a stream of
// sets.
const REVIEW_DOCS = ['a.json', 'sub/b.json', 'c.json']
const REVIEW_NAMES = ['X', 'Y', 'Z', 'pet', 'A']
const reviewSets = (seed: number) => {
  let state = seed
  const rnd = () => {
    state |= 0
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)]
  const ref = (from: string): string => {
    const d = pick([...REVIEW_DOCS, 'openapi.json', ''])
    const n = pick(REVIEW_NAMES)
    let doc = d
    if (from.startsWith('sub/') && '' !== d && 'openapi.json' !== d) doc = d.startsWith('sub/') ? d.slice(4) : '../' + d
    if (from.startsWith('sub/') && 'openapi.json' === d) doc = '../openapi.json'
    const inner =
      'openapi.json' === d || '' === d
        ? pick(['#/components/schemas/' + n, '#/paths/~1p/get', '#/x-d/' + n])
        : pick(['#/' + n, '#/' + n + '/properties/q', ''])
    return doc + inner
  }
  const schema = (from: string, depth: number): any => {
    if (rnd() < 0.35 || 2 < depth) return { $ref: ref(from) }
    const s: any = { type: 'object', properties: { q: schema(from, depth + 1) } }
    if (rnd() < 0.2) s.properties.r = { $ref: ref(from) }
    if (rnd() < 0.1) s.$id = pick(['https://e.org/' + pick(REVIEW_NAMES), pick(REVIEW_NAMES) + '.s'])
    if (rnd() < 0.1) s.$anchor = pick(REVIEW_NAMES)
    if (rnd() < 0.1) s.discriminator = { propertyName: 'k', mapping: { m: ref(from) } }
    return s
  }
  const pathItem = (from: string): any => {
    const p: any = { get: { responses: { 200: { description: 'x', content: { 'a/b': { schema: schema(from, 0) } } } } } }
    if (rnd() < 0.3) {
      const named =
        rnd() < 0.5
          ? { $ref: 'openapi.json' === from ? '#/paths/~1p' : pick(REVIEW_DOCS.map(() => '#/' + pick(REVIEW_NAMES))) }
          : { $ref: ref(from).split('#')[0] + '#/' + pick(REVIEW_NAMES), summary: 's' }
      p.post = { callbacks: { cb: { '{$url}': named } }, responses: { 200: { description: 'y' } } }
    }
    return p
  }
  return () => {
    const version = pick(['3.0.3', '3.1.0'])
    const entry: any = {
      openapi: version,
      info,
      paths: {
        '/p': pathItem('openapi.json'),
        '/q': { $ref: ref('openapi.json').split('#')[0] + '#/' + pick(REVIEW_NAMES), ...(rnd() < 0.3 ? { summary: 'o' } : {}) },
      },
      components: { schemas: {} },
      'x-d': {},
    }
    for (const n of REVIEW_NAMES.slice(0, 3)) if (rnd() < 0.5) entry.components.schemas[n] = schema('openapi.json', 0)
    const documents: Record<string, any> = {}
    for (const d of REVIEW_DOCS) {
      const doc: any = {}
      for (const n of REVIEW_NAMES) doc[n] = rnd() < 0.6 ? schema(d, 0) : pathItem(d)
      documents[d] = doc
    }
    return { entry, documents }
  }
}

// The third generator: the second, with three things more. A reference
// may land on a value that the model reads as plain JSON, a schema's
// `default` or `example`, and such a value may hold what reads as a
// reference or as a schema. One document of the set is a description
// itself, of 3.0 or 3.1 whatever the entry is. And a reference may be
// where the model puts an operation or a response, where only
// `slots: 'all'` reads the first. A seed gives a stream of sets.
const WIDER_DOCS = ['a.json', 'sub/b.json', 'c.json', 'd.json']
const WIDER_NAMES = ['X', 'Y', 'Z', 'pet', 'A']
const WIDER_TAILS = ['', '', '/properties/q', '/default', '/example', '/properties/q/default', '/default/k', '/example/k']
const widerSets = (seed: number) => {
  let state = seed
  const rnd = () => {
    state |= 0
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)]
  const ref = (from: string): string => {
    const d = pick([...WIDER_DOCS, 'openapi.json', ''])
    const n = pick(WIDER_NAMES)
    let doc = d
    if (from.startsWith('sub/') && '' !== d && 'openapi.json' !== d) doc = d.startsWith('sub/') ? d.slice(4) : '../' + d
    if (from.startsWith('sub/') && 'openapi.json' === d) doc = '../openapi.json'
    const described = 'openapi.json' === d || 'd.json' === d || ('' === d && ('openapi.json' === from || 'd.json' === from))
    const inner = described
      ? pick(['#/components/schemas/' + n + pick(WIDER_TAILS), '#/components/schemas/' + n, '#/paths/~1p/get', '#/x-d/' + n])
      : pick(['#/' + n + pick(WIDER_TAILS), '#/' + n, ''])
    return doc + inner
  }
  const plain = (from: string, depth: number): any =>
    pick([
      { $ref: ref(from), note: 1 },
      { k: { $ref: ref(from) } },
      { k: schema(from, depth + 2) },
      { note: 'n', discriminator: { propertyName: 'k', mapping: { m: ref(from) } } },
    ])
  const schema = (from: string, depth: number): any => {
    if (rnd() < 0.35 || 2 < depth) return { $ref: ref(from) }
    const s: any = { type: 'object', properties: { q: schema(from, depth + 1) } }
    if (rnd() < 0.2) s.properties.r = { $ref: ref(from) }
    if (rnd() < 0.1) s.$id = pick(['https://e.org/' + pick(WIDER_NAMES), pick(WIDER_NAMES) + '.s'])
    if (rnd() < 0.1) s.$anchor = pick(WIDER_NAMES)
    if (rnd() < 0.1) s.discriminator = { propertyName: 'k', mapping: { m: ref(from) } }
    if (rnd() < 0.2) s.default = plain(from, depth)
    if (rnd() < 0.15) s.example = plain(from, depth)
    return s
  }
  const pathItem = (from: string): any => {
    const answer = () => (rnd() < 0.15 ? { $ref: ref(from) } : { description: 'x', content: { 'a/b': { schema: schema(from, 0) } } })
    const p: any = { get: rnd() < 0.15 ? { $ref: ref(from).split('#')[0] + '#/' + pick(WIDER_NAMES) } : { responses: { 200: answer() } } }
    if (rnd() < 0.3) {
      const named =
        rnd() < 0.5
          ? { $ref: 'openapi.json' === from ? '#/paths/~1p' : pick(WIDER_DOCS.map(() => '#/' + pick(WIDER_NAMES))) }
          : { $ref: ref(from).split('#')[0] + '#/' + pick(WIDER_NAMES), summary: 's' }
      p.post = { callbacks: { cb: { '{$url}': named } }, responses: { 200: { description: 'y' } } }
    }
    return p
  }
  return () => {
    const version = pick(['3.0.3', '3.1.0'])
    const entry: any = {
      openapi: version,
      info,
      paths: {
        '/p': pathItem('openapi.json'),
        '/q': { $ref: ref('openapi.json').split('#')[0] + '#/' + pick(WIDER_NAMES), ...(rnd() < 0.3 ? { summary: 'o' } : {}) },
      },
      components: { schemas: {} },
      'x-d': rnd() < 0.3 ? { $ref: ref('openapi.json') } : {},
    }
    for (const n of WIDER_NAMES.slice(0, 3)) if (rnd() < 0.5) entry.components.schemas[n] = schema('openapi.json', 0)
    const documents: Record<string, any> = {}
    for (const d of WIDER_DOCS) {
      if ('d.json' === d) {
        const doc: any = { openapi: pick(['3.0.3', '3.1.0']), info: { title: 'd', version: '1' }, paths: { '/p': pathItem(d) }, components: { schemas: {} } }
        for (const n of WIDER_NAMES) if (rnd() < 0.7) doc.components.schemas[n] = schema(d, 0)
        documents[d] = doc
        continue
      }
      const doc: any = {}
      for (const n of WIDER_NAMES) doc[n] = rnd() < 0.6 ? schema(d, 0) : pathItem(d)
      documents[d] = doc
    }
    return { entry, documents }
  }
}

// The fourth generator: a description and documents of other versions
// than its own, with content in the places that the two versions' object
// models read differently. The places come from the object model and
// not from a list: content of a document is generated by walking the
// states of its own version, beside the state that the description's
// version has at the same place, and a member where the two differ is
// chosen six times as often as one where they agree. That finds a
// schema in `prefixItems`, `$defs`, `dependentSchemas`, `if`, `contains`
// and the rest that one dialect has and another lacks, a component that
// is a reference where the other version has no Reference Object, a
// section of components that one version has and another does not, and
// the 2.0 shapes of a parameter, a response and a header. Where a place
// is data to its own version and typed to the description's, the
// content is written as the description's version would read it: a
// `$ref` map in a 3.0 schema's `$defs`, which 3.1 reads as a reference.
//
// The references, the mapping values and the `operationRef` values are
// written last, to land on places the documents have: of the type the
// reference expects, or of any other, in the description or in another
// document, in such a place or inside it. Some name nothing. Schemas
// have identifiers and anchors, some members of a Reference Object are
// written beside its `$ref`, and every ordered pair of 2.0, 3.0, 3.1
// and 3.2 is written: the description's version first, the version of
// the document `a.json` second, and `sub/b.json` of any of the four.
const VERSIONS: ModelVersion[] = ['2.0', '3.0', '3.1', '3.2']
const HEADER: Record<ModelVersion, object> = {
  '2.0': { swagger: '2.0' },
  '3.0': { openapi: '3.0.3' },
  '3.1': { openapi: '3.1.1' },
  '3.2': { openapi: '3.2.0' },
}
// A member name for a pattern of names, the first of these it matches.
const SAMPLES = ['N', '/p', '200', 'default', 'application/json', '{$request.body#/u}', 'k']
// Members that are not written by walking the model: the ones a schema
// reads as a reference, an identifier or a dialect are written by
// themselves, and an extension is data in every version.
const SKIP = new Set(['$ref', '$id', 'id', '$anchor', '$dynamicAnchor', '$recursiveAnchor', '$dynamicRef', '$recursiveRef', '$schema'])
const statesOf = (v: ModelVersion): Record<string, any> => (OBJECT_MODEL.versions as any)[v].states
const isMapState = (v: ModelVersion, s: string): any => {
  let st = statesOf(v)[s]
  if (undefined !== st && 'refable' === st.kind && undefined !== st.target) st = statesOf(v)[st.target]
  return undefined !== st && ('object' === st.kind || 'schema' === st.kind) ? st : undefined
}
// The names a state has: its properties, a name for each of its
// patterns but the one of extensions, and one for its catch-all.
const namesOf = (v: ModelVersion, s: string): string[] => {
  const st = isMapState(v, s)
  if (undefined === st) return []
  const out = Object.keys(st.props ?? {}).filter((n) => !SKIP.has(n))
  for (const [src] of st.patterns ?? []) {
    if ('^x-' === src) continue
    const n = SAMPLES.find((x) => new RegExp(src, 'u').test(x))
    if (undefined !== n && !out.includes(n)) out.push(n)
  }
  if (undefined !== st.rest && !out.includes('r')) out.push('r')
  return out
}
// What a state reads a place as: its kind, a Reference Object apart
// from the object it stands for, and its type.
const readAs = (v: ModelVersion, s: string): string => {
  const x = slot(v, s)
  return 'data' === x.kind ? 'data' : x.kind + ':' + (x.type ?? '')
}
// The state that a version puts a thing of a type in: the first, from
// the root, that holds that type, a Reference Object before the object.
const placing = new Map<string, string>()
const placeOf = (v: ModelVersion, type: string | null): string => {
  if (null === type) return 'data'
  const key = v + ' ' + type
  const had = placing.get(key)
  if (undefined !== had) return had
  let found = 'data'
  const seen = new Set(['root'])
  let level = ['root']
  while (0 < level.length && 'data' === found) {
    const next: string[] = []
    for (const s of level) {
      const st = statesOf(v)[s]
      const kids = [...Object.values(st?.props ?? {}), ...(st?.patterns ?? []).map((p: any) => p[1]), st?.rest, st?.items, st?.target]
      for (const k of kids as (string | undefined)[]) {
        if (undefined === k || 'data' === k || seen.has(k)) continue
        seen.add(k)
        const x = slot(v, k)
        if (x.type === type && ('refable' === x.kind || 'data' === found)) found = k
        if ('refable' === x.kind && x.type === type) break
        next.push(k)
      }
    }
    level = next
  }
  placing.set(key, found)
  return found
}

const DIALECTS = [
  'http://json-schema.org/draft-04/schema#',
  'http://json-schema.org/draft-07/schema#',
  'https://json-schema.org/draft/2019-09/schema',
  'https://json-schema.org/draft/2020-12/schema',
  'https://spec.openapis.org/oas/3.1/dialect/base',
]
// What the fifth generator writes beside a schema's `$ref`, one member
// at a time.
const SIBLINGS: Record<string, () => any> = {
  type: () => 'string',
  properties: () => ({ q: { type: 'integer' } }),
  items: () => ({ type: 'number' }),
  allOf: () => [{ type: 'object' }],
  $defs: () => ({ D: { type: 'boolean' } }),
  definitions: () => ({ D: { type: 'boolean' } }),
  prefixItems: () => [{ type: 'string' }],
  required: () => ['q'],
  const: () => 'c',
  $schema: () => '',
  'x-e': () => ({ $ref: '#/nowhere' }),
  not: () => ({ type: 'null' }),
  if: () => ({ type: 'string' }),
}

const versionSets = (seed: number) => versionsOf(seed, false)

// The fifth generator, which an independent review of Decision 37 wrote
// as the fourth with more in it, and which found what the fourth could
// not: members beside a schema's `$ref` that one dialect reads and
// another does not, a `$schema` of each dialect a 3.1 schema may
// declare, `$dynamicAnchor` and `$dynamicRef`, references in an
// extension, pointers read on through a reference, and a document with
// no version. To the review's generator it adds one shape the review
// asked for: a reference inside a schema resource that lands on data in
// an object that has a type, an `example`, in a document of any version.
const fifthSets = (seed: number) => versionsOf(seed, true)

const versionsOf = (seed: number, more: boolean) => {
  let state = seed
  const rnd = () => {
    state |= 0
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)]
  const chance = (p: number) => rnd() < p
  const MAX = 4
  let side = (seed ^ 0x5eed5) | 0
  const extra = () => {
    side = (side + 0x6d2b79f5) | 0
    let t = Math.imul(side ^ (side >>> 15), 1 | side)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  return (): GeneratedSet => {
    // A place that a reference may land on, and what is written to be
    // filled in once every place is there.
    type Spot = { doc: string; path: (string | number)[]; type: string | null }
    type Hole = { doc: string; want: string | null; how: 'ref' | 'mapping' | 'operation'; holder: any; key: string | number }
    const spots: Spot[] = []
    const holes: Hole[] = []
    const filled = new Set<any>()
    // The fifth generator's: each reference, for a pointer read on
    // through one, and each place of data in an object with a type.
    const refspots: Spot[] = []
    const dataspots: Spot[] = []
    const toData: { doc: string; holder: any }[] = []

    const reference = (doc: string, want: string | null, path: (string | number)[]): any => {
      const out: any = { $ref: '' }
      holes.push({ doc, want, how: 'ref', holder: out, key: '$ref' })
      if (chance(0.2)) out[pick(['description', 'summary'])] = 'mine'
      if (more && 'schema' === want && chance(0.35)) {
        const sib = pick(Object.keys(SIBLINGS))
        const dialect = pick(DIALECTS)
        out[sib] = '$schema' === sib ? dialect : SIBLINGS[sib]()
      }
      spots.push({ doc, path, type: want })
      if (more) refspots.push({ doc, path, type: want })
      return out
    }
    const leaf = (): any => pick(['s', 'text', 1, true])

    // A value for a place that version `v` reads as `s`, where `w` reads
    // it as `t`.
    const gen = (doc: string, v: ModelVersion, s: string, w: ModelVersion, t: string, path: (string | number)[], depth: number): any => {
      if ('data' === s) return 'data' === t ? leaf() : gen(doc, w, t, v, 'data', path, depth)
      const x = slot(v, s)
      const st = statesOf(v)[s]
      switch (x.kind) {
        case 'mapping': {
          const out = { v: '' }
          filled.add(out)
          holes.push({ doc, want: 'schema', how: 'mapping', holder: out, key: 'v' })
          return out
        }
        case 'locator': {
          const out = { v: '' }
          filled.add(out)
          holes.push({ doc, want: 'operation', how: 'operation', holder: out, key: 'v' })
          return out
        }
        case 'url':
          return pick(['u.html', '../up.html', 'https://x.example/d'])
        case 'connection':
        case 'data':
          return leaf()
        case 'list': {
          const out: any[] = []
          const n = depth < MAX ? 1 + Math.floor(rnd() * 2) : 0
          for (let i = 0; i < n; i++) out.push(gen(doc, v, step(v, s, i), w, 'data' === t ? 'data' : step(w, t, i), [...path, i], depth + 1))
          spots.push({ doc, path, type: x.type })
          return out
        }
        case 'refable':
          // A component may itself be a reference, from 3.0.
          if (chance(0 < depth ? 0.45 : 0.25)) return reference(doc, x.type, path)
          return gen(doc, v, st.target, w, 'data' !== t && 'refable' === slot(w, t).kind ? statesOf(w)[t].target : t, path, depth)
      }
      if ('schema' === x.kind && 0 < depth && chance(0.3)) return reference(doc, 'schema', path)
      const out: any = {}
      spots.push({ doc, path, type: 'schema' === x.kind ? 'schema' : x.type })
      if (MAX <= depth) return out
      const names = [...new Set([...namesOf(v, s), ...('data' === t ? [] : namesOf(w, t))])]
      const weight = (n: string) => {
        const a = step(v, s, n)
        const b = 'data' === t ? 'data' : step(w, t, n)
        return readAs(v, a) !== readAs(w, b) ? 6 : 'data' === a && 'data' === b ? 0.3 : 1
      }
      const count = 1 + Math.floor(rnd() * 3)
      for (let i = 0; i < count && 0 < names.length; i++) {
        const total = names.reduce((sum, n) => sum + weight(n), 0)
        let r = rnd() * total
        let at = 0
        while (at < names.length - 1 && (r -= weight(names[at])) >= 0) at++
        const n = names.splice(at, 1)[0]
        out[n] = gen(doc, v, step(v, s, n), w, 'data' === t ? 'data' : step(w, t, n), [...path, n], depth + 1)
      }
      if ('schema' === x.kind) {
        const id = chance(0.08)
        if (id) out[pick(['$id', 'id'])] = pick(['https://e.org/I' + Math.floor(rnd() * 3), 'I' + Math.floor(rnd() * 3) + '.s', '#I'])
        if (chance(0.08)) out.$anchor = 'an' + Math.floor(rnd() * 3)
        if (more) {
          if (chance(0.15)) out.$schema = pick(DIALECTS)
          if (chance(0.05)) out.$dynamicAnchor = 'dy'
          if (chance(0.05)) out.$dynamicRef = '#dy'
          if (chance(0.1)) {
            const e: any = { $ref: '' }
            holes.push({ doc, want: null, how: 'ref', holder: e, key: '$ref' })
            if (chance(0.5)) e.type = 'string'
            out['x-e'] = e
          }
          // Data in an object with a type, which a reference may land on,
          // and, inside a resource, a reference that names such data. They
          // draw on a stream of their own, so that the review's seeds give
          // the review's sets beside them.
          if (extra() < 0.15 && !('example' in out)) {
            out.example = { k: { note: 'n' } }
            dataspots.push({ doc, path: [...path, 'example', 'k'], type: 'data' })
          }
          if (id && extra() < 0.5 && !('not' in out)) {
            const r: any = { $ref: '' }
            toData.push({ doc, holder: r })
            out.not = r
          }
        }
      }
      return out
    }

    // A document of version `v`, written beside the reading of version
    // `w`: what `w` reads a component of its type as.
    const document = (doc: string, v: ModelVersion, w: ModelVersion): any => {
      const out: any = { ...HEADER[v], info: { ...info } }
      const sections = '2.0' === v ? ['definitions', 'parameters', 'responses'] : Object.keys(statesOf(v).components.props)
      const holder: (string | number)[] = '2.0' === v ? [] : ['components']
      const chosen = sections.filter(() => chance(0.45))
      if (0 === chosen.length) chosen.push(pick(sections))
      for (const name of chosen) {
        const map = step(v, '2.0' === v ? 'root' : 'components', name)
        const item = step(v, map, 'N')
        const type = 'schema' === slot(v, item).kind ? 'schema' : slot(v, item).type
        const there: any = {}
        for (let i = 0; i < 1 + Math.floor(rnd() * 2); i++) {
          const path = [...holder, name, 'N' + i]
          there['N' + i] = gen(doc, v, item, w, placeOf(w, type), path, 0)
        }
        if ('2.0' === v) out[name] = there
        else (out.components ??= {})[name] = there
      }
      out.paths = { '/p': gen(doc, v, placeOf(v, 'pathItem'), w, placeOf(w, 'pathItem'), ['paths', '/p'], 0) }
      return out
    }

    const description = pick(VERSIONS)
    const other = pick(VERSIONS.filter((v) => v !== description))
    const third = pick(VERSIONS)
    const entry = document('openapi.json', description, description)
    const documents: Record<string, any> = { 'a.json': document('a.json', other, description) }
    if (chance(0.5)) documents['sub/b.json'] = document('sub/b.json', third, description)
    if (more && chance(0.3)) {
      const plain = document('c.json', pick(VERSIONS), description)
      delete plain.openapi
      delete plain.swagger
      delete plain.info
      documents['c.json'] = plain
    }
    const names = ['openapi.json', ...Object.keys(documents)]

    // Each reference now names a place, from where it is written.
    for (const h of holes) {
      let text: string
      if ('mapping' === h.how && chance(0.25)) text = 'N' + Math.floor(rnd() * 2)
      else if (chance(0.06)) text = pick(['missing.json#/x', '#/nowhere', 'a.json#/components/schemas/None', '#nope'])
      else {
        const fit = spots.filter((s) => s.type === h.want)
        const to = 0 < fit.length && chance(0.65) ? pick(fit) : pick(spots)
        let path = to.path
        let doc = to.doc
        if (more && 0 < refspots.length && chance(0.15)) {
          const r = pick(refspots)
          path = [...r.path, pick(['properties', 'items', 'type', '0', 'q', 'description'])]
          doc = r.doc
        }
        const fragment = '#' + U.pointer(path)
        text = doc === h.doc && chance(0.8) ? fragment : (chance(0.2) ? BASE + doc : U.relativeTo(BASE + h.doc, BASE + doc)) + fragment
      }
      h.holder[h.key] = text
    }
    for (const h of toData) {
      const to = 0 < dataspots.length && extra() < 0.8 ? dataspots[Math.floor(extra() * dataspots.length)] : spots[Math.floor(extra() * spots.length)]
      const fragment = '#' + U.pointer(to.path)
      h.holder.$ref = to.doc === h.doc && extra() < 0.5 ? fragment : U.relativeTo(BASE + h.doc, BASE + to.doc) + fragment
    }
    // A mapping value or an `operationRef` was written as a map of one
    // member, to be filled in: it is the member's value.
    const unwrap = (node: any): any => {
      if (null === node || 'object' !== typeof node) return node
      if (Array.isArray(node)) return node.map(unwrap)
      if (filled.has(node)) return node.v
      const keys = Object.keys(node)
      const out: any = {}
      for (const k of keys) out[k] = unwrap(node[k])
      return out
    }
    for (const name of names) if ('openapi.json' !== name) documents[name] = unwrap(documents[name])
    return { entry: unwrap(entry), documents, versions: [description, other] }
  }
}

export { BASE, firstSet, reviewSets, widerSets, versionSets, fifthSets }

export type { GeneratedSet }
