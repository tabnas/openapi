/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */

// Bundling: a description in several documents, written as one. The
// result is the description's own document with what it names in the
// others brought in, and every reference that named another document
// naming a place in the bundle. Nothing is resolved: a reference is
// still a reference, and the bundle resolves to what the documents
// resolve to.
//
// Where a target goes follows from what names it:
//
// - The target of a reference that the object model types goes among
//   the components of its type, under a name of its own: a schema in
//   `components.schemas`, a response in `components.responses`. In 2.0
//   that is `definitions`, `parameters` or `responses`.
// - Where the description's version has no place for the type, the
//   target is written in the place of the first reference to it, and
//   every later reference names that place: a Path Item in 3.0, and
//   anything that a `$ref` in data names under `slots: 'all'`.
// - A schema that declares its own identifier, with `$id`, is a schema
//   resource. It is brought in whole and keeps its identifier, so every
//   reference that names it by that identifier still does, and the
//   references inside it are read against it as before.
// - A reference inside such a resource cannot name a place in the
//   bundle by a fragment alone, since a fragment is read in the
//   resource. What it names outside is copied into the resource's own
//   `$defs`.
//
// What moves is read again where it arrives, and three things decide
// what content means in a place: the base URI, the schema dialect in
// force, and what the object model reads there. Each is kept. A
// relative URI is written again to name what it named. A schema that
// is read under another dialect than its new place is given its own as
// `$schema`. And a target goes where things of its type go, so that
// what was a schema is read as a schema.
//
// The references are read by the site index (site-index.ts), over the
// set of documents, so a reference is rewritten by where it lands, on
// the documents as written: through a `$id`, an anchor, or a pointer
// that passes through another reference. A reference that names nothing
// in the set is left to name what it named, and listed.

import { OVERRIDE, frontOf, gather, quoted, settle } from './resolve'
import type { Front, Loader, ResolveOptions, ResolveResult } from './resolve'
import { kindFrom, schemaStates, slot, step, stepper } from './model'
import type { ModelVersion } from './model'
import { dialectOf } from './dialect'
import { EXTRA_FACTOR, hasIds, pathOf } from './site-index'
import type { DocFacts, Landing, Loc, SiteFacts } from './site-index'
import {
  PLAIN_NAME,
  define,
  fragmentOf,
  hierarchical,
  isMap,
  normalizeUri,
  own,
  pointer,
  ranOut,
  relativeTo,
  resolveUri,
  withoutFragment,
} from './uri'
import type { Path } from './uri'

// The options of `resolve` that say how the documents are read. What is
// asked of a resolved tree is not asked of a bundle.
const OPTIONS = [
  'version',
  'retrievalUri',
  'documents',
  'parse',
  'maxDepth',
  'maxSteps',
  'onCheck',
  'checkEveryN',
  'slots',
  'extensions',
] as const

type BundleOptions = Pick<ResolveOptions, (typeof OPTIONS)[number]>

type BundleAllOptions = BundleOptions & {
  // Gives a document by its URI, as `resolveAll` takes it.
  load: Loader
  maxDocuments?: number
  maxRounds?: number
}

// One target that was brought into the bundle.
type Embedded = {
  // Where the bundle has it.
  at: string
  // The document it came from, by the URI that document was given
  // under, and where it is there.
  doc: string
  from: string
  // How it was brought in: among the components, in the `$defs` of a
  // schema resource, or in the place of the reference that names it.
  as: 'component' | 'defs' | 'inline'
}

// What the bundle could not make whole, and why. A reference that
// names nothing has the reason `resolve` gives it, and `loop` where its
// pointer comes back to itself. The others:
//
//   cycle     a target that would be written inside itself without end
//   outside   what is named is in a document of the set, and the bundle
//             has no place for it: what a mapping value or an
//             `operationRef` names, or the target of a reference where
//             the description has something else in the place of the
//             components of that type
//   dynamic   a `$dynamicRef` or a `$recursiveRef` in content that
//             moved, where what it names first did not move with it
//   anchor    an anchor that was left out, because the place it moved
//             to has one of that name, or has a reference that names
//             one and finds none
//   id        an identifier that was left out, because it named the
//             resource it was in, and where it is now it would start one
//   type      a part of a target that the documents read as one type,
//             where the bundle may read it as another, or as data. A
//             reference gave it its type, and in the bundle no
//             reference of that type lands on it, or one of another
//             type does too, or the place it is in has a type of its
//             own. What is in it is then not read as it was
//   sibling   a member beside a reference of a document of an earlier
//             version than the description's, that was left out: its
//             own version did not read it, and the description's would
//   version   a field beside a reference of a document of a later
//             version than the description's, that stands unread: its
//             own version read it in the place of the target's, and
//             the description's has no such rule
//
// `ref` is the text as the documents have it, for `type` the place the
// part came from, as a URI, and for `sibling` and `version` the
// member's value.
type Left = { at: string; ref: unknown; why: string }

// A schema that was given a `$schema`: it moved to a place that is read
// under another dialect than the one it was written for.
type Declared = { at: string; dialect: string }

type BundleResult = {
  // The one document.
  tree: any
  version: ResolveResult['version']
  // The other documents that were read, each by its URI.
  documents: string[]
  embedded: Embedded[]
  left: Left[]
  dialects: Declared[]
}

// Where the components of each type are, from 3.0.
const SECTION: Record<string, string> = {
  schema: 'schemas',
  response: 'responses',
  parameter: 'parameters',
  example: 'examples',
  requestBody: 'requestBodies',
  header: 'headers',
  securityScheme: 'securitySchemes',
  link: 'links',
  callback: 'callbacks',
  pathItem: 'pathItems',
  mediaType: 'mediaTypes',
}

// And in 2.0, at the root.
const SECTION_20: Record<string, string> = { schema: 'definitions', parameter: 'parameters', response: 'responses' }

const ABSOLUTE = /^[A-Za-z][A-Za-z0-9+.-]*:/

// A component's name, as every version reads one.
const NAME = /^[A-Za-z0-9._-]+$/

// Where the security schemes are, from 3.0.
const SCHEMES: Path = ['components', 'securitySchemes']

// A space of the bundle: the description's own, or a schema resource in
// it. A fragment alone names a place in the space it is read in.
type Space = {
  // The resource, or null for the description's own space.
  res: Loc | null
  // The copy of the resource's root, and where the bundle has it.
  node: any
  at: Path
  // The base URI and the schema dialect in force at its root.
  base: string
  dialect: string
  // What it has of the other documents, each by where it came from, as
  // a path from its root: a map or a list by its location, and a plain
  // value by its document and pointer.
  defs: Map<Loc, Path>
  values: Map<string, Path>
  // The anchors that content from elsewhere brought into it.
  anchors: Set<string>
}

// How the object model reads a place of the bundle: the state it has
// there, in the model of one version. `plain` says that the model names
// the place and reads plain JSON there, an example's value or a schema's
// `default`: no reference that lands on it gives it a type, as one does
// in a place the model says nothing of.
//
// `edge` says that the place reads data, and that what is written there
// is written as the documents read it, a part that a reference gave a
// type: a reference of the bundle may give it that type again, or
// another.
//
// `b` is how the bundle reads the place, by the description's version,
// where that is not the version of the Dest: content of a document of
// another version is read by its own where its place keeps its type, and
// the bundle reads it by the description's.
type Dest = { state: string; v: ModelVersion; plain?: boolean; edge?: boolean; b?: Dest }

// The members by which a part means more than its values: a reference,
// an identifier, an anchor, a dialect, and the strings that locate a
// schema or an operation. A part that has none of them, anywhere in it,
// resolves to its own values whatever type it is read as.
const MEANING = new Set([
  '$ref',
  '$id',
  'id',
  '$anchor',
  '$dynamicAnchor',
  '$recursiveAnchor',
  '$dynamicRef',
  '$recursiveRef',
  '$schema',
  'mapping',
  'defaultMapping',
  'operationRef',
])

// Of those, the ones that still mean more in content that nothing gave a
// type, where `slots: 'all'` reads it: a reference in it is read as one
// in data is in the documents too, and an identifier or an anchor in it
// is left out where it moves, and listed. Before 3.1 no dialect is read,
// and the members beside a reference are ignored in a schema as in data,
// so a dialect, or a mapping value that makes such content a schema,
// changes nothing it resolves to (`LOOSE_EARLY`).
// The members of a schema that a dialect of 3.1 and later reads, and no
// dialect of 2.0 or 3.0 does, which change how what is in it is read.
const SPOKEN = ['$schema', '$id', '$anchor', '$dynamicAnchor']
const LOOSE = new Set(['$schema', 'mapping', 'defaultMapping', 'operationRef'])
const LOOSE_EARLY = new Set(['operationRef'])

// What the references of a bundle name and do not find. A place is its
// document and pointer, as the documents have it, and an anchor its
// base URI and name. Nothing new is written where one is hoped for: the
// reference would find it, and name what it never named.
type Hoped = {
  // The places themselves, and each with the places on the way to it
  // that are not there either.
  exact: Set<string>
  under: Set<string>
  anchors: Set<string>
}

const noHopes = (): Hoped => ({ exact: new Set(), under: new Set(), anchors: new Set() })

// A new place is at most this many steps past what is there: the map of
// the components, the map of one type of them, and a name.
const NEW_STEPS = 3

// How many times a bundle is written at most. It is written again where
// the writing found that a target holds another, or that a name it gave
// is one that a reference hopes for, and once more can show nothing new.
const WRITES = 6

// The members a writing left out of a target that a location was found
// in, by where the target is: maps and lists, and values that are
// neither, by the map they are in and their name.
type Cut = { locs: Set<Loc>; leaves: Map<Loc, Set<string>> }
const addLeaf = (leaves: Map<Loc, Set<string>>, loc: Loc, k: string): void => {
  const has = leaves.get(loc)
  if (undefined === has) leaves.set(loc, new Set([k]))
  else has.add(k)
}

// A target that has a place and is still to be copied there. `dd` is
// the schema dialect in force at that place, and `ds` how the object
// model reads it.
type Unit = { node: any; loc: Loc | undefined; space: Space; at: Path; rel: Path; dd: string; ds: Dest }

// What names a target: a site's `$ref`, or a mapping value.
type From = {
  // Where it is written, with its text and the base URI that is read
  // against.
  loc: Loc
  text: string
  base: string
  // The type it expects of what it names, and whether it has that from
  // its place in the bundle alone: the documents read it as a reference
  // in data, which gives what it names no type.
  expect: string | null
  placed: boolean
  // Whether the target can stand in its place, and the members of the
  // reference's own that are laid over it there: null where it would
  // stand alone.
  inline: boolean
  lays: string[] | null
  // Whether it is a mapping value. No reference types what one names.
  mapping: boolean
}

// A place of the bundle while it is being written: the steps to it from
// the root, the last one first. A step further is one more link,
// however deep the place is, where a path would be copied whole.
type At = { up: At; seg: string | number; n: number } | null

const down = (at: At, seg: string | number): At => ({ up: at, seg, n: (null === at ? 0 : at.n) + 1 })
const underDiscriminator = (at: At): boolean => null !== at && 'mapping' === at.seg && null !== at.up && 'discriminator' === at.up.seg

const atOf = (path: Path): At => {
  let at: At = null
  for (const seg of path) at = down(at, seg)
  return at
}

const stepsOf = (at: At): Path => {
  const out: Path = []
  for (let p = at; null !== p; p = p.up) out.push(p.seg)
  return out.reverse()
}

const pointerAt = (at: At): string => pointer(stepsOf(at))

// A string that is read once every target has its place.
type Later = { what: 'operationRef' | 'dynamic'; out: any; key: string | number; text: string; loc: Loc; space: Space; at: At }

// A pointer as a URI fragment: a `%` or a `#` of a member name is
// written as its escape, which a reader of the fragment reads back.
const fragment = (path: Path): string => pointer(path).replace(/%/g, '%25').replace(/#/g, '%23')

// The text of a relative URI reference that was written to be read
// against one base, for another: it names what it named. An absolute
// one names that wherever it is, and so does a relative one that reads
// the same against both.
function rebase(text: string, from: string, to: string): string {
  if (from === to || ABSOLUTE.test(text) || !hierarchical(from)) return text
  const named = resolveUri(from, text)
  return resolveUri(to, text) === named ? text : relativeTo(to, named)
}

function only(options: Record<string, unknown>, who: string): BundleOptions {
  if (null == options || 'object' !== typeof options) throw new TypeError(who + ': options must be an object')
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(options)) {
    if (undefined === options[k]) continue
    if (!(OPTIONS as readonly string[]).includes(k)) {
      throw new TypeError(`${who}: no option ${quoted(k)}; it takes ${OPTIONS.join(', ')}`)
    }
    out[k] = options[k]
  }
  return out as BundleOptions
}

// Which of the members beside a reference a version reads: every one
// beside a schema's from 3.1, unless the schema is of a dialect whose
// `$ref` stands alone, and beside a Reference Object's the fields that
// stand in the place of its target's. A Path Item's are read in every
// version and a reference's in data in none, so neither is asked.
type Beside = 'all' | string[]
function readBeside(v: ModelVersion, site: SiteFacts, alone: boolean): Beside {
  if ('schema' === site.kind) return hasIds(v) && !alone ? 'all' : []
  return 'reference' === site.kind ? ((OVERRIDE[v] ?? {})[site.type ?? ''] ?? []) : []
}
const isRead = (beside: Beside, name: string): boolean => 'all' === beside || beside.includes(name)

// What a reference comes to in the end, as the documents have it: where
// it lands, and from a reference there on to where that one lands. None
// where the chain names nothing, or comes round to itself: such a
// reference is left as it is written, by every version.
function endOf(land: Landing): unknown {
  const met = new Set<Loc>()
  let cur: Landing | undefined = land
  while (undefined !== cur && cur.found && undefined !== cur.loc?.site) {
    if (met.has(cur.loc)) return undefined
    met.add(cur.loc)
    cur = cur.loc.site.landing
  }
  return undefined === cur || !cur.found ? undefined : cur.node
}

// Write a description and the documents given with it as one document.
// Neither the raw tree nor any document is changed.
function bundle(raw: any, options: BundleOptions = {}): BundleResult {
  const o = settle(only(options as Record<string, unknown>, 'bundle'), 'bundle')
  return bundleOn(raw, frontOf(raw, o, 'bundle'), 'all' === o.slots)
}

// One bundle, on the index of the documents.
function bundleOn(raw: any, front: Front, all: boolean): BundleResult {
  const { detected, mv, others, limit, counting, tick, refuse, index } = front
  const home = index.docs[0]
  const rootIsMap = isMap(raw)

  // A place of a document, as one string.
  const keyOf = (doc: DocFacts, path: Path): string => doc.key + '#' + pointer(path)

  // The base URI a location's own identifier is read against.
  const aboveOf = (loc: Loc): string => (undefined === loc.parent ? loc.doc.uri : loc.parent.base)

  // Whether a schema's identifier names the resource it is already in,
  // as the index reads one: it is no new resource there.
  const namesItself = (loc: Loc): boolean => {
    const rules = loc.rules
    const node = loc.raw
    if (undefined === rules || !isMap(node) || (rules.refAlone && 'string' === typeof node.$ref)) return false
    const id = node[rules.id]
    if ('string' !== typeof id) return false
    const above = aboveOf(loc)
    const abs = normalizeUri(resolveUri(above, id))
    const name = fragmentOf(abs)
    if (rules.idAnchor && undefined !== name && PLAIN_NAME.test(name)) return false
    return withoutFragment(abs) === above
  }

  // Whether a schema has the identifier it declares. Of two schemas of
  // the set that declare one identifier, the index gives it to one, and
  // reads every reference by it in that one: a fragment alone that is
  // written in the other, too. The other is no resource to a bundle: it
  // is content of the space it is in, read against a base that space
  // does not have, and its identifier is left out.
  const owned = new Map<Loc, boolean>()
  const owns = (loc: Loc): boolean => {
    let has = owned.get(loc)
    if (undefined === has) {
      const where = index.locate('#', loc.base)
      const path = pathOf(loc)
      has =
        where.doc === loc.doc &&
        undefined !== where.target &&
        where.target.length === path.length &&
        where.target.every((seg, i) => String(seg) === String(path[i]))
      owned.set(loc, has)
    }
    return has
  }

  // A schema resource starts where a schema's identifier gives it a base
  // URI of its own. The root of another document that names itself by
  // that document's URI is one too: it says what it is, and is brought
  // whole as any other. A description of a version before 3.1 has no
  // schema resources, whatever its other documents are: nothing in it
  // reads an identifier, so a fragment in it is read from its root, and
  // what was a resource is plain content there.
  const isResource = (loc: Loc): boolean =>
    hasIds(mv) &&
    ((loc.base !== aboveOf(loc) && owns(loc)) || (undefined === loc.parent && loc.doc !== home && namesItself(loc)))

  // The schema resource a location is in: the nearest one, at or above
  // it. Null in the plain content of its document.
  const resources = new Map<Loc, Loc | null>()
  const resourceOf = (loc: Loc): Loc | null => {
    const had = resources.get(loc)
    if (undefined !== had) return had
    let found: Loc | null = null
    for (let p: Loc | undefined = loc; undefined !== p; p = p.parent) {
      const known = p === loc ? undefined : resources.get(p)
      if (undefined !== known) {
        found = known
        break
      }
      if (isResource(p)) {
        found = p
        break
      }
    }
    resources.set(loc, found)
    return found
  }

  // The outermost resource of its document that a resource is in.
  const topOf = (res: Loc): Loc => {
    let top = res
    for (let p = top.parent; undefined !== p; p = top.parent) {
      const outer = resourceOf(p)
      if (null === outer) break
      top = outer
    }
    return top
  }

  const sectionOf = (type: string | null): Path | null => {
    if (null === type || !rootIsMap) return null
    if ('2.0' === mv) return own(SECTION_20, type) ? [SECTION_20[type]] : null
    if (!own(SECTION, type) || 'data' === step(mv, 'components', SECTION[type])) return null
    return ['components', SECTION[type]]
  }

  const expectOf = (site: SiteFacts): string | null =>
    'schema' === site.kind ? 'schema' : 'pathItem' === site.kind ? 'pathItem' : 'reference' === site.kind ? site.type : null

  // The type a landing has of its own: the model's, or the one that the
  // first reference to land on it gave it. A target goes where things of
  // its type go, whatever names it, so that it is read there as it was.
  const typeAt = (land: Landing): string | null => {
    const loc = land.loc
    if (undefined === loc || 'typed' !== loc.known) return null
    const s = slot(loc.doc.mv, loc.state)
    return 'schema' === s.kind ? 'schema' : 'object' === s.kind || 'refable' === s.kind ? s.type : null
  }

  // What a state holds, by name: the type of an object, `schema`, `map`
  // or `list` for a container with no type of its own, and `data`.
  const holds = (d: Dest): string => {
    if ('data' === d.state) return 'data'
    const s = slot(d.v, d.state)
    if ('schema' === s.kind) return 'schema'
    if ('object' === s.kind || 'refable' === s.kind) return s.type ?? 'map'
    return 'list' === s.kind ? 'list' : 'data'
  }

  // The type that a reference in a place expects, as the model reads
  // the place.
  const expectAt = (d: Dest): string | null => {
    if ('data' === d.state) return null
    const s = slot(d.v, d.state)
    if ('schema' === s.kind) return 'schema'
    if ('refable' === s.kind || 'reference' === d.state) return s.type
    return 'object' === s.kind && 'pathItem' === s.type ? 'pathItem' : null
  }

  // How the model reads the place a path names, from a place it reads.
  // What is below plain JSON is plain JSON, and what is below a place the
  // model says nothing of is such a place too.
  const steppers = new Map<ModelVersion, ReturnType<typeof stepper>>()
  const how: { how: 'prop' | 'pattern' | 'ext' | 'rest' | 'items' | 'none' | 'below' } = { how: 'none' }
  const destFrom = (start: Dest, path: Path): Dest => {
    let state = start.state
    let plain = true === start.plain
    let stepOf = steppers.get(start.v)
    if (undefined === stepOf) steppers.set(start.v, (stepOf = stepper(start.v)))
    for (const seg of path) {
      if ('data' === state) break
      const from = kindFrom(start.v, state)
      state = stepOf(state, seg, how)
      plain =
        'data' === state &&
        'ext' !== how.how &&
        'none' !== how.how &&
        !('rest' === how.how && 'schema' === from)
    }
    const out: Dest = plain ? { state, v: start.v, plain } : { state, v: start.v }
    if (undefined !== start.b) out.b = destFrom(start.b, path)
    return out
  }
  const rootDest: Dest = { state: index.root.state, v: mv }

  // How the bundle reads a place: by the description's version.
  const bOf = (d: Dest): Dest => d.b ?? d
  // Whether what Decision 37 asks of a target, whether the bundle
  // reads it as its document did, is asked of a location. It is asked
  // of one in a document of another version than the description's.
  // It is asked too of content that nothing gave a type, in a set that
  // has a document of another version: its own document may be read by
  // the description's version, a document that declares none is, and
  // it may still be named from a place that the two versions read
  // differently, which gives it a type in the bundle that it did not
  // have. A set of one version has no such place, and is bundled as it
  // was before. The set is the documents that the description leads
  // to: the ones a reference or a mapping value of it names or lands
  // in, and of those in turn. A document that is given and that
  // nothing leads to brings nothing into the bundle, and decides
  // nothing of it.
  let mixed: boolean | undefined
  const mixedSet = (): boolean => {
    if (undefined !== mixed) return mixed
    mixed = false
    if (!index.docs.some((d) => d.mv !== mv)) return mixed
    const ways = new Map<DocFacts, DocFacts[]>()
    const way = (from: DocFacts, to: DocFacts | undefined): void => {
      if (undefined === to || to === from) return
      const list = ways.get(from)
      if (undefined === list) ways.set(from, [to])
      else list.push(to)
    }
    const lead = (from: DocFacts, named: DocFacts | undefined, land: Landing): void => {
      spend()
      way(from, named)
      way(from, land.doc)
      way(from, land.miss?.doc)
    }
    for (const site of index.sites) lead(site.loc.doc, site.targetDoc, index.landing(site))
    for (const m of index.mappings) lead(m.loc.doc, m.targetDoc, index.mappingLanding(m))
    const led = new Set<DocFacts>([home])
    for (const todo = [home]; 0 < todo.length; ) {
      for (const next of ways.get(todo.pop()!) ?? []) {
        if (led.has(next)) continue
        led.add(next)
        todo.push(next)
      }
    }
    for (const doc of led) if (doc.mv !== mv) mixed = true
    return mixed
  }
  const across = (loc: Loc | undefined): loc is Loc =>
    undefined !== loc && (loc.doc.mv !== mv || ('unknown' === loc.known && mixedSet()))
  // A state of another version as the description's version reads it,
  // where that version has a state of the name, and as data where not.
  const inMv = (d: Dest): Dest =>
    d.v === mv ? d : { state: 'data' !== slot(mv, d.state).kind ? d.state : 'data', v: mv }
  // How the bundle reads a place below one that keeps the reading of its
  // own version (`was`): by the description's, from how it reads the
  // place above. A schema is the one exception: it is read under the
  // dialect it was read under, which a `$schema` written in it says.
  const bundleAbove = (ds: Dest, was: Dest | undefined, keeps: boolean): Dest =>
    keeps && was!.v !== mv && 'schema' === slot(was!.v, was!.state).kind && 'schema' === slot(mv, was!.state).kind
      ? { state: was!.state, v: mv }
      : bOf(ds)
  // What a place is read as, coarsely: a reference, a schema, another
  // object or a list, or data. Two readings of one part that differ here
  // resolve it to different things, where it has a member that means
  // more than its value.
  // Whether the bundle reads a `$ref` alone at a place as a reference,
  // and nothing else of it: a Reference Object's place or a schema's.
  const refAlone = (d: Dest): boolean => {
    const r = readingOf(mv, d.state, { $ref: '' })
    return 'ref' === r || 'schema' === r
  }
  // Whether a list put among a resource's definitions has an item that
  // the state of its new place reads as other than data.
  const listReadOtherwise = (space: Space, key: string, list: any[]): boolean => {
    const top = schemaStates(mv)[dialectOf(space.dialect).dialect.name]
    if (undefined === top) return true
    let state = step(mv, top, key)
    if ('data' !== state) state = step(mv, state, 'x')
    if ('data' === state) return false
    const item = step(mv, state, 0)
    return list.some((v) => 'data' !== readingOf(mv, item, v))
  }
  const readingOf = (v: ModelVersion, state: string, node: any): string => {
    if ('data' === state) return 'data'
    const s = slot(v, state)
    if ('refable' === s.kind) return isMap(node) && 'string' === typeof node.$ref ? 'ref' : readingOf(v, s.target!, node)
    return 'schema' === s.kind ? 'schema' : 'object' === s.kind ? 'object' : 'list' === s.kind ? 'list' : 'data'
  }
  // Whether a part has a member that means more than its value, at any
  // depth. Each map and list is looked at once, and counted.
  // `refs` false asks only for the members that mean more in content
  // that nothing gave a type, as the description's version reads it.
  // `beside` asks besides, from 3.1, for a reference with members beside
  // it, which data ignores and a type may read: in content that stays
  // where the bundle reads data, as it was written, and that a reference
  // would give a type there.
  const looseMembers = hasIds(mv) ? LOOSE : LOOSE_EARLY
  const meanings = [new WeakMap<object, boolean>(), new WeakMap<object, boolean>(), new WeakMap<object, boolean>()]
  // Each step of these walks is counted with the reading, and held to
  // the index's allowance besides.
  let scanned = 0
  const spend = (): void => {
    if (counting) tick()
    if (index.allowance < ++scanned) refuse('openapi_work', 'bundling this description takes more than ' + EXTRA_FACTOR + ' times the work of reading its documents once', '')
  }
  const matters = (node: any, refs = true, beside = false): boolean => {
    if (null === node || 'object' !== typeof node) return false
    const meaning = meanings[refs ? 0 : beside ? 2 : 1]
    const stack: [any, boolean][] = [[node, false]]
    while (0 < stack.length) {
      const [n, after] = stack.pop()!
      if (meaning.has(n)) continue
      const kids = Object.keys(n)
        .map((k) => n[k])
        .filter((v) => null !== v && 'object' === typeof v)
      if (!after) {
        spend()
        const keys = Array.isArray(n) ? [] : Object.keys(n)
        const read = !refs && beside && hasIds(mv) && 'string' === typeof n.$ref && 1 < keys.length
        if (read || keys.some((k) => (refs ? MEANING : looseMembers).has(k))) {
          meaning.set(n, true)
          continue
        }
        stack.push([n, true])
        for (const k of kids) if (!meaning.has(k)) stack.push([k, false])
      } else meaning.set(n, kids.some((k) => true === meaning.get(k)))
    }
    return true === meaning.get(node)
  }

  // How the model reads a location below a place that holds `from` and
  // is read as `ds`: as a copy made there reads it, step by step. Content
  // that has the type of its place is read as it was.
  // What it says of a location follows from what it says of the one
  // above, so each is worked out once for a place and a reading, and
  // counted.
  const destMemo = new Map<Loc, { ds: Dest; at: Map<Loc, Dest> }>()
  const destAt = (from: Loc, ds: Dest, to: Loc): Dest => {
    let memo = destMemo.get(from)
    if (undefined === memo || memo.ds !== ds) destMemo.set(from, (memo = { ds, at: new Map() }))
    const chain: Loc[] = []
    let d = ds
    let cur = from
    for (let p: Loc | undefined = to; undefined !== p && p !== from; p = p.parent) {
      const had = memo.at.get(p)
      if (undefined !== had) {
        d = had
        cur = p
        break
      }
      chain.push(p)
    }
    for (let i = chain.length - 1; 0 <= i; i--) {
      if ('data' === d.state) {
        memo.at.set(chain[i], d)
        continue
      }
      spend()
      const was: Dest | undefined = 'data' !== cur.state ? { state: cur.state, v: cur.doc.mv } : undefined
      const keeps = undefined !== was && holds(was) === holds(d)
      const next = destFrom(keeps ? was : d, [chain[i].seg])
      if (undefined !== d.b || (keeps && was.v !== mv)) next.b = destFrom(bundleAbove(d, was, keeps), [chain[i].seg])
      d = next
      cur = chain[i]
      memo.at.set(cur, d)
    }
    return d
  }

  // A name for a target: the last step to it, or for a whole document
  // the name of its file. A component's name has letters, digits, `.`,
  // `-` and `_`.
  const nameOf = (land: Landing): string => {
    const path = land.path!
    let name: string
    if (0 < path.length) name = String(path[path.length - 1])
    else {
      const last = withoutFragment(land.doc!.key).replace(/[?].*$/s, '').replace(/\/+$/, '').split('/').pop() ?? ''
      name = last.replace(/\.[A-Za-z0-9]+$/, '')
      try {
        name = decodeURIComponent(name)
      } catch {
        // A name that is no percent-encoding is taken as it is.
      }
    }
    name = name.replace(/[^A-Za-z0-9._-]/g, '_')
    return '' === name ? 'bundled' : name
  }

  // The landing that is a whole location.
  const whole = (loc: Loc): Landing => ({ found: true, doc: loc.doc, path: pathOf(loc), node: loc.raw, loc })

  // Whether a text, read against a base, names the description itself.
  const namesHome = (text: string, base: string): boolean => {
    try {
      const doc = withoutFragment(normalizeUri(resolveUri(base, text)))
      return doc === home.uri || doc === home.key
    } catch {
      return false
    }
  }

  // The text of a reference that is left as it was written: it names
  // what it named, read against the base of the space it is in now. In
  // the description's own space, one that names the description by its
  // URI is written as the fragment alone, as a reference to a place in
  // it is. The bundle may have that place though the documents did not,
  // and the bundle of the bundle would write it so.
  const leftAs = (text: string, from: string, space: { res: Loc | null; base: string }): string => {
    const moved = rebase(text, from, space.base)
    if (null !== space.res || moved.startsWith('#') || !namesHome(moved, space.base)) return moved
    const hash = moved.indexOf('#')
    return hash < 0 ? '#' : moved.slice(hash)
  }

  // The text of a reference that is left, where it names a place by a
  // schema resource's identifier and the description's version reads
  // none: the bundle has no resource of that identifier, so the text
  // names the place in its own document.
  const byPlace = (text: string, from: string, space: { res: Loc | null; base: string }): string | undefined => {
    if (hasIds(mv)) return undefined
    const where = index.locate(text, from)
    if (undefined === where.target || undefined === where.doc) return undefined
    let named: string
    try {
      named = withoutFragment(normalizeUri(resolveUri(from, text)))
    } catch {
      return undefined
    }
    if (named === where.doc.key || named === where.doc.uri) return undefined
    const uri = where.doc.key + (0 === where.target.length ? '' : '#' + fragment(where.target))
    return ABSOLUTE.test(text) ? uri : relativeTo(space.base, uri)
  }

  // The text of a reference in a schema resource that is left because
  // the resource's definitions have no place for its target. Where it
  // named the target through a reference of the description, that place
  // of the description holds something else in the bundle: a reference
  // that stands for the target. The bundle of the bundle would take that
  // for what is named, and copy it in. So the text names the target in
  // its own document, which the bundle does not have.
  const outsideAs = (text: string, from: string, land: Landing, space: { res: Loc | null; base: string }): string | undefined => {
    if (null === space.res || undefined === land.doc || land.doc === home || !namesHome(text, from)) return undefined
    const path = land.path!
    const uri = land.doc.key + (0 === path.length ? '' : '#' + fragment(path))
    return ABSOLUTE.test(text) ? uri : relativeTo(space.base, uri)
  }

  // The object that a value of plain JSON is in: the nearest location
  // above it that the model gives a type.
  const typedAbove = (loc: Loc): Loc | undefined => {
    for (let p = loc.parent; undefined !== p; p = p.parent) if ('typed' === p.known) return p
    return undefined
  }

  // Whether a location has its type from a reference alone, in a place
  // where the object above it reads plain JSON: a schema's `default`, on
  // which a reference landed before anything read the schema. In the
  // bundle that object is read first, wherever it is, and no reference
  // makes the part what it was. It is what it was only by itself.
  const plainParts = new Map<Loc, boolean>()
  const isPlainPart = (loc: Loc): boolean => {
    if ('typed' !== loc.known) return false
    let has = plainParts.get(loc)
    if (undefined === has) {
      const above = typedAbove(loc)
      has = false
      if (undefined !== above) {
        const by = destAt(above, { state: above.state, v: above.doc.mv }, loc)
        has = 'data' === by.state && true === by.plain
      }
      plainParts.set(loc, has)
    }
    return has
  }

  // What the entry has as written at a path, where it has a map there.
  const entryAt = (path: Path): any => {
    let node = raw
    for (const seg of path) node = isMap(node) && own(node, String(seg)) ? node[seg] : undefined
    return node
  }

  // Where the description's schema components are: a mapping value that
  // reads as a name hopes for one of that name there.
  const schemasAt = sectionOf('schema')

  // The maps that a reference lands on, each with the references that
  // do. Only a reference the bundle may have counts: one in the
  // description, or in a document that something there leads to. A
  // bundle has none of the others, and its own bundle would not see
  // them. It depends on the index alone, so it is built once for every
  // writing, in steps that are counted, each site and mapping value a
  // step and each document reached one more.
  let landedOn: Set<Loc> | undefined
  const landedBy = new Map<Loc, Loc[]>()
  const isLandedOn = (loc: Loc): boolean => {
    if (undefined === landedOn) {
      const ways = new Map<DocFacts, DocFacts[]>()
      const way = (from: DocFacts, land: Landing): void => {
        if (!land.found || undefined === land.doc || land.doc === from) return
        const to = ways.get(from)
        if (undefined === to) ways.set(from, [land.doc])
        else to.push(land.doc)
      }
      for (const site of index.sites) {
        spend()
        way(site.loc.doc, index.landing(site))
      }
      for (const m of index.mappings) {
        spend()
        way(m.loc.doc, index.mappingLanding(m))
      }
      const reached = new Set<DocFacts>([home])
      for (const queue = [home]; 0 < queue.length; ) {
        spend()
        for (const next of ways.get(queue.pop()!) ?? []) {
          if (!reached.has(next)) {
            reached.add(next)
            queue.push(next)
          }
        }
      }
      landedOn = new Set()
      for (const site of index.sites) {
        spend()
        if (!reached.has(site.loc.doc)) continue
        const land = index.landing(site)
        if (!land.found || undefined === land.loc) continue
        landedOn.add(land.loc)
        const by = landedBy.get(land.loc)
        if (undefined === by) landedBy.set(land.loc, [site.loc])
        else by.push(site.loc)
      }
    }
    return landedOn.has(loc)
  }

  // Whether a location is in a region that a reference typed.
  const regioned = (loc: Loc): boolean => {
    for (let p: Loc | undefined = loc; undefined !== p; p = p.parent) if (undefined !== p.region) return true
    return false
  }

  // Whether a pointer is read on through a reference into another
  // document on its way, though it comes back to its own.
  let sitesAt: Map<DocFacts, Map<string, SiteFacts>> | undefined
  const crosses = (land: Landing, doc: DocFacts): boolean => {
    if (undefined === land.through) return false
    if (undefined === sitesAt) {
      sitesAt = new Map()
      for (const site of index.sites) {
        spend()
        let at = sitesAt.get(site.loc.doc)
        if (undefined === at) sitesAt.set(site.loc.doc, (at = new Map()))
        at.set(site.at, site)
      }
    }
    for (const a of land.through) {
      const site = sitesAt.get(doc)?.get(a)
      if (undefined === site) return true
      const via = index.landing(site)
      if (undefined !== via.doc && via.doc !== doc) return true
    }
    return false
  }

  // The places that a pointer reads into, by document, with every place
  // above them: a member that is written beside a reference, and is read
  // by no version there, is still what a pointer to it names.
  // Each location is marked once, from the landing up to the first
  // location marked already, and a landing on a leaf marks its holder and
  // the member's name.
  let pointedLocs: Set<Loc> | undefined
  const pointedLeaves = new Map<Loc, Set<string>>()
  const isPointedAt = (holder: Loc, name: string): boolean => {
    if (undefined === pointedLocs) {
      const marked = new Set<Loc>()
      const holders = new Map<string, Loc | undefined>()
      const mark = (loc: Loc | undefined): void => {
        for (let p = loc; undefined !== p && !marked.has(p); p = p.parent) {
          spend()
          marked.add(p)
        }
      }
      const add = (land: Landing): void => {
        if (!land.found || undefined === land.doc || undefined === land.path) return
        if (undefined !== land.loc) return mark(land.loc)
        if (0 === land.path.length) return
        const up = land.path.slice(0, -1)
        const key = land.doc.key + '#' + JSON.stringify(up)
        if (!holders.has(key)) holders.set(key, index.landingAt(up, land.doc).loc)
        const holder = holders.get(key)
        if (undefined === holder) return
        mark(holder)
        let names = pointedLeaves.get(holder)
        if (undefined === names) pointedLeaves.set(holder, (names = new Set()))
        names.add(String(land.path[land.path.length - 1]))
      }
      for (const site of index.sites) add(index.landing(site))
      for (const m of index.mappings) add(index.mappingLanding(m))
      pointedLocs = marked
    }
    const kid = index.child(holder, name)
    return undefined !== kid ? pointedLocs.has(kid) : pointedLeaves.get(holder)?.has(String(name)) === true
  }

  // One writing of the bundle. `tops` is given for a second one: the
  // targets that were found to hold other targets, each with the type
  // it was brought in as, so that such a target is brought once and
  // what is in it is named there.
  const write = (tops: Map<Loc, string | null> | undefined, hoped: Hoped, spared: Set<Loc>, cut: Cut) => {
    const embedded: Embedded[] = []
    const left: Left[] = []
    const dialects: Declared[] = []
    // The targets put among the description's components, each with the
    // type the reference to it expects.
    const units = new Map<Loc, string | null>()
    // What this writing finds that a reference names and does not find,
    // and what it made that such a reference could find: the places it
    // gave a name, the maps it made to hold them, and the anchors that
    // came into a space with content that moved.
    const wished = noHopes()
    const given = new Set<string>()
    const made = new Set<string>()
    const anchored = new Set<string>()
    // The members this writing left out of a target, and the locations
    // it found inside a target by where the target is.
    const dropped = new Set<Loc>()
    const droppedLeaves = new Map<Loc, Set<string>>()
    const through = new Set<Loc>()
    const throughLeaves = new Map<Loc, Set<string>>()
    // Whether a writing before this one left out the location, the value
    // `rest` names in it, or a map or list it is in. And a location found
    // where it was written, or by where its target is, to be asked
    // after this writing whether it left out any of those.
    const isCut = (hl: Loc, rest: Path): boolean => {
      if (1 === rest.length && cut.leaves.get(hl)?.has(String(rest[0])) === true) return true
      if (1 === rest.length) {
        const kid = index.child(hl, String(rest[0]))
        if (undefined !== kid && cut.locs.has(kid)) return true
      }
      for (let p: Loc | undefined = hl; undefined !== p; p = p.parent) if (cut.locs.has(p)) return true
      return false
    }
    const noteThrough = (hl: Loc, rest: Path): void => {
      if (1 === rest.length) addLeaf(throughLeaves, hl, String(rest[0]))
      else through.add(hl)
    }
    // A member left out of what was written: what is in it, or the
    // value it is, is not where the target is.
    const dropOut = (loc: Loc, k: string): void => {
      const kid = index.child(loc, k)
      if (undefined !== kid) dropped.add(kid)
      else addLeaf(droppedLeaves, loc, k)
    }
    const hopedUnder = (key: string): boolean => hoped.under.has(key) || wished.under.has(key)
    const hopedExact = (key: string): boolean => hoped.exact.has(key) || wished.exact.has(key)
    const hopedAnchor = (key: string): boolean => hoped.anchors.has(key) || wished.anchors.has(key)
    // A place that is hoped for, of which the first `there` steps are
    // there. A new place is a few steps past what is there, so only so
    // many of the places on the way count.
    const wishAt = (doc: DocFacts, path: Path, there: number): void => {
      if (path.length - there <= NEW_STEPS) wished.exact.add(keyOf(doc, path))
      const top = Math.min(path.length, there + NEW_STEPS)
      for (let n = there + 1; n <= top; n++) wished.under.add(keyOf(doc, path.slice(0, n)))
    }
    const wish = (land: Landing | undefined): void => {
      const miss = land?.miss
      if (undefined !== miss) wishAt(miss.doc, [...miss.path, ...miss.rest], miss.path.length)
    }
    // What a URI reference names and does not find, read against a base.
    const wishOf = (text: string, base: string): void => {
      const where = index.locate(text, base)
      if ('no-anchor' === where.why) {
        const abs = text.startsWith('#') ? base + text : normalizeUri(resolveUri(base, text))
        wished.anchors.add(withoutFragment(abs) + '#' + (fragmentOf(abs) ?? ''))
      } else if (undefined !== where.target) wish(index.landingAt(where.target, where.doc))
    }

    // A copy is made of each target once, but for one written in the
    // place of its reference where that place is not its alone. Those
    // can multiply, so the copying is held to the index's allowance.
    let copied = 0
    const work = (at: At) => {
      if (counting) tick()
      if (index.allowance < ++copied) {
        refuse(
          'openapi_work',
          'bundling this description takes more than ' + EXTRA_FACTOR + ' times the work of reading its documents once',
          pointerAt(at),
        )
      }
    }

    const rootSpace: Space = {
      res: null,
      node: undefined,
      at: [],
      base: home.uri,
      dialect: home.rootDialect,
      defs: new Map(),
      values: new Map(),
      anchors: new Set(),
    }
    // A place of a space, as the documents have it: in the description
    // for its own space, and in a schema resource where that was written.
    const originOf = (space: Space, rel: Path): string =>
      null === space.res ? keyOf(home, rel) : keyOf(space.res.doc, [...pathOf(space.res), ...rel])

    // The map of a space that targets are put in, by its path from the
    // space's root: the names it has, as written and as given since. Null
    // where the bundle has no such map and makes none. Something else is
    // there, which a new map would take the place of: a value that is no
    // map, or a reference, which has the members of what it names. Or a
    // reference names the place and finds nothing, and would find the map.
    // Or a reference lands on the map itself, which would then have more.
    // A resource that the bundle has in two places has a map in each,
    // and the same names are given in both: the two are one resource to
    // whatever reads the bundle, and a fragment in one is read in either.
    const holders = new Map<string, Set<string> | null>()
    // Which references count is `isLandedOn`'s. A map that only
    // references the bundle did not bring land on is spared, once a
    // writing has shown it: see `settle`.
    const refused = new Set<Loc>()
    const visited = new Set<Loc>()
    const holderOf = (space: Space, section: Path): Set<string> | null => {
      const key = pointer([...space.at, ...section])
      const had = holders.get(key)
      if (undefined !== had) return had
      const names = ((): Set<string> | null => {
        let node: any = null === space.res ? raw : space.res.raw
        let loc: Loc | undefined = null === space.res ? index.root : space.res
        // A root that is a reference is written as what it names.
        if (null === space.res && undefined !== index.root.site) return null
        for (let i = 0; i < section.length; i++) {
          const seg = String(section[i])
          if (!isMap(node) || !own(node, seg)) {
            const fresh: string[] = []
            for (let n = i + 1; n <= section.length; n++) {
              const at = originOf(space, section.slice(0, n))
              if (hopedExact(at)) return null
              fresh.push(at)
            }
            for (const at of fresh) made.add(at)
            return new Set()
          }
          const v = node[seg]
          loc = undefined === loc ? undefined : index.child(loc, seg)
          if (!isMap(v) || undefined !== loc?.site) return null
          node = v
        }
        if (undefined !== loc && isLandedOn(loc) && !spared.has(loc)) {
          refused.add(loc)
          return null
        }
        return new Set(Object.keys(node))
      })()
      holders.set(key, names)
      return names
    }

    // Where the components of a type go, with the names taken there. Null
    // where the version has no such place, or the description has it for
    // something else.
    const placeOf = (type: string | null): { section: Path; names: Set<string> } | null => {
      const section = sectionOf(type)
      const names = null === section ? null : holderOf(rootSpace, section)
      return null === section || null === names ? null : { section, names }
    }

    // A name that a map does not have, for a target that would be named
    // `want`: that name, or it with a number. A name is passed over where
    // a reference hopes for it. The search goes on from where the last
    // one for that name ended, so that many targets of one name cost a
    // step each.
    const counts = new Map<string, number>()
    const unique = (space: Space, section: Path, names: Set<string>, want: string): string => {
      const holder = originOf(space, section)
      const count = pointer([...space.at, ...section]) + '\u0000' + want
      let n = counts.get(count) ?? 1
      let name = 1 === n ? want : want + '_' + n
      while (names.has(name) || hopedUnder(holder + '/' + name)) name = want + '_' + ++n
      counts.set(count, n + 1)
      names.add(name)
      given.add(holder + '/' + name)
      return name
    }

    const queue: Unit[] = []
    const later: Later[] = []
    // The references of the description's own space that were left for
    // want of a place for their target, each with its row of `left`: one
    // whose target was being written around it, and one that the bundle
    // had no place for. The target may get a place of its own later in
    // the writing.
    const around: { out: any; at: At; loc: Loc; row: Left; gives: string | null; lost: string[] }[] = []
    // The targets being written in the place of a reference, and the
    // places being written that a reference's own fields will be laid
    // over, each with the names of those fields: such a place is no
    // target's alone, nor is it for a target that is written there
    // because the first is a reference to it.
    const inlining = new Set<Loc>()
    const inlined = new Set<Loc>()
    const overlaid = new Map<string, Set<string>>()
    // How the model reads each place that the description's own space
    // has a target at.
    const seats = new Map<Loc, Dest>()
    // Each place a target was given by being written in the place of a
    // reference, with what the space had for the target before: a place
    // in a member that is left out afterwards is taken back.
    const seatings: { space: Space; loc: Loc; at: At; set: Path; had: Path | undefined; hadSeat: Dest | undefined }[] = []
    // The references with a type that were written to land on a place of
    // the bundle, each with where it is written. A mapping value is one,
    // of a schema: it types what it names, as a reference does.
    const landings: { at: At; to: string; gives: string | null; loc: Loc }[] = []
    const givenBy = (from: From, ds: Dest): string | null => (from.mapping ? 'schema' : expectAt(bOf(ds)))
    // The parts of targets that a reference gave a type, each where it
    // was written in a place the bundle reads as data, or as another
    // type: `never` says that the place has a type of its own, or is one
    // that the model reads plain JSON in, so that no
    // reference can make the part what it was.
    const edges: { at: At; loc: Loc; never?: boolean }[] = []

    // Whether a location is where it was written, in its own space: in
    // the description's own content, or in a schema resource that the
    // bundle has whole. It is read there against the base it was written
    // for, which content under an identifier that another schema has is
    // not.
    const settledAt = (loc: Loc, space: Space): boolean =>
      resourceOf(loc) === space.res && (null !== space.res || loc.doc === home) && loc.base === space.base

    // Where a space already has a location: itself, or inside a target
    // that it has.
    // A member that a writing left out of a target is not there, and
    // what is in it is found nowhere in the target (`cut`).
    const within = (space: Space, loc: Loc): Path | undefined => {
      for (let p: Loc | undefined = loc; undefined !== p; p = p.parent) {
        const got = space.defs.get(p)
        if (undefined !== got) {
          if (p !== loc) through.add(loc)
          return [...got, ...pathOf(loc).slice(pathOf(p).length)]
        }
        if (cut.locs.has(p)) return undefined
      }
      return undefined
    }

    // Where the description's own space has a location in a place that
    // the model reads by where it is: in the nearest target above it
    // that is so placed.
    const seated = (loc: Loc): Path | undefined => {
      for (let p: Loc | undefined = loc; undefined !== p; p = p.parent) {
        const got = rootSpace.defs.get(p)
        if (undefined === got) {
          if (cut.locs.has(p)) return undefined
          continue
        }
        // Read there by its own version and by the description's.
        const d = destAt(p, seats.get(p)!, loc)
        if ('data' !== d.state && 'data' !== bOf(d).state) {
          if (p !== loc) through.add(loc)
          return [...got, ...pathOf(loc).slice(pathOf(p).length)]
        }
      }
      return undefined
    }

    // Put a target in a map of the space, to be copied there, and give
    // where it will be, from the space's root. A target is put once, but
    // for one that the space has only where it is not read as what it
    // is: that one is put `again`, where it is.
    const put = (
      land: Landing,
      space: Space,
      section: Path,
      names: Set<string>,
      expect: string | null,
      again = false,
    ): Path => {
      const loc = land.loc
      const key = land.doc!.key + '#' + pointer(land.path!)
      const had = undefined === loc ? space.values.get(key) : space.defs.get(loc)
      if (undefined !== had && !again) return had
      const name = unique(space, section, names, nameOf(land))
      const rel = [...section, name]
      const start: Dest = null === space.res ? rootDest : { state: space.res.state, v: space.res.doc.mv }
      if (start.v !== mv) start.b = inMv(start)
      const ds = destFrom(start, rel)
      if (undefined === loc) space.values.set(key, rel)
      else space.defs.set(loc, rel)
      if (undefined !== loc && space === rootSpace) {
        units.set(loc, expect)
        seats.set(loc, ds)
      }
      queue.push({ node: land.node, loc, space, at: [...space.at, ...rel], rel, dd: space.dialect, ds })
      embedded.push({
        at: pointer([...space.at, ...rel]),
        doc: land.doc!.key,
        from: pointer(land.path!),
        as: null === space.res ? 'component' : 'defs',
      })
      return rel
    }

    // On the second writing: bring the target that holds a location,
    // where one was found to.
    const brought = (loc: Loc): void => {
      if (undefined === tops) return
      let top: Loc | undefined
      for (let p: Loc | undefined = loc; undefined !== p; p = p.parent) if (tops.has(p)) top = p
      if (undefined === top || rootSpace.defs.has(top)) return
      const expect = tops.get(top)!
      const place = placeOf(expect)
      if (null !== place) put(whole(top), rootSpace, place.section, place.names, expect)
    }

    // Why a landing is itself a reference that names nothing, if it is
    // one, through as many references as it takes. A reference to such
    // a one is left as that one is, as resolving leaves it, so nothing
    // is written in its place. References that come round to one of
    // themselves name something: each other.
    const danglingAt = (land: Landing): string | undefined => {
      const seen = new Set<Loc>()
      for (let loc = land.loc; undefined !== loc && undefined !== loc.site; ) {
        if (seen.has(loc)) return undefined
        seen.add(loc)
        const next = index.landing(loc.site)
        if (!next.found) return true === next.loop ? 'loop' : (loc.site.why ?? 'not-found')
        loc = next.loc
      }
      return undefined
    }

    // Whether a target is read in a place as the documents read it,
    // where that matters to what it resolves to. Under `slots: 'all'`
    // content that nothing gave a type is read where it goes, as a
    // reference in data is read in the documents.
    // A target that is itself a reference, with nothing beside it that
    // its own version reads, resolves to what it names wherever it is
    // under `slots: 'all'`, which follows a reference in data too.
    const fits = (land: Landing, d: Dest): boolean => {
      const loc = land.loc
      // A list that a reference gave the type of an object holds data:
      // a place of that type reads its items as members, and a member
      // that means more is read where the documents read none. That is
      // so in a set of one version too.
      if (undefined !== loc && Array.isArray(land.node) && 'data' !== bOf(d).state) {
        for (let i = 0; i < land.node.length; i++) {
          const item = land.node[i]
          if (!isMap(item) && !Array.isArray(item)) continue
          if ('data' !== (index.child(loc, i)?.state ?? 'data')) continue
          if ('data' !== destFrom(bOf(d), [i]).state && matters(item)) return false
        }
      }
      if (!across(loc)) return true
      const loose = all && 'unknown' === loc.known
      if (all && undefined !== loc.site && isMap(land.node)) {
        const beside = readBeside(loc.doc.mv, loc.site, loc.site.alone)
        if (Object.keys(land.node).every((k) => '$ref' === k || !isRead(beside, k))) return true
      }
      const docs = readingOf(loc.doc.mv, 'typed' === loc.known ? loc.state : 'data', land.node)
      return docs === readingOf(mv, bOf(d).state, land.node) || !matters(land.node, !loose)
    }
    // The same, for a target that the description's own space has inside
    // another, where the bundle reads it with a type: as the nearest
    // target above it that has a seat reads it there.
    // Where the bundle reads data that is not plain JSON, the first
    // reference to land there gives it a type, as the index has it: one
    // that does, on what the documents read as data, makes it more. That
    // type may read the members beside a reference that stayed there as
    // written, which the documents ignore.
    // The nearest place above a location that a target was put in, once
    // for each location while no target is put.
    const nearest = new Map<Loc, { stamp: number; at: Loc | null }>()
    const seatedAbove = (loc: Loc): Loc | null => {
      const stamp = seats.size + rootSpace.defs.size
      const chain: Loc[] = []
      let found: Loc | null = null
      for (let p: Loc | undefined = loc; undefined !== p; p = p.parent) {
        const had = nearest.get(p)
        if (undefined !== had && had.stamp === stamp) {
          found = had.at
          break
        }
        spend()
        if (undefined !== seats.get(p) && undefined !== rootSpace.defs.get(p)) {
          found = p
          nearest.set(p, { stamp, at: p })
          break
        }
        chain.push(p)
      }
      for (const p of chain) nearest.set(p, { stamp, at: found })
      return found
    }
    const fitsWithin = (land: Landing, loc: Loc, gives: string | null): boolean => {
      if (!across(loc)) return true
      const p = seatedAbove(loc)
      if (null === p) return true
      const d = destAt(p, seats.get(p)!, loc)
      const b = bOf(d)
      if ('data' !== b.state) return fits(land, d)
      const loose = all && 'unknown' === loc.known
      if (true === b.plain || null === gives) return true
      if ('typed' === loc.known) {
        // The documents typed it by its own version's state of that type.
        // The bundle types it by the description's, which may read a
        // `$ref` in it as a reference where the other did not.
        if ('schema' === gives || 'pathItem' === gives) return true
        const ref = isMap(land.node) && 'string' === typeof land.node.$ref
        return (ref ? 'ref' : 'object') === readingOf(loc.doc.mv, loc.state, land.node) || !matters(land.node)
      }
      return !matters(land.node, !loose, loose)
    }
    // Whether a place reads a `$ref` as a reference.
    const readsRef = (d: Dest): boolean => {
      const b = bOf(d)
      if ('data' === b.state) return false
      const s = slot(mv, b.state)
      return 'refable' === s.kind || 'schema' === s.kind || ('object' === s.kind && 'pathItem' === s.type)
    }
    // Where a reference comes to in the end, through the references on
    // the way, where nothing beside one of them is read: it stands for
    // that. One that names nothing is left as it is, and one with members
    // beside it that are read has no place.
    const passOn = (land: Landing): { land: Landing } | { left: string } => {
      const why = danglingAt(land)
      if (undefined !== why) return { left: why }
      const seen = new Set<Loc>()
      let cur = land
      for (let loc = cur.loc; undefined !== loc && undefined !== loc.site; loc = cur.loc) {
        const site = loc.site
        if (seen.has(loc)) return { left: 'outside' }
        seen.add(loc)
        spend()
        if (limit < seen.size) refuse('openapi_depth', 'a chain of references is longer than maxDepth (' + limit + ')', '')
        const beside = isMap(loc.raw) ? Object.keys(loc.raw).filter((k) => '$ref' !== k) : []
        const read = readBeside(loc.doc.mv, site, site.alone)
        if (('pathItem' === site.kind && 0 < beside.length) || beside.some((k) => isRead(read, k))) return { left: 'outside' }
        cur = index.landing(site)
      }
      return { land: cur }
    }

    // Write a target in the place of the reference that names it, in the
    // space the reference is in. Where it stands there alone, and the
    // place reads it as what it is, that place is the target's from then
    // on. Where the reference lays members of its own over it, those
    // members of the target are not written: the bundle has nothing of
    // them, so nothing in them has a place in it.
    const inline = (
      land: Landing,
      space: Space,
      at: At,
      dd: string,
      ds: Dest,
      lays: string[] | null,
      expect: string | null,
    ): { inline: any } | { left: string } => {
      const loc = land.loc
      const place = pointerAt(at)
      const outer = overlaid.get(place)
      const skip = null === lays ? outer : new Set([...(outer ?? []), ...lays])
      if (undefined !== loc) {
        if (inlining.has(loc)) return { left: 'cycle' }
        if (limit <= inlining.size) {
          refuse('openapi_depth', 'targets written one inside another deeper than ' + limit, place)
        }
        inlining.add(loc)
        inlined.add(loc)
        if (undefined === skip && (null === expect || holds(ds) === expect)) {
          const set = stepsOf(at).slice(space.at.length)
          seatings.push({ space, loc, at, set, had: space.defs.get(loc), hadSeat: space === rootSpace ? seats.get(loc) : undefined })
          space.defs.set(loc, set)
          if (space === rootSpace) seats.set(loc, ds)
        }
      }
      if (null !== lays) overlaid.set(place, skip!)
      let value: any
      try {
        value = copy(land.node, loc, space, at, dd, ds, skip)
      } finally {
        if (undefined !== loc) inlining.delete(loc)
        if (null !== lays) {
          if (undefined === outer) overlaid.delete(place)
          else overlaid.set(place, outer)
        }
      }
      embedded.push({ at: place, doc: land.doc!.key, from: pointer(land.path!), as: 'inline' })
      return { inline: value }
    }

    // Whether what a mapping value names can be brought in as a schema.
    // The index types a map that the model gives no state as one, where
    // a mapping value is the first to land on it. So a map that is no
    // schema here is of another type, or of another version's model, and
    // read as a schema where it is brought to it would hold references
    // that nothing has read.
    const schemaAt = (land: Landing): boolean => {
      const loc = land.loc
      if (undefined === loc || !isMap(loc.raw)) return true
      return 'unknown' !== loc.known && 'schema' === slot(loc.doc.mv, loc.state).kind
    }

    // The new text of what names a target, or the value to write in its
    // place.
    const refer = (
      from: From,
      land: Landing,
      space: Space,
      at: At,
      dd: string,
      ds: Dest,
    ): { ref: string } | { inline: any } | { left: string } => {
      const text = from.text
      // What names it is where it was written, in its own space. A
      // fragment alone is then read in the space it was written for,
      // which has every place it had: it stands. But for one whose
      // pointer is read on through a reference into another document.
      // That reference may be one the bundle cannot keep, and a reader
      // that takes a pointer by the letter reads on through none. It is
      // written to name where the bundle has what it named.
      const settled = settledAt(from.loc, space)
      const lloc = land.loc
      if (settled && text.startsWith('#') && (undefined === land.doc || land.doc === from.loc.doc) && !crosses(land, from.loc.doc)) {
        // It lands where the documents have what it names: on a part of
        // the description's own content that a reference typed, which is
        // read as it was if a reference of that type lands on it.
        if (null === space.res && land.doc === home && undefined !== land.loc && undefined !== land.loc.region) {
          landings.push({ at, to: pointer(pathOf(land.loc)), gives: givenBy(from, ds), loc: land.loc })
        }
        return { ref: text }
      }
      const path = land.path!
      // A value that is no map or list is in the container above it, but
      // for a document that is one such value.
      const hl = lloc ?? (0 === path.length ? undefined : index.landingAt(path.slice(0, -1), land.doc).loc)
      if (undefined === hl && 0 < path.length) return { left: 'not-found' }
      // A value that is no map or list is given no type by what lands
      // on it, and neither is the container that holds it.
      const rest: Path = undefined === lloc && 0 < path.length ? [path[path.length - 1]] : []

      if (undefined !== hl) {
        const lres = resourceOf(hl)
        if (null !== lres) {
          // It lands in a schema resource, which the bundle has whole
          // and by its own identifier.
          const inner = pathOf(hl).slice(pathOf(lres).length)
          const rel = [...inner, ...rest]
          if (lres.doc !== home) {
            brought(lres)
            // The bundle has to read its identifier, so it has to be
            // where a schema is read: among the schemas, or in one of
            // them where a schema is. The outermost resource it is in
            // comes whole where it is so in that one, and else it comes
            // by itself.
            if (undefined === seated(lres)) {
              const place = placeOf('schema')
              if (null === place) return { left: 'outside' }
              const top = topOf(lres)
              const read = destAt(top, destFrom(rootDest, [...place.section, 'x']), lres)
              put(whole('data' === read.state || 'data' === bOf(read).state ? lres : top), rootSpace, place.section, place.names, 'schema')
            }
          }
          if (space.res === lres) return { ref: '#' + fragment(rel) }
          // A part of the resource that a reference gave a type, where
          // the resource itself reads plain JSON: a `default`, on which a
          // reference landed before anything read the schema around it.
          // No reference makes it what it was there, so it is brought by
          // itself, where its type is read.
          if (undefined !== lloc && lloc !== lres && lres.doc !== home && isPlainPart(lloc)) {
            const had = space.defs.get(lloc)
            if (undefined !== had) return { ref: '#' + fragment(had) }
            const type = typeAt(land)
            if (null === space.res) {
              const place = placeOf(type)
              if (null !== place) return { ref: '#' + fragment(put(land, rootSpace, place.section, place.names, type, true)) }
            } else {
              // From another resource it goes among that one's own
              // definitions, which read a schema.
              const key = undefined !== space.res.rules && space.res.rules.refAlone ? 'definitions' : '$defs'
              const names = 'schema' === type ? holderOf(space, [key]) : null
              if (null === names) return { left: 'outside' }
              return { ref: '#' + fragment(put(land, space, [key], names, 'schema', true)) }
            }
          }
          // The text may name the resource by its identifier already,
          // and then it stands. But for a relative one in the
          // description's own space that named another document: that
          // is read against where the bundle is, which the identifier
          // need not follow, and a pointer names the resource wherever
          // the bundle is.
          if (
            settled &&
            withoutFragment(normalizeUri(resolveUri(from.base, text))) === lres.base &&
            (lres.doc === home || null !== space.res || ABSOLUTE.test(text))
          ) {
            return { ref: text }
          }
          // From the description's own space a pointer reaches it, and
          // from another resource its identifier does.
          const there = lres.doc === home ? pathOf(lres) : seated(lres)
          // Where the bundle reads the part otherwise than its own
          // version did, as it does outside a resource.
          if (undefined !== hl && !fitsWithin(land, hl, givenBy(from, ds))) return { left: 'outside' }
          if (undefined !== there && 0 === rest.length) landings.push({ at, to: pointer([...there, ...inner]), gives: givenBy(from, ds), loc: hl })
          if (null === space.res && undefined !== there) return { ref: '#' + fragment([...there, ...rel]) }
          // A resource of the description's own that only a reference
          // made one is no resource until a reference types it, and an
          // identifier types nothing: it is named by the description's
          // URI and a pointer.
          if (lres.doc === home && regioned(lres)) {
            const uri = home.uri + '#' + fragment([...pathOf(lres), ...rel])
            return { ref: ABSOLUTE.test(text) ? uri : relativeTo(space.base, uri) }
          }
          const uri = lres.base + (0 === rel.length ? '' : '#' + fragment(rel))
          return { ref: ABSOLUTE.test(text) ? uri : relativeTo(space.base, uri) }
        }
      }

      if (null === space.res) {
        // In the description's own space. A place in the description
        // itself is where it was: a reference that names the document
        // by its URI is written as the pointer alone.
        // Whether the target is put again, where its type is read.
        let again = false
        if (undefined !== hl) {
          if (hl.doc === home && !isCut(hl, rest)) {
            noteThrough(hl, rest)
            return { ref: '#' + fragment([...pathOf(hl), ...rest]) }
          }
          brought(hl)
          // A value that the model reads as plain JSON is that by where it
          // is: in the object above it that has a type. Among the
          // components it would be read as one of them, and a reference
          // in it with it. So that object is brought, where its type is
          // read, and the value is named in it.
          const above = 'data' === hl.known ? typedAbove(hl) : undefined
          if (undefined !== above) {
            let seat = seated(above)
            if (undefined === seat) {
              const type = typeAt(whole(above))
              const place = placeOf(type)
              if (null === place) return { left: 'outside' }
              put(whole(above), rootSpace, place.section, place.names, type, true)
              seat = seated(above)
              if (undefined === seat) return { left: 'outside' }
            }
            // Where the bundle reads the value otherwise, a reference that
            // lands on it may give it a type that its own document has no
            // state for, and read a reference in it.
            if (!fitsWithin(land, hl, givenBy(from, ds))) return { left: 'outside' }
            return { ref: '#' + fragment([...seat, ...pathOf(hl).slice(pathOf(above).length), ...rest]) }
          }
          const got = isCut(hl, rest) ? undefined : within(rootSpace, hl)
          if (undefined !== got) noteThrough(hl, rest)
          if (undefined !== got) {
            // A reference that has its type from its new place alone, on
            // content that nothing gave a type and that the bundle has
            // where it reads data. It was written there as data, and this
            // reference would make it more: it is put again, where the
            // type is read, and the copy that is data stays data. So is a
            // part that a reference gave a type, which the bundle has
            // where the model reads plain JSON: no reference makes it
            // what it was there.
            again =
              undefined !== lloc &&
              undefined === seated(lloc) &&
              ((from.placed && 'unknown' === lloc.known) || isPlainPart(lloc))
            if (!again) {
              if (!fitsWithin(land, hl, givenBy(from, ds))) return { left: 'outside' }
              if (0 === rest.length) landings.push({ at, to: pointer(got), gives: givenBy(from, ds), loc: hl })
              return { ref: '#' + fragment([...got, ...rest]) }
            }
          }
        }
        const expect = typeAt(land) ?? from.expect
        const place = placeOf(expect)
        // A target that is itself a reference, where the components of
        // its type read none: 2.0's parameters and responses. It is named
        // by where it comes to in the end, as resolving reads it, where
        // nothing beside a reference on the way is read.
        if (null !== place && undefined !== lloc?.site && !readsRef(destFrom(rootDest, [...place.section, '_']))) {
          const end = passOn(land)
          if ('left' in end) return end
          return refer(from, end.land, space, at, dd, ds)
        }
        // A target that the place would read as another thing than the
        // documents read it as, a reference where they read an object or
        // data, has no place in the bundle.
        if (null !== place && !fits(land, destFrom(rootDest, [...place.section, '_']))) return { left: 'outside' }
        if (null === place) {
          if (!from.inline) return { left: 'outside' }
          if (!fits(land, ds)) return { left: 'outside' }
          const why = danglingAt(land)
          if (undefined !== why) return { left: why }
          // A target that has a type is written where that type is read,
          // or where data is. In a place that reads another type it would
          // be read as that one, and what is in it with it: a reference
          // in it that the documents do not read would be read.
          //
          // Under `slots: 'all'` a part that a reference gave a type may
          // stay in a place that reads data, and is read as what it was
          // where a reference lands on it again. So a place in such a
          // part reads what the documents read there, though the model
          // reads data: an operation written in the place of a Path Item
          // reference there would be read as a Path Item.
          const reads = holds(ds)
          const was =
            'data' === reads && true !== ds.plain && 'typed' === from.loc.known
              ? holds({ state: from.loc.state, v: from.loc.doc.mv })
              : reads
          if (null !== expect && 'data' !== was && was !== expect) return { left: 'outside' }
          return inline(land, rootSpace, at, dd, ds, from.lays, expect)
        }
        if (from.mapping && !schemaAt(land)) return { left: 'outside' }
        return { ref: '#' + fragment(put(land, rootSpace, place.section, place.names, expect, again)) }
      }

      // It is named from inside a schema resource, and is plain content
      // outside it, which a fragment cannot reach from there: it is
      // copied into the resource's own definitions. But for a text that
      // names the description's own place by the description's URI,
      // where it was written: the bundle has that place at that URI, and
      // the bundle of the bundle reads the text as this one does, where
      // the definitions may be hoped for here and not there.
      if (
        settled &&
        undefined !== hl &&
        hl.doc === home &&
        land.doc === home &&
        !isCut(hl, rest) &&
        0 === (land.through?.length ?? 0) &&
        normalizeUri(resolveUri(from.base, text)) === normalizeUri(home.uri + '#' + fragment(land.path!))
      ) {
        noteThrough(hl, rest)
        if (undefined !== land.loc && undefined !== land.loc.region) {
          landings.push({ at, to: pointer(pathOf(land.loc)), gives: givenBy(from, ds), loc: land.loc })
        }
        return { ref: text }
      }
      const key = undefined !== space.res.rules && space.res.rules.refAlone ? 'definitions' : '$defs'
      // A value of plain JSON is named in the object above it that has a
      // type, as in the description's own space. That object is a schema,
      // or the resource's definitions do not read it as what it is.
      const above = undefined !== hl && 'data' === hl.known ? typedAbove(hl) : undefined
      if (undefined !== above && undefined !== hl) {
        let seat = within(space, above)
        if (undefined === seat) {
          // A reference there that names nothing, read on through
          // another reference or in a document of another version, is
          // left as that one is, as it is where nothing typed the place:
          // the object above it is not copied for it. Copied, the bundle
          // of the bundle reads the pointer through the copy. A mapping
          // value has to land on a map.
          const leave = !from.mapping && (across(lloc) || 0 < (land.through?.length ?? 0))
          const why = leave ? danglingAt(land) : undefined
          if (undefined !== why) return { left: why }
          if ('schema' !== typeAt(whole(above))) return { left: 'outside' }
          const names = holderOf(space, [key])
          if (null === names) return { left: 'outside' }
          seat = put(whole(above), space, [key], names, 'schema')
        }
        return { ref: '#' + fragment([...seat, ...pathOf(hl).slice(pathOf(above).length), ...rest]) }
      }
      const got = undefined === hl ? undefined : within(space, hl)
      // A part that is what it was only by itself, which the resource
      // has inside something else: it is put again, by itself.
      const again = undefined !== lloc && isPlainPart(lloc) && !space.defs.has(lloc)
      if (undefined !== got && undefined !== hl && !again) {
        if (0 === rest.length) landings.push({ at, to: pointer([...space.at, ...got]), gives: givenBy(from, ds), loc: hl })
        return { ref: '#' + fragment([...got, ...rest]) }
      }
      if (from.mapping && !schemaAt(land)) return { left: 'outside' }
      // What goes into the resource's definitions is read as a schema
      // there. A target that the documents read as something else would
      // be read as one, and what is in it with it.
      const type = typeAt(land)
      if (null !== type && 'schema' !== type) return { left: 'outside' }
      // A target that nothing gave a type, named from a place that reads
      // data, is written in that place, as the description's own space
      // has it. Among the definitions it would be read as a schema, and
      // a reference in it would give what it lands on a type that the
      // documents do not.
      if (null === type && null === from.expect) {
        if (!from.inline) return { left: 'outside' }
        const why = danglingAt(land)
        if (undefined !== why) return { left: why }
        return inline(land, space, at, dd, ds, from.lays, null)
      }
      // One that the reference expected a type of, which its own version
      // has no state for, is data to the documents all the same, as `fits`
      // has it in the description's own space.
      if (null === type && across(lloc) && matters(land.node, !(all && 'unknown' === lloc?.known))) return { left: 'outside' }
      // Nor is a list whose items the resource's definitions read as
      // something other than data, which is what the documents read them
      // as: a reference in one would be read there.
      if (null === type && Array.isArray(land.node) && listReadOtherwise(space, key, land.node) && matters(land.node)) return { left: 'outside' }
      const names = holderOf(space, [key])
      if (null === names) return { left: 'outside' }
      return { ref: '#' + fragment(put(land, space, [key], names, 'schema', again)) }
    }

    // A discriminator's mapping value: the name of one of the
    // description's schemas, or a URI reference to a schema.
    const mapped = (v: string, holder: Loc, space: Space, at: At): string => {
      // The index says how one is read. A name stays a name.
      const where = index.locateMapping(v, holder.base)
      if ('name' === where.via) return v
      const land = undefined === where.target ? undefined : index.landingAt(where.target, where.doc)
      if (undefined === land || !land.found) {
        // What reads as a name is one, wherever it is: it hopes for a
        // schema of that name among the description's.
        if (NAME.test(v)) {
          if (null !== schemasAt) wishAt(home, [...schemasAt, v], schemasAt.length)
          return v
        }
        if ('no-anchor' === where.why) wishOf(v, holder.base)
        else wish(land)
        left.push({ at: pointerAt(at), ref: v, why: where.why ?? 'not-found' })
        return leftAs(v, holder.base, space)
      }
      const from: From = {
        loc: holder,
        text: v,
        base: holder.base,
        expect: 'schema',
        placed: false,
        inline: false,
        lays: null,
        mapping: true,
      }
      const to = refer(from, land, space, at, '', rootDest)
      if ('ref' in to) return to.ref
      if ('left' in to) left.push({ at: pointerAt(at), ref: v, why: to.left })
      const out = 'left' in to && 'outside' === to.left ? outsideAs(v, holder.base, land, space) : undefined
      return out ?? leftAs(v, holder.base, space)
    }

    // A string the object model types, in content that the bundle has:
    // what it names is named from where it is now.
    const leaf = (v: string, holder: Loc, k: string | number, space: Space, at: At, out: any, as: Dest): string => {
      const state = as.state
      if ('data' === state) return v
      if ('mapping' === state) return mapped(v, holder, space, at)
      if ('locator:operation' === state) {
        later.push({ what: 'operationRef', out, key: k, text: v, loc: holder, space, at })
        return v
      }
      const s = slot(as.v, state)
      if ('url' !== s.kind) return v
      // A URL that is relative to the description is read against the
      // base URI in force, and a server's against the URI its document
      // was retrieved from. One with variables has no form to read
      // until they are given, and stands as written.
      if ('description' === s.type) return rebase(v, holder.base, space.base)
      if ('retrieval' === s.type && !/[{}]/.test(v)) return rebase(v, holder.doc.key, home.key)
      return v
    }

    // What a string is read as: a mapping value, an operation's locator,
    // a URL that a bundle writes again, or data.
    const leafOf = (d: Dest): string => {
      if ('mapping' === d.state || 'locator:operation' === d.state) return d.state
      if ('data' === d.state) return 'data'
      const s = slot(d.v, d.state)
      return 'url' === s.kind && ('description' === s.type || 'retrieval' === s.type) ? 'url:' + s.type : 'data'
    }

    // Copy what a location holds, as written, into a space of the
    // bundle. `dd` is the schema dialect in force where the copy goes,
    // and `ds` how the object model reads the place.
    //
    // What is copied was read where it was written, by the model or by
    // the references that land on it, and is read again where it goes.
    // The two can differ for what was brought in. Content that nothing
    // gave a type may go where the model gives it one: an operation in a
    // file of its own, which a reference in data names. What it holds
    // is then read as the model reads it there, so a string in it is a
    // URL or a mapping value by where it now is, and a reference in it
    // expects the type of its place. And content may go where the model
    // reads data, with a part in it that a reference gave a type. That
    // part would be data there too, and a reference in it one in data.
    // Under `slots: 'all'`, where a reference in data is read, it goes
    // among the components of its type, and a reference to it stands in
    // its place.
    //
    // `skip` names the members that are not written: the ones that a
    // reference's own are laid over.
    //
    // A copy goes as deep as the bundle nests, on the stack. So what
    // decides how a member is copied (`below`) is done with before the
    // member is gone into, and says what to go into with: its frame is
    // not on the stack under the whole of what is below.
    const GO = Symbol('go')
    let goKid: Loc | undefined
    let goAt: At = null
    let goDest: Dest = rootDest
    function copy(node: any, loc: Loc | undefined, sp: Space, at: At, dd: string, ds: Dest, skip?: Set<string>): any {
      if (null === node || 'object' !== typeof node) return node
      work(at)
      // A target written in the place of a reference is as deep as its
      // place and its own depth together, so the bundle can nest deeper
      // than any of its documents. It is held to what one of them is.
      if (null !== at && limit <= at.n) refuse('openapi_depth', 'the bundle nests deeper than ' + limit, pointerAt(at))
      const child = (k: string | number, v: any): Loc | undefined =>
        undefined === loc || null === v || 'object' !== typeof v ? undefined : index.child(loc, k)
      // A schema resource starts here: what is in it is read against its
      // own identifier, wherever the bundle has it.
      const starts = undefined !== loc && isMap(node) && isResource(loc)
      // Plain content that is not where it was written: of another
      // document, or copied into a resource's definitions.
      const moved = undefined !== loc && !starts && !settledAt(loc, sp)
      // How a member is read where it was written, and where it goes.
      // Content that has the type of its new place is read there as it
      // was, by the model of its own version.
      const was: Dest | undefined = undefined !== loc && 'data' !== loc.state ? { state: loc.state, v: loc.doc.mv } : undefined
      // A schema of 2.0 or 3.0 that declares a dialect or an identifier,
      // which its own version did not read and the bundle's does: what is
      // in it is read against another dialect or base in the bundle.
      if (
        undefined !== loc &&
        (moved || loc.doc !== home) &&
        isMap(node) &&
        !hasIds(loc.doc.mv) &&
        hasIds(mv) &&
        'data' !== bOf(ds).state &&
        'schema' === slot(mv, bOf(ds).state).kind &&
        SPOKEN.some((m) => 'string' === typeof node[m])
      ) {
        edges.push({ at, loc, never: true })
      }
      // The identifier of such a schema, which the bundle's dialect reads:
      // where it would start a resource, what is below it would be read
      // against another base than it was, so it is left out.
      const foreignId =
        undefined !== loc &&
        isMap(node) &&
        !hasIds(loc.doc.mv) &&
        hasIds(mv) &&
        'data' !== bOf(ds).state &&
        'schema' === slot(mv, bOf(ds).state).kind
          ? dialectOf('string' === typeof node.$schema ? node.$schema : dd).dialect.id
          : undefined
      const keeps = undefined !== was && 'data' !== ds.state && holds(was) === holds(ds)
      // How the bundle reads this place, where that is not how `ds` does.
      let bHere = undefined !== ds.b || (keeps && was!.v !== mv) ? bundleAbove(ds, was, keeps) : undefined
      // A `$schema` that a schema of 2.0 or 3.0 has, which its own
      // version did not read, is read in the bundle: its members are read
      // by that dialect.
      if (
        undefined !== bHere &&
        isMap(node) &&
        'string' === typeof node.$schema &&
        hasIds(mv) &&
        !hasIds(loc!.doc.mv) &&
        'schema' === slot(mv, bHere.state).kind
      ) {
        bHere = { state: schemaStates(mv)[dialectOf(node.$schema).dialect.name] ?? bHere.state, v: mv }
      }
      const destOf = (k: string | number): Dest => {
        if ('data' === ds.state) return undefined === bHere ? ds : { ...ds, b: destFrom(bHere, [k]) }
        const d = destFrom(keeps ? was! : ds, [k])
        if (true === ds.edge) d.edge = true
        if (undefined !== bHere) d.b = destFrom(bHere, [k])
        return d
      }
      const below = (k: string | number, v: any, space: Space, dialect: string): any => {
        const kid = child(k, v)
        const next = down(at, k)
        let d = destOf(k)
        const bd = bOf(d)
        // Under `slots: 'all'`, a part that a reference typed in a place
        // that its own version reads as data, where the bundle reads a
        // type that takes a `$ref` as plainly as data does: it is put
        // among the components of its type, as in a set of one version,
        // and a reference to it is read in both.
        const hoists =
          all &&
          moved &&
          undefined !== kid &&
          'typed' === kid.known &&
          'data' === d.state &&
          'data' !== bd.state &&
          refAlone(bd)
        // A schema resource in plain content that moved. The content may
        // be written in more places than one, and the resource is
        // written in one: where the bundle has it, which is here only if
        // this is that place. Anywhere else a reference to it stands for
        // it, so that the bundle declares its identifier once.
        if (moved && undefined !== kid && ('data' !== bd.state || all) && isMap(v) && isResource(kid)) {
          const seat = kid.doc === home ? pathOf(kid) : seated(kid)
          if (undefined === seat || pointer(seat) !== pointerAt(next)) {
            const from: From = {
              loc: loc!,
              text: '',
              base: loc!.base,
              expect: 'schema',
              placed: false,
              inline: false,
              lays: null,
              mapping: false,
            }
            const to = refer(from, whole(kid), space, next, dialect, d)
            if ('ref' in to) {
              const ref = Object.create(null)
              define(ref, '$ref', to.ref)
              return ref
            }
          }
        }
        // A part that a reference gave one type, in a place that the
        // model gives another: it is read by where it is. That is so in
        // anything the bundle brought in, a schema resource that came
        // whole too: where a part is in the bundle is what types it
        // there, and in the documents a reference may have come first.
        if (
          !hoists &&
          undefined !== kid &&
          (moved || kid.doc !== home) &&
          'typed' === kid.known &&
          'data' !== d.state &&
          holds({ state: kid.state, v: kid.doc.mv }) !== holds(d)
        ) {
          edges.push({ at: next, loc: kid, never: true })
        }
        // A part that the bundle reads by the description's version, and
        // the documents by another, as something else: a reference in a
        // place that reads none, a schema where an object is, or a part
        // the bundle gives a type where the documents read it as data,
        // or as a member of an object that the object does not have. It
        // resolves to something else in the bundle where it has a member
        // that means more than its value.
        else if (
          !hoists &&
          undefined !== kid &&
          (moved || kid.doc !== home) &&
          across(kid) &&
          'data' !== bd.state &&
          ('typed' === kid.known || 'data' === kid.known || 'typed' === kid.parent?.known) &&
          readingOf(kid.doc.mv, 'typed' === kid.known ? kid.state : 'data', v) !== readingOf(mv, bd.state, v) &&
          matters(v)
        ) {
          edges.push({ at: next, loc: kid, never: true })
        }
        // A reference that the documents read, in a part that the index
        // reads as data by the dialect in force there: a region typed
        // before the region around it had a dialect of its own. The
        // bundle reads data there, and does not follow it.
        if (undefined !== kid && undefined !== kid.site && 'typed' !== kid.known && (moved || kid.doc !== home) && 'data' === bd.state && !all) {
          edges.push({ at: next, loc: kid, never: true })
        }
        // A part of the description's own content that a reference typed,
        // where the bundle reads data: it is read as it was if a
        // reference of that type lands on it in the bundle, which one of
        // a document that is not brought does not.
        if (!moved && undefined !== kid && kid.doc === home && undefined !== kid.region && 'data' === bd.state) {
          edges.push({ at: next, loc: kid })
        }
        // And where the model reads plain JSON, in a schema resource that
        // came whole as in anything else, no reference makes the part
        // what it was.
        if (!moved && undefined !== kid && kid.doc !== home && 'typed' === kid.known && 'data' === bd.state && true === bd.plain) {
          edges.push({ at: next, loc: kid, never: true })
        }
        if (moved && ('data' === bd.state || hoists) && undefined !== kid && 'typed' === kid.known) {
          const holder = holds({ state: kid.state, v: kid.doc.mv })
          if (('map' === holder || 'list' === holder) && true !== bd.plain && !hoists) {
            // A map or a list of things with a type, which has none of its
            // own: no reference gives it one. Each thing in it is a part
            // that a reference may.
            d = { state: kid.state, v: kid.doc.mv, edge: true, b: { state: 'data', v: mv } }
          } else if (all) {
            const land = whole(kid)
            // A reference that names nothing stands where it is: one to
            // it would be left as it is left, with another text. And the
            // part stays where it is if the bundle has no place for it
            // that a reference from here can name: from the description's
            // own space, among the components of its type, and from a
            // schema resource, which a fragment does not leave, among
            // that resource's definitions if it is a schema.
            const stands = undefined !== danglingAt(land)
            if (!stands && !isResource(kid)) {
              const type = typeAt(land)
              let to: Path | undefined
              if (null === space.res) {
                const place = placeOf(type)
                if (null !== place) to = put(land, rootSpace, place.section, place.names, type)
              } else if ('schema' === type) {
                const key = undefined !== space.res.rules && space.res.rules.refAlone ? 'definitions' : '$defs'
                const names = holderOf(space, [key])
                if (null !== names) to = put(land, space, [key], names, 'schema')
              }
              if (undefined !== to) {
                const ref = Object.create(null)
                define(ref, '$ref', '#' + fragment(to))
                return ref
              }
            }
            // It stays, in a place that reads data. A reference in it is
            // read there as one in data is, which is not always as it
            // was: the members beside it are not read. It is read as it
            // was only if a reference lands on it here, and never where
            // the model names the place as plain JSON.
            if (hoists) edges.push({ at: next, loc: kid, never: true })
            else if (!stands) edges.push(true === d.plain ? { at: next, loc: kid, never: true } : { at: next, loc: kid })
          } else if (true === bd.plain) {
            // The model names the place and reads plain JSON there. No
            // reference that lands on it makes the part what it was.
            edges.push({ at: next, loc: kid, never: true })
          } else {
            // Where a reference in data is not read, the part is read
            // here as it was only if a reference lands on it here, as one
            // did where it was written. It is written as if one will,
            // and looked at again once every reference is written.
            edges.push({ at: next, loc: kid })
            d = { state: kid.state, v: kid.doc.mv, edge: true }
            if (kid.doc.mv !== mv) d.b = inMv(d)
          }
        }
        goKid = kid
        goAt = next
        goDest = d
        return GO
      }
      // A string is what the documents read it as, and where they give
      // it no type, what the bundle will.
      //
      // Where the bundle reads it as another thing than a document of
      // another version did, a mapping value or a URL in one and data in
      // the other, it is written as it was. A value the bundle reads as naming a schema or
      // an operation, which the documents read as data, may name one in
      // the bundle: the part it is in is listed.
      const text = (v: string, k: string | number, space: Space, into: any): string => {
        if (undefined === loc) return v
        const as = undefined !== was ? destFrom(was, [k]) : destOf(k)
        if ((moved || loc.doc !== home) && across(loc)) {
          const now = leafOf(destFrom(bHere ?? ds, [k]))
          const then = leafOf(as)
          if (then !== now) {
            if ('mapping' === now || 'locator:operation' === now) edges.push({ at, loc, never: true })
            // One that only its own version reads as naming a schema or an
            // operation: what it names is brought, its text is written to
            // name that as a URI reference, and no version of the bundle
            // reads it.
            else if (('mapping' === then || 'locator:operation' === then) && undefined !== was && holds(was) === holds(bHere ?? ds)) {
              const here = down(at, k)
              const before = left.length
              let written = v
              if ('locator:operation' === then) later.push({ what: 'operationRef', out: into, key: k, text: v, loc, space, at: here })
              else if ('name' !== index.locateMapping(v, loc.base).via) {
                // No version of the bundle reads it, so it gives what it
                // lands on no type there.
                const from = landings.length
                written = mapped(v, loc, space, here)
                for (let i = from; i < landings.length; i++) landings[i].gives = null
              }
              else if (null !== schemasAt) {
                const named = '#' + fragment([...schemasAt, v])
                written = null === space.res ? named : relativeTo(space.base, home.key + named)
              }
              if (left.length === before) left.push({ at: pointerAt(here), ref: v, why: 'version' })
              return written
            }
            return v
          }
        }
        // A mapping that a reference landed on, written where the bundle
        // reads no mapping: among the schemas, or in data. Its values are
        // read there as data, and are written as they were. In a set of
        // one version that is so unless the map is still the `mapping`
        // member of a `discriminator`, whose values the bundle writes as
        // it did before Decision 37.
        if ((moved || loc.doc !== home) && true !== ds.edge && (across(loc) || !underDiscriminator(at)) && undefined !== was && holds(was) !== holds(ds) && 'mapping' === leafOf(as)) {
          if ('mapping' !== leafOf(destFrom(bHere ?? ds, [k]))) return v
        }
        return leaf(v, loc, k, space, down(at, k), into, as)
      }
      if (Array.isArray(node)) {
        const list: any[] = []
        for (let i = 0; i < node.length; i++) {
          const v = node[i]
          if ('string' === typeof v) {
            list.push(text(v, i, sp, list))
            continue
          }
          const done = below(i, v, sp, dd)
          list.push(GO === done ? copy(v, goKid, sp, goAt, dd, goDest) : done)
        }
        return list
      }
      if (!isMap(node)) return node

      const out: Record<string, any> = Object.create(null)
      let space = sp
      const rules = loc?.rules
      if (starts) {
        space = { res: loc!, node: out, at: stepsOf(at), base: loc!.base, dialect: loc!.dialect, defs: new Map(), values: new Map(), anchors: new Set() }
      }
      // Whether the schema's identifier and anchors are read at all.
      const reads = undefined !== rules && !(rules.refAlone && 'string' === typeof node.$ref)
      // Content that the documents did not read as a schema, where the
      // bundle may: its identifier and its anchors were plain members,
      // and there they would be read, by the dialect in force. That is so
      // in a place where a schema is. It is so for a part that a
      // reference gave another type, written where a reference of the
      // bundle may give it one again: that one may be a schema's. And
      // under `slots: 'all'` it is so in any place that a reference may
      // give a type: a reference in data may be written where it has a
      // type, and what it lands on takes it.
      const live =
        undefined !== loc &&
        undefined === rules &&
        hasIds(mv) &&
        (('data' !== bOf(ds).state && 'schema' === slot(mv, bOf(ds).state).kind) ||
          true === ds.edge ||
          (all && 'data' === ds.state && true !== ds.plain))
          ? dialectOf(dd).dialect
          : undefined
      const schema = reads ? rules : live

      // A schema is read under the dialect it declares, else the one in
      // force where it is. One that was read under another than its new
      // place has in force says so, so that it is read as it was.
      // A schema that is a `$ref` alone reads the same under every
      // dialect, and a `$schema` beside it would be a member beside the
      // reference, which a dialect from 2019-09 applies with it.
      let inside = dd
      if (undefined !== loc && undefined !== rules && '' !== loc.dialect) {
        const lone = 1 === Object.keys(node).length && 'string' === typeof node.$ref
        if (!lone && !own(node, '$schema') && normalizeUri(loc.dialect) !== normalizeUri(dd)) {
          define(out, '$schema', loc.dialect)
          dialects.push({ at: pointerAt(at), dialect: loc.dialect })
        }
        inside = loc.dialect
      }

      // A security requirement names schemes among the description's. A
      // name that is none of them hopes for one.
      const read = undefined !== was ? was : ds
      if ('2.0' !== mv && 'data' !== read.state && 'connection:securityScheme' === slot(read.v, read.state).keys) {
        const has = entryAt(SCHEMES)
        for (const k of Object.keys(node)) if (!isMap(has) || !own(has, k)) wishAt(home, [...SCHEMES, k], 0)
      }

      // A member that is left out takes along what was written for it,
      // and nothing else: a target written in its place has its own.
      // That is the rows at a place in the member, the references and
      // the parts recorded there to be looked at once every target has
      // its place, and a place that a target was given there, which a
      // later reference would name. Only a reference has members left
      // out beside it, so only it keeps the marks. What was written is
      // looked at once for all the members left out, and each look is
      // counted: a pass for each member took the square of them.
      const lists = (): number[] => [left.length, dialects.length, embedded.length, later.length, around.length, edges.length, landings.length, seatings.length]
      const marks = undefined !== loc && undefined !== loc.site ? lists() : undefined
      let ends = marks
      const forget = (keys: string[]): void => {
        if (0 === keys.length || undefined === marks || undefined === ends) return
        const names = new Set(keys)
        const base = pointerAt(at)
        const heads = new Set(keys.map((k) => base + pointer([k])))
        const depth = (null === at ? 0 : at.n) + 1
        // Whether a place is in one of the members: a row's by its text,
        // and a record's by the steps it was written with.
        const row = (r: { at: string }): boolean => {
          const cut = r.at.indexOf('/', base.length + 1)
          return heads.has(-1 === cut ? r.at : r.at.slice(0, cut))
        }
        const rec = (r: { at: At }): boolean => {
          let p = r.at
          while (null !== p && depth < p.n) p = p.up
          return null !== p && depth === p.n && p.up === at && names.has(String(p.seg))
        }
        const drop = <T>(list: T[], i: number, gone: (item: T) => boolean): void => {
          const from = marks[i]
          const to = ends![i]
          let w = from
          for (let r = from; r < to; r++) {
            spend()
            if (!gone(list[r])) list[w++] = list[r]
          }
          if (w < to) list.splice(w, to - w)
          ends![i] = w
        }
        // A place is taken back only while it is the one the target has:
        // the last given is the first taken back.
        const unseat = (e: (typeof seatings)[number]): void => {
          if (e.space.defs.get(e.loc) !== e.set) return
          if (undefined === e.had) e.space.defs.delete(e.loc)
          else e.space.defs.set(e.loc, e.had)
          if (e.space !== rootSpace) return
          if (undefined === e.hadSeat) seats.delete(e.loc)
          else seats.set(e.loc, e.hadSeat)
        }
        for (let r = ends[7] - 1; r >= marks[7]; r--) {
          spend()
          if (rec(seatings[r])) unseat(seatings[r])
        }
        drop(left, 0, row)
        drop(dialects, 1, row)
        drop(embedded, 2, row)
        drop(later, 3, rec)
        drop(around, 4, rec)
        drop(edges, 5, rec)
        drop(landings, 6, rec)
        drop(seatings, 7, rec)
      }
      for (const k of Object.keys(node)) {
        const v = node[k]
        // A member that a reference's own is laid over is not written.
        // It keeps its place among the others.
        if (undefined !== skip && skip.has(k)) {
          define(out, k, undefined)
          continue
        }
        if ('string' !== typeof v) {
          const done = below(k, v, space, inside)
          define(out, k, GO === done ? copy(v, goKid, space, goAt, inside, goDest) : done)
          continue
        }
        if (moved && undefined !== schema && !(schema.refAlone && 'string' === typeof node.$ref)) {
          const name = schema.anchors.includes(k) ? v : schema.idAnchor && k === schema.id && v.startsWith('#') ? v.slice(1) : undefined
          if (undefined !== name && PLAIN_NAME.test(name)) {
            // An anchor of content that moved becomes one of the space
            // it is in. One that the space has already would take that
            // one's place, so it is left out.
            const key = space.base + '#' + name
            if (space.anchors.has(name) || hopedAnchor(key) || undefined !== index.locate('#' + name, space.base).target) {
              left.push({ at: pointerAt(down(at, k)), ref: v, why: 'anchor' })
              continue
            }
            space.anchors.add(name)
            anchored.add(key)
          } else if (k === schema.id && withoutFragment(normalizeUri(resolveUri(space.base, v))) !== space.base) {
            // An identifier that named the resource it was in, or that
            // was not read. Where it is now it would start a resource,
            // and what is below it would be read against that.
            left.push({ at: pointerAt(down(at, k)), ref: v, why: 'id' })
            continue
          }
        }
        if (k === foreignId && withoutFragment(normalizeUri(resolveUri(space.base, v))) !== space.base) {
          left.push({ at: pointerAt(down(at, k)), ref: v, why: 'id' })
          continue
        }
        define(out, k, text(v, k, space, out))
      }
      if (undefined !== marks) ends = lists()

      // A resource's identifier is read against the base URI above it.
      // Where that is another than it was, a relative one is written to
      // name the same resource from there.
      if (starts && undefined !== rules && 'string' === typeof node[rules.id]) {
        define(out, rules.id, rebase(node[rules.id], aboveOf(loc!), sp.base))
      }

      // A reference that is left to evaluation. What it names and does
      // not find, it hopes for. In content that moved it is looked at
      // once every target has its place.
      if (undefined !== loc && loc.dynamic && undefined !== rules && null !== rules.dynamic) {
        const text = node[rules.dynamic]
        if ('string' === typeof text) {
          wishOf(text, loc.base)
          if (moved) later.push({ what: 'dynamic', out, key: rules.dynamic, text, loc, space, at })
        }
      }

      const site = loc?.site
      if (undefined === site) return out
      visited.add(loc!)
      // A reference the bundle has as it was written still names what
      // it named, where it is read against another base.
      const stands = (why: string, to?: Landing) => {
        left.push({ at: pointerAt(at), ref: site.ref, why })
        if ('string' !== typeof site.ref) return
        const text = ('outside' === why && undefined !== to ? outsideAs(site.ref, site.base, to, space) : undefined) ?? byPlace(site.ref, site.base, space) ?? leftAs(site.ref, site.base, space)
        if (text !== site.ref) define(out, '$ref', text)
      }
      // Leave out the members beside a reference that the description's
      // rule reads and the document's did not.
      const unread = (beside: string[], then: Beside, now: Beside): void => {
        const gone = beside.filter((k) => own(out, k) && isRead(now, k) && !isRead(then, k))
        forget(gone)
        for (const k of gone) {
          left.push({ at: pointerAt(down(at, k)), ref: out[k], why: 'sibling' })
          delete out[k]
          dropOut(loc!, k)
        }
      }
      const land = index.landing(site)
      if (!land.found) {
        // What it names and does not find, it hopes for.
        if ('no-anchor' === site.why && 'string' === typeof site.ref) wishOf(site.ref, site.base)
        else wish(land)
        stands(true === land.loop ? 'loop' : (site.why ?? 'not-found'))
        return out
      }
      const beside = Object.keys(node).filter((k) => '$ref' !== k)
      const written = loc!.doc.mv
      const from: From = {
        loc: loc!,
        text: 'string' === typeof site.ref ? site.ref : '',
        base: site.base,
        // Where the documents read it as a reference in data, it expects
        // what the model reads its new place as.
        expect: expectOf(site) ?? expectAt(bOf(ds)),
        placed: null === expectOf(site) && null !== expectAt(bOf(ds)),
        // A target can be written in the place of a reference where the
        // members beside the reference are not read: beside one in data,
        // one of 2.0 or 3.0, or a schema's of a dialect whose `$ref`
        // stands alone, as resolving reads none there. A Path Item's own
        // fields beside its `$ref` are laid over the fields of the one
        // it names, as resolving lays them. Any other reference has to
        // be alone.
        // Nor where a pointer reads a member beside it that would not be
        // written.
        inline:
          0 === beside.length ||
          'pathItem' === site.kind ||
          (('data' === site.kind || '2.0' === written || '3.0' === written || ('schema' === site.kind && site.alone)) &&
            !beside.some((k) => isPointedAt(loc!, k))),
        lays: 'pathItem' === site.kind && 0 < beside.length ? beside : null,
        mapping: false,
      }
      const to = refer(from, land, space, at, dd, ds)
      // Whether the description's rule for what is beside a reference
      // is another than the rule of the document it was written in, where
      // the bundle reads it as a reference that comes to a map.
      const ruled = written !== mv && 0 < beside.length && ('data' !== bOf(ds).state || true === ds.edge) && isMap(endOf(land))
      // A reference in data, from a document of another version, with
      // members beside it, in a place the bundle reads as data that no
      // model names: the first reference to land on it in the bundle
      // may give it a type that its own version had no state for, and a
      // description of 3.1 or later reads members beside some of those.
      // The part is listed.
      const pointedBeside = beside.some((k) => isPointedAt(loc!, k))
      const besideKept = !('ref' in to) || !isMap(endOf(land)) || pointedBeside
      if (written !== mv && 0 < beside.length && 'data' === site.kind && hasIds(mv) && 'data' === bOf(ds).state && true !== bOf(ds).plain && true !== ds.edge && besideKept) {
        edges.push({ at, loc: loc!, never: true })
      }
      if ('ref' in to) {
        define(out, '$ref', to.ref)
        // A reference in data has nothing beside it that is read. Where
        // it is written in a place that has a type, what is beside it
        // would be: it is written alone. Where it comes to no map in the
        // end, no place reads what is beside it, and it stays.
        // Nor where a reference of the bundle's may give the place a type
        // that reads them, which a document of another version had no
        // state for, unless a pointer reads one of them.
        if (
          'data' === site.kind &&
          isMap(endOf(land)) &&
          (null !== expectAt(bOf(ds)) || (written !== mv && !pointedBeside))
        ) {
          forget(beside)
          for (const k of beside) {
            if (own(out, k)) left.push({ at: pointerAt(down(at, k)), ref: out[k], why: 'sibling' })
            delete out[k]
            dropOut(loc!, k)
          }
        }
        // And a reference of a document of another version than the
        // description's is read in the bundle by the description's rule
        // for what is beside it. Where it comes to no map in the end, a
        // schema that is `false` say, or to nothing, no version reads
        // what is beside it, and it stands as it was written.
        else if (ruled) {
          const then = readBeside(written, site, site.alone)
          const now = readBeside(mv, site, hasIds(mv) ? dialectOf(inside).dialect.refAlone : true)
          // What that rule reads, and the document's own did not, is
          // left out, and said: a member beside a schema's `$ref` in
          // 3.0, which 3.1 would apply, and a `summary` beside a
          // response's reference in 3.1, which 3.2 would put in the
          // place of the response's own.
          unread(beside, then, now)
          // What the document's rule read, and the description's does
          // not. Beside a schema's `$ref` it is what applies with the
          // reference, which every version can say: the reference is
          // written as the first of an `allOf`, as resolving reads it.
          // Beside any other reference it is a field that stands in the
          // place of the target's own. No older version has a way to
          // say that, so the field stands where it is, unread, and is
          // said.
          const lost = beside.filter((k) => own(out, k) && isRead(then, k) && !isRead(now, k))
          if (0 < lost.length && 'schema' === site.kind) {
            const rest: [string, any][] = Object.keys(out).filter((k) => '$ref' !== k && 'allOf' !== k).map((k) => [k, out[k]])
            const first = Object.create(null)
            define(first, '$ref', out.$ref)
            // An `allOf` there that is no list is nothing that resolving
            // reads beside a `$ref`, and the list has no place for it:
            // it is left out, and said.
            if (own(out, 'allOf') && !Array.isArray(out.allOf)) {
              left.push({ at: pointerAt(down(at, 'allOf')), ref: out.allOf, why: 'sibling' })
            }
            const all = [first, ...(Array.isArray(out.allOf) ? out.allOf : [])]
            for (const k of Object.keys(out)) delete out[k]
            define(out, 'allOf', all)
            for (const [k, v] of rest) define(out, k, v)
          } else {
            for (const k of lost) left.push({ at: pointerAt(down(at, k)), ref: out[k], why: 'version' })
          }
        }
      } else if ('left' in to) {
        stands(to.left, land)
        const row = left[left.length - 1]
        // A reference that is left may still name what it named, by a
        // URI the bundle has: what is beside it is read by the rule of
        // the description there too.
        const then = readBeside(written, site, site.alone)
        const now = readBeside(mv, site, hasIds(mv) ? dialectOf(inside).dialect.refAlone : true)
        if (ruled) unread(beside, then, now)
        // Named later, it is read by the description's rule too: a field
        // that only its own version read stands unread, and is said. A
        // schema's would have to be written as an `allOf`, which a
        // reference named later is not: it stays as it is.
        const lost = ruled ? beside.filter((k) => own(out, k) && isRead(then, k) && !isRead(now, k)) : []
        if (('cycle' === to.left || 'outside' === to.left) && null === space.res && undefined !== land.loc && (0 === lost.length || 'schema' !== site.kind)) {
          around.push({ out, at, loc: land.loc, row, gives: expectAt(ds), lost })
        }
      } else {
        // The target takes the reference's place, and what was beside
        // the reference is gone, but for the fields it lays over the
        // target.
        const laid = new Set(from.lays ?? [])
        const gone = beside.filter((k) => !laid.has(k))
        forget(gone)
        for (const k of gone) dropOut(loc!, k)
        if (null === from.lays || !isMap(to.inline)) return to.inline
        for (const k of from.lays) define(to.inline, k, out[k])
        return to.inline
      }
      return out
    }

    const tree = copy(raw, index.root, rootSpace, null, home.rootDialect, rootDest)
    rootSpace.node = tree

    // The targets, each copied where it was put. A target may name more.
    for (let i = 0; i < queue.length; i++) {
      const unit = queue[i]
      const value = copy(unit.node, unit.loc, unit.space, atOf(unit.at), unit.dd, unit.ds)
      // The map it was given a name in is there, or is made now. A name
      // was given only where the bundle has such a map, or nothing.
      let holder = unit.space.node
      const name = String(unit.rel[unit.rel.length - 1])
      for (const seg of unit.rel.slice(0, -1)) {
        if (isMap(holder) && !own(holder, String(seg))) define(holder, String(seg), Object.create(null))
        holder = isMap(holder) ? holder[seg] : undefined
      }
      if (!isMap(holder) || own(holder, name)) throw new Error('bundle: no place for a target at ' + pointer(unit.at))
      define(holder, name, value)
    }

    // A target that could not be written inside itself has a place by
    // now where another reference holds it alone: it is named there.
    const placed = new Set<Left>()
    for (const c of around) {
      const got = within(rootSpace, c.loc)
      if (undefined === got || !fitsWithin(whole(c.loc), c.loc, c.gives)) continue
      define(c.out, '$ref', '#' + fragment(got))
      landings.push({ at: c.at, to: pointer(got), gives: c.gives, loc: c.loc })
      for (const k of c.lost) left.push({ at: pointerAt(down(c.at, k)), ref: c.out[k], why: 'version' })
      placed.add(c.row)
    }
    if (0 < placed.size) left.splice(0, left.length, ...left.filter((row) => !placed.has(row)))

    // What could not be read until every target had its place.
    const leftAt = new Set(left.map((row) => row.at))
    for (const d of later) {
      const settled = settledAt(d.loc, d.space)
      const where = index.locate(d.text, d.loc.base)
      const land = undefined === where.target ? undefined : index.landingAt(where.target, where.doc)
      const path = undefined !== land && land.found ? land.path! : undefined
      // The location it names, or the container of the value it names.
      const hl =
        undefined === path ? undefined : (land!.loc ?? (0 === path.length ? undefined : index.landingAt(path.slice(0, -1), land!.doc).loc))
      const rest: Path = undefined !== path && undefined === land!.loc && 0 < path.length ? [path[path.length - 1]] : []
      let text = d.text
      if ('operationRef' === d.what) {
        // An operation has no place of its own among the components: it
        // is named where the bundle has it, in the description or in a
        // Path Item that was brought in.
        // What a writing left out of a target is not there to be named.
        const gone =
          undefined !== hl &&
          ((1 === rest.length && droppedLeaves.get(hl)?.has(String(rest[0])) === true) ||
            ((): boolean => {
              for (let p: Loc | undefined = hl; undefined !== p; p = p.parent) if (dropped.has(p)) return true
              return false
            })())
        const there = undefined === hl || gone ? undefined : hl.doc === home ? pathOf(hl) : within(rootSpace, hl)
        // A fragment alone that is read on through a reference the
        // bundle left as written names nothing there.
        const past = undefined !== land && undefined !== land.through && land.through.some((a) => leftAt.has(a))
        if (settled && d.text.startsWith('#') && !past && (undefined === land || !crosses(land, d.loc.doc))) continue
        if (null === d.space.res && undefined !== there) text = '#' + fragment([...there, ...rest])
        else {
          if (undefined === path) {
            if ('no-anchor' === where.why) wishOf(d.text, d.loc.base)
            else wish(land)
          }
          left.push({ at: pointerAt(d.at), ref: d.text, why: undefined === path ? (where.why ?? 'not-found') : 'outside' })
          text = leftAs(d.text, d.loc.base, d.space)
        }
      } else {
        // A fragment alone is read in the space it is in now, so what it
        // names first has to be plain content of that space. Any other
        // text names a schema resource by its identifier, which the
        // bundle has to have.
        const res = undefined === hl ? null : resourceOf(hl)
        let fine = false
        if (undefined !== hl && d.text.startsWith('#')) {
          fine =
            null === d.space.res
              ? null === res && (hl.doc === home || undefined !== within(rootSpace, hl))
              : res === d.space.res || undefined !== within(d.space, hl)
        } else if (null !== res) {
          fine = res.doc === home || undefined !== within(rootSpace, res)
        }
        if (!fine) left.push({ at: pointerAt(d.at), ref: d.text, why: 'dynamic' })
        if (!settled && !d.text.startsWith('#')) text = rebase(d.text, d.loc.base, d.space.base)
      }
      if (text === d.text) continue
      if (Array.isArray(d.out)) d.out[d.key as number] = text
      else define(d.out, String(d.key), text)
    }

    // A part that a reference gave a type is read as it was where a
    // reference of that type lands on it in the bundle, and that
    // reference is itself read: it is not inside a part that is read as
    // data. So the parts that are read are found from the outside in,
    // and the others are listed. A part that a reference of another type
    // lands on too is listed with them: which of the two types it is
    // read as follows the order they are read in, which is not the order
    // the documents had them in.
    if (0 < edges.length) {
      type Edge = (typeof edges)[number]
      const byPlace = new Map<string, Edge>()
      const byAt = new Map<At, Edge>()
      for (const e of edges) {
        byPlace.set(pointerAt(e.at), e)
        byAt.set(e.at, e)
      }
      // The innermost such part that a place is in, and the parts that
      // the references in each land on. Null is the rest of the bundle.
      const lands = new Map<Edge | null, Edge[]>()
      const mixed = new Set<Edge>(edges.filter((e) => true === e.never))
      const places = [...byPlace.keys()]
      for (const l of landings) {
        if (null === l.gives) continue
        // A reference of another type than what it lands on has. Where
        // that is in such a part, or is one, it may be the first to
        // land there, and then the part is read as that type.
        if (l.gives !== typeAt(whole(l.loc))) {
          for (const place of places) if (l.to === place || l.to.startsWith(place + '/')) mixed.add(byPlace.get(place)!)
          continue
        }
        const to = byPlace.get(l.to)
        if (undefined === to) continue
        let within: Edge | null = null
        for (let p = l.at; null !== p && null === within; p = p.up) within = byAt.get(p) ?? null
        const list = lands.get(within)
        if (undefined === list) lands.set(within, [to])
        else list.push(to)
      }
      const read = new Set<Edge>()
      const todo: (Edge | null)[] = [null]
      while (0 < todo.length) {
        for (const to of lands.get(todo.pop()!) ?? []) {
          if (read.has(to) || mixed.has(to)) continue
          read.add(to)
          todo.push(to)
        }
      }
      // A part that is listed says what is in it too.
      const inside = (e: Edge): boolean => {
        for (let p = null === e.at ? null : e.at.up; null !== p; p = p.up) {
          const outer = byAt.get(p)
          if (undefined !== outer && !read.has(outer)) return true
        }
        return false
      }
      for (const e of edges) {
        if (read.has(e) || inside(e)) continue
        const path = pathOf(e.loc)
        left.push({ at: pointerAt(e.at), ref: e.loc.doc.key + (0 === path.length ? '' : '#' + fragment(path)), why: 'type' })
      }
    }

    // Whether a reference hopes for something this writing made.
    const meets = (keys: Set<string>, hopes: Set<string>): boolean => {
      for (const key of keys) if (hopes.has(key)) return true
      return false
    }
    const clash = meets(given, wished.under) || meets(made, wished.exact) || meets(anchored, wished.anchors)
    // The maps refused for a reference that this writing did not bring,
    // and whether one it was spared is landed on all the same.
    const unbrought = (loc: Loc): boolean => !(landedBy.get(loc) ?? []).some((s) => visited.has(s))
    const spare = new Set([...refused].filter(unbrought))
    const sound = [...spared].every(unbrought)
    // The members left out that a location found by where its target
    // is was in: the next writing finds those elsewhere.
    const lost: Cut = { locs: new Set(), leaves: new Map() }
    for (const loc of through) for (let p: Loc | undefined = loc; undefined !== p; p = p.parent) if (dropped.has(p) && !cut.locs.has(p)) lost.locs.add(p)
    for (const [loc, keys] of throughLeaves) {
      for (const k of keys) {
        if (droppedLeaves.get(loc)?.has(k) === true && cut.leaves.get(loc)?.has(k) !== true) addLeaf(lost.leaves, loc, k)
        const kid = index.child(loc, k)
        if (undefined !== kid && dropped.has(kid) && !cut.locs.has(kid)) lost.locs.add(kid)
      }
      for (let p: Loc | undefined = loc; undefined !== p; p = p.parent) if (dropped.has(p) && !cut.locs.has(p)) lost.locs.add(p)
    }
    return { tree, embedded, left, dialects, units, targets: rootSpace.defs, inlined, wished, clash, spare, sound, lost }
  }

  // The copying follows the nesting of what it copies. A depth that the
  // stack cannot hold is refused as the index refuses one.
  const writing = (tops: Map<Loc, string | null> | undefined, hoped: Hoped, spared: Set<Loc>, cut: Cut) => {
    try {
      return write(tops, hoped, spared, cut)
    } catch (err: any) {
      if (ranOut(err)) {
        refuse('openapi_depth', 'the stack ran out before maxDepth (' + limit + ') was reached; lower maxDepth', '')
      }
      throw err
    }
  }

  // A target that is inside another target would be in the bundle
  // twice, and which of the two a reference names would follow the
  // order the references are met in. Where that is so the bundle is
  // written again, bringing in the outermost of them only, and what is
  // in it is named there. It is written again too where a name it gave,
  // a map it made or an anchor it took in is one that a reference hopes
  // for, which a writing may find only after it gave the name. The next
  // writing starts with every hope of this one.
  const settle = (spared: Set<Loc>) => {
    let tops: Map<Loc, string | null> | undefined
    let hoped = noHopes()
    let cut: Cut = { locs: new Set(), leaves: new Map() }
    let done = writing(tops, hoped, spared, cut)
    for (let round = 1; ; round++) {
      let again = false
      const units = done.units
      const inside = (loc: Loc): boolean => {
        for (let p = loc.parent; undefined !== p; p = p.parent) if (units.has(p)) return true
        return false
      }
      let nested = false
      for (const loc of done.targets.keys()) if ((nested = inside(loc))) break
      if (!nested) for (const loc of done.inlined) if ((nested = inside(loc))) break
      if (nested) {
        const next = new Map(tops ?? [])
        for (const [loc, type] of units) if (!inside(loc)) next.set(loc, type)
        if (next.size !== (tops?.size ?? 0)) {
          tops = next
          again = true
        }
      }
      if (done.clash) {
        const w = done.wished
        hoped = {
          exact: new Set([...hoped.exact, ...w.exact]),
          under: new Set([...hoped.under, ...w.under]),
          anchors: new Set([...hoped.anchors, ...w.anchors]),
        }
        again = true
      }
      // A member left out of a target that a location was found in by
      // where the target is: that location has no place there.
      if (0 < done.lost.locs.size || 0 < done.lost.leaves.size) {
        const leaves = new Map([...cut.leaves].map(([loc, keys]) => [loc, new Set(keys)]))
        for (const [loc, keys] of done.lost.leaves) for (const k of keys) addLeaf(leaves, loc, k)
        cut = { locs: new Set([...cut.locs, ...done.lost.locs]), leaves }
        again = true
      }
      if (!again) break
      if (WRITES <= round) throw new Error('bundle: the writing does not settle')
      done = writing(tops, hoped, spared, cut)
    }
    return done
  }

  // A map that a reference lands on takes no targets, and the first
  // writing counts every reference of the documents it may bring. Where
  // it refused a map for references it did not bring, which its own
  // bundle would not have, it is written again with that map spared,
  // and kept if what it then brings lands on none of the maps spared.
  let done = settle(new Set())
  if (0 < done.spare.size) {
    const next = settle(done.spare)
    if (next.sound) done = next
  }

  const result: BundleResult = {
    tree: done.tree,
    version: detected,
    documents: others.map((doc) => doc.key),
    embedded: done.embedded,
    left: done.left,
    dialects: done.dialects,
  }
  return result
}

// Find and load the documents a description names, as `resolveAll`
// does, and write them as one.
async function bundleAll(raw: any, options: BundleAllOptions): Promise<BundleResult> {
  const { load, maxDocuments, maxRounds, ...mine } = options ?? ({} as BundleAllOptions)
  const checked = only(mine as Record<string, unknown>, 'bundleAll')
  const loading: Record<string, unknown> = { load }
  if (undefined !== maxDocuments) loading.maxDocuments = maxDocuments
  if (undefined !== maxRounds) loading.maxRounds = maxRounds
  const { rest, documents } = await gather(raw, { ...checked, ...loading } as any, 'bundleAll')
  return bundle(raw, { ...(rest as BundleOptions), documents })
}

export { bundle, bundleAll }

export type { BundleAllOptions, BundleOptions, BundleResult, Declared, Embedded, Left }
