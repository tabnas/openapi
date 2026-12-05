/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */
'use strict'

// tools/corpus/bundle-agree.cjs: whether a bundle resolves to what its
// documents resolve to.
//
// `bundle` writes a description in several documents as one. What that
// has to keep is what the description means, and the check of it is
// here: resolve the documents, bundle them and resolve the bundle, then
// compare the two resolved trees, value by value, from the root.
//
// They are equal but for what a bundle is allowed to differ in, and each
// allowance is read off the bundle's own reports, so that a difference
// the bundle does not account for fails:
//
//   - The maps that targets are put in have more members: the root,
//     `components` and its sections, and in 2.0 `definitions`,
//     `parameters` and `responses`, each under a name on the way to
//     the place of an `embedded` row.
//   - A schema resource has the `$defs` members its `embedded` rows name,
//     where its `$defs` or `definitions` map is come to as that member.
//     A reference that names the map itself resolves to it at another
//     path, where nothing more is allowed: an allowance keyed by an
//     object of a resolved tree reaches every place that shares the
//     object, and the bundle's resolved tree shares objects as the
//     documents' does. So the bundle puts nothing in a map that a
//     reference lands on.
//   - A schema has the `$schema` that a `dialects` row gives it.
//   - A member is gone that a `left` row says was left out.
//   - A string names by another text what it named: a relative URI that
//     is read against another base where it is now, or a pointer to the
//     place an `embedded` row gives, or to the place that a pointer
//     which is read on through a reference lands on. Only a string that
//     a bundle writes again may: a reference, an identifier, a mapping
//     value, an `operationRef`, and a member that the `urls` report
//     lists. A mapping value is such a string at every place that reads
//     its map: where the bundle's `connections` report has it, and
//     where a reference whose `provenance` row lands there, through
//     others or with fields laid over it, puts the map. Only those maps
//     of the bundle's tree are allowed it, keyed by member name, so a
//     string elsewhere that has the same text is compared as it is.
//     That is the rule a URL and an identifier have: a text that the
//     bundle writes again is the new text wherever it is read, a place
//     that reads data included, and it still has to name what the old
//     text named. A URL and an identifier are known by the member's
//     name; a mapping value's name is anything, so it is known by its
//     map.
//     A base is the URI of a document, or one that a schema of
//     the documents declares with an identifier: the check reads those
//     off the documents as they are given or loaded, since a part of a
//     schema resource may be brought without the schema that declares
//     the identifier it was read against.
//   - A reference that is one of a loop of references, which resolving
//     cuts and leaves as written, is a reference in both, whatever it
//     is written as.
//   - A reference that a `left` row says would be written inside itself
//     without end (`cycle`), or names what the bundle has no place for
//     (`outside`), is left in the bundle, and named something.
//   - A part that a `left` row says may be read as another type than
//     the documents read it as, or as data (`type`), is not compared.
//   - A field beside a reference that a `left` row says stands unread
//     (`version`) is taken out of the documents, where it was written,
//     and they are resolved again: a document of a later version read
//     it in the place of its target's own, and the bundle resolves to
//     the target's own. The trees are then compared with nothing
//     allowed for it, at the reference or at what it names.
//
// Beside the trees:
//
//   - A reference of the description's own that named nothing still
//     names nothing, and no other of its references does, but for one
//     to a loop of references, which was cut and is now left.
//   - Every reference that names nothing in the bundle is one that the
//     bundle's `left` report lists, or names such a one.
//   - A mapping value or an `operationRef` that was found is found where
//     the bundle has it, and lands on what it landed on, unless `left`
//     says the bundle has no place for what it names. One that was not
//     found is not found.
//
// The suite runs this on every case of test/bundle/ and test/docs/, on
// every set of test/bundle-held/ and on generated sets of documents,
// and tools/corpus/documents.cjs on the corpus's descriptions in
// several documents.
//
// Run as a command, it checks bundles that were written elsewhere: by
// an implementation of this package in another language, which cannot
// be handed to `agree`.
//
//   node tools/corpus/bundle-agree.cjs <file.json>...
//
// Each file is JSON in the form of a file of test/bundle-held/: the
// `retrievalUri` of the entry, and `sets`, each an `entry`, its
// `documents` and its `options` if any. Each set also has `bundle`,
// what was written of it: its `tree`, and its `embedded`, `left` and
// `dialects` rows as `bundle` gives them here. The documents are
// resolved by this checkout's build, and so is each bundle. It ends
// with 0 when every bundle agrees with its documents, with 1 when one
// does not, and with 2 when it could not run.

const isObj = (v) => null != v && 'object' === typeof v
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k)

const SECTIONS = new Set([
  'schemas',
  'responses',
  'parameters',
  'examples',
  'requestBodies',
  'headers',
  'securitySchemes',
  'links',
  'callbacks',
  'pathItems',
  'mediaTypes',
])

// Where the bundle may have more members than the description had.
const loose = (path) =>
  0 === path.length ||
  (1 === path.length && ['components', 'definitions', 'parameters', 'responses'].includes(path[0])) ||
  (2 === path.length && 'components' === path[0] && SECTIONS.has(path[1]))

const DEFS = new Set(['$defs', 'definitions'])

// The steps of a JSON Pointer as a report has it: the text itself, with
// no percent-decoding.
const stepsOf = (at) => ('' === at ? [] : at.slice(1).split('/').map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~')))

// What a tree has at a pointer.
const valueAt = (tree, at) => {
  let node = tree
  for (const seg of stepsOf(at)) {
    if (!isObj(node) || !own(node, seg)) return undefined
    node = node[seg]
  }
  return node
}

// The connections that locate by URI, which a bundle writes again.
const LOCATORS = new Set(['mapping', 'defaultMapping', 'operationRef'])

// The members whose text a bundle may write again, beside the values of
// a `mapping` and the members that hold a URL.
const WRITTEN = new Set(['$ref', '$id', 'id', '$dynamicRef', '$recursiveRef', 'operationRef', 'defaultMapping'])

// A place as one text: its document, and the steps to it.
const spot = (doc, parts) => (0 === parts.length ? doc : doc + '#' + JSON.stringify(parts))

// What a bundle's reports allow of the tree it resolves to. `loose` is
// the references of the bundle's resolved tree that a loop of
// references, a `cycle` row or an `outside` row accounts for, and
// `unread` the parts that a `type` row does: each is the object the
// tree has there, so that it is known by whichever way it is come to.
// `urls` is the names of the members that hold a URL, and `vouched` the
// pairs of texts, each as the one before, a NUL and the one after, that
// a reference or a locator has in the documents and in the bundle where
// it lands on the same thing in both. `sites` is where each reference
// of the documents lands, by its document and place: a pointer that
// passes one is read on in what it names.
function allowances(U, bundle, home, loose, unread, urls, vouched, sites, declared = []) {
  const lastOf = (at) => {
    const parts = stepsOf(at)
    return 0 === parts.length ? '' : parts[parts.length - 1]
  }
  const dialects = new Set(bundle.dialects.map((d) => d.dialect))
  const gone = new Set(bundle.left.filter((l) => 'anchor' === l.why || 'id' === l.why).map((l) => lastOf(l.at) + '\0' + l.ref))
  const rows = bundle.embedded.map((e) => ({ at: stepsOf(e.at), doc: e.doc, from: stepsOf(e.from), as: e.as }))
  // The schema resources that were brought in, each by its identifier:
  // a text may name one so, where the documents had a pointer to it.
  const byId = new Map()
  for (const e of bundle.embedded) {
    const node = valueAt(bundle.tree, e.at)
    const id = isObj(node) && !Array.isArray(node) ? (node.$id ?? node.id) : undefined
    if ('string' !== typeof id) continue
    for (const base of home) byId.set(U.withoutFragment(U.normalizeUri(U.resolveUri(base, id))), stepsOf(e.at))
  }
  // Every base a relative URI may have been written against, or is read
  // against now: the description's, each other document's, each
  // identifier that was left out, which what is below it was read
  // against, and each base that a schema of the documents declares with
  // an identifier. A part of a schema resource may be brought without
  // the schema that declares the identifier it was read against.
  const docs = [...new Set([...home, ...bundle.documents])]
  const ids = bundle.left.filter((l) => 'id' === l.why && 'string' === typeof l.ref).map((l) => l.ref)
  const bases = [
    ...new Set([
      ...docs,
      ...ids.flatMap((id) => docs.map((doc) => U.withoutFragment(U.normalizeUri(U.resolveUri(doc, id))))),
      ...byId.keys(),
      ...declared,
    ]),
  ]
  // What a URI names: its document, and the steps of its pointer where
  // its fragment is one. A fragment that is empty names the document,
  // and a pointer is the same one however it is escaped.
  const split = (uri) => {
    const hash = uri.indexOf('#')
    const doc = hash < 0 ? uri : uri.slice(0, hash)
    const fragment = hash < 0 ? '' : uri.slice(hash + 1)
    if ('' === fragment) return { doc, parts: [] }
    const parts = '/' === fragment[0] || /^%2f/i.test(fragment) ? U.pointerParts(fragment) : null
    return null == parts ? { doc, fragment } : { doc, parts }
  }
  const named = (uri) => {
    const s = split(uri)
    return undefined === s.parts ? s.doc + '#' + s.fragment : spot(s.doc, s.parts)
  }
  // A place of the bundle, as the places it came from.
  const originsOf = (parts) => {
    const out = []
    for (const row of rows) {
      if (row.at.length <= parts.length && row.at.every((seg, i) => seg === parts[i])) {
        out.push(spot(row.doc, [...row.from, ...parts.slice(row.at.length)]))
      }
    }
    return out
  }
  const origins = (uri) => {
    const s = split(uri)
    return undefined === s.parts || !home.includes(s.doc) ? [] : originsOf(s.parts)
  }
  const absolute = (text) => bases.map((base) => U.normalizeUri(U.resolveUri(base, text)))
  // A place as the documents read a pointer to it: on through each
  // reference it passes.
  const through = (doc, parts) => {
    for (let turn = 0; turn < 32; turn++) {
      let moved = false
      for (let n = parts.length - 1; 0 <= n && !moved; n--) {
        const to = sites.get(doc + '\0' + U.pointer(parts.slice(0, n)))
        if (undefined === to) continue
        parts = [...to.parts, ...parts.slice(n)]
        doc = to.doc
        moved = true
      }
      if (!moved) break
    }
    return spot(doc, parts)
  }
  const landed = (uri) => {
    const s = split(uri)
    return undefined === s.parts ? undefined : through(s.doc, s.parts)
  }
  const explained = (a, b) => {
    if (vouched.has(a + '\0' + b)) return true
    const was = new Set(absolute(a).map(named))
    for (const uri of absolute(a)) {
      const to = landed(uri)
      if (undefined !== to) was.add(to)
    }
    for (const now of absolute(b)) {
      if (was.has(named(now))) return true
      for (const o of origins(now)) if (was.has(o)) return true
      // By the identifier of a resource that was brought in.
      const s = split(now)
      const at = byId.get(s.doc)
      if (undefined !== at && undefined !== s.parts) for (const o of originsOf([...at, ...s.parts])) if (was.has(o)) return true
    }
    // In a schema resource a fragment alone names a place of the
    // resource: one of the definitions that the bundle put there.
    const inside = b.startsWith('#') ? U.pointerParts(b.slice(1)) : null
    if (null != inside && 2 <= inside.length && DEFS.has(inside[0])) {
      for (const row of rows) {
        const n = row.at.length
        if ('defs' !== row.as || row.at[n - 2] !== inside[0] || row.at[n - 1] !== inside[1]) continue
        if (was.has(spot(row.doc, [...row.from, ...inside.slice(2)]))) return true
      }
    }
    return false
  }
  // Whether the string at a path is one that a bundle writes again.
  const rewrites = (path) => {
    const k = path[path.length - 1]
    return WRITTEN.has(k) || urls.has(k) || 'mapping' === path[path.length - 2]
  }
  // The members the bundle adds where targets are put: each step of
  // the place of an `embedded` row, and no other name.
  const added = new Set()
  for (const e of bundle.embedded) {
    const parts = stepsOf(e.at)
    for (let i = 1; i <= parts.length; i++) added.add(parts.slice(0, i).join('\0'))
  }
  return { defs: new Map(), dialects, gone, explained, rewrites, originsOf, loose, unread, added, mappings: new Map() }
}

// Two graphs, member by member and in order, each pair of objects once
// for each way of coming to it that allows something of its own. `seen`
// has every pair that was started, with those ways: a graph that comes
// round to itself is done when a pair comes round the same way, and the
// two need not come round at the same place. What is allowed of a pair
// depends on its path: `loose(path)`, a `$defs` or `definitions` member,
// and a value of a `mapping`. So a pair first met where more is allowed
// is not taken as done where less is, whatever order the members have.
// A reference that lands on the root of the description reads the whole
// bundle, whose sections have every component the bundle adds, so the
// path is counted again from there (`from`, where it starts).
function same(a, b, path, allow, seen, why, holder, from = 0) {
  if (isObj(b)) allow.came?.add(b)
  if (a === b) return true
  // A reference the bundle leaves, and says so, may stand where the
  // documents have what it names, a string or a number among them.
  if (isObj(b) && 'string' === typeof b.$ref && allow.loose.has(b)) return true
  // So may a part the bundle says is not read as it was, whatever the
  // documents read there.
  if (isObj(b) && allow.unread.has(b)) return true
  if ('string' === typeof a && 'string' === typeof b) {
    const mapped = allow.mappings.get(holder)?.has(path[path.length - 1]) === true
    if ((allow.rewrites(path) || mapped) && allow.explained(a, b)) return true
    why.push(`${path.join('/')}: ${JSON.stringify(a).slice(0, 80)} / ${JSON.stringify(b).slice(0, 80)}`)
    return false
  }
  if (!isObj(a) || !isObj(b)) {
    why.push(`${path.join('/')}: ${String(JSON.stringify(a)).slice(0, 80)} / ${String(JSON.stringify(b)).slice(0, 80)}`)
    return false
  }
  if (b === allow.root && a === allow.rootWas) from = path.length
  const at = path.slice(from)
  const last = path[path.length - 1]
  const way = at.length <= 2 ? JSON.stringify(at) : DEFS.has(last) ? 'defs' : 'mapping' === last ? 'mapping' : ''
  let met = seen.get(a)
  if (undefined === met) seen.set(a, (met = new Map()))
  let ways = met.get(b)
  if (undefined === ways) met.set(b, (ways = new Set()))
  if (ways.has(way)) return true
  ways.add(way)
  if (Array.isArray(a) !== Array.isArray(b)) {
    why.push(path.join('/') + ': a list / a map')
    return false
  }
  let ka = Object.keys(a)
  let kb = Object.keys(b)
  if (!Array.isArray(a)) {
    const inDefs = 0 < path.length && DEFS.has(path[path.length - 1])
    const more = (k) =>
      (loose(at) && allow.added.has([...at, k].join('\0'))) ||
      (inDefs && allow.defs.get(b)?.has(k) === true) ||
      ('$schema' === k && allow.dialects.has(b[k])) ||
      (DEFS.has(k) && isObj(b[k]) && Object.keys(b[k]).every((name) => allow.defs.get(b[k])?.has(name) === true))
    // A map the bundle adds where targets are put holds only the names
    // the bundle reports there too.
    const fresh = (node, steps) => {
      if (!loose(steps) || !isObj(node) || Array.isArray(node)) return true
      for (const name of Object.keys(node)) {
        if (!allow.added.has([...steps, name].join('\0'))) {
          why.push(`${[...path, ...steps.slice(at.length), name].join('/')}: added, and no embedded row names it`)
          return false
        }
        if (!fresh(node[name], [...steps, name])) return false
      }
      return true
    }
    for (const k of kb) if (!own(a, k) && loose(at) && allow.added.has([...at, k].join('\0')) && !fresh(b[k], [...at, k])) return false
    kb = kb.filter((k) => own(a, k) || !more(k))
    ka = ka.filter((k) => own(b, k) || 'string' !== typeof a[k] || !allow.gone.has(k + '\0' + a[k]))
  }
  // A `$schema` that the bundle gave a schema is its first member, where
  // one laid over it from beside a reference may have been the last.
  const moved = (x, y) =>
    0 < allow.dialects.size && x.length === y.length && x.includes('$schema') && y.includes('$schema') &&
    x.filter((k) => '$schema' !== k).every((k, i, r) => k === y.filter((m) => '$schema' !== m)[i])
  if ((ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) && !moved(ka, kb)) {
    why.push(`${path.join('/')}: members ${ka.join(',').slice(0, 100)} / ${kb.join(',').slice(0, 100)}`)
    return false
  }
  for (const k of ka) {
    // A place a listed part's content is come to: a reference that
    // reads the part there still has its own fields. One the bundle
    // leaves, and says so, stands as any such reference does: the
    // documents may have combined its fields with what it names.
    const fields = isObj(b[k]) && 'string' === typeof b[k].$ref && allow.loose.has(b[k]) ? undefined : allow.unreadLeaves?.get(b)?.get(k)
    if (null === fields) continue
    if (undefined !== fields) {
      for (const [f, alike] of fields) {
        const inA = isObj(a[k]) && own(a[k], f)
        if (inA !== (isObj(b[k]) && own(b[k], f))) {
          if (alike) continue
          // A `$schema` that a `dialects` row gives, as anywhere else.
          if (!inA && '$schema' === f && allow.dialects.has(b[k][f])) continue
          why.push(`${[...path, k].join('/')}: ${f} is ${inA ? 'gone' : 'added'}`)
          return false
        }
        if (inA && !same(a[k][f], b[k][f], [...path, k, f], allow, seen, why, b[k], from)) return false
      }
      continue
    }
    if (!same(a[k], b[k], [...path, k], allow, seen, why, b, from)) return false
  }
  return true
}

// A tree with one member less at a place. The maps and lists on the way
// to it are copied, and nothing else is, so the tree given is not
// changed. A place that is not there takes nothing out.
function without(tree, parts, field) {
  const copied = (node) =>
    Array.isArray(node) ? node.slice() : Object.defineProperties(Object.create(Object.getPrototypeOf(node)), Object.getOwnPropertyDescriptors(node))
  if (!isObj(tree)) return tree
  const root = copied(tree)
  let node = root
  for (const seg of parts) {
    if (!own(node, seg) || !isObj(node[seg])) return tree
    const next = copied(node[seg])
    Object.defineProperty(node, seg, { value: next, enumerable: true, writable: true, configurable: true })
    node = next
  }
  if (Array.isArray(node) || !own(node, field)) return tree
  delete node[field]
  return root
}

// Resolve, bundle, resolve the bundle, and compare. `options` are those
// of `bundle`, or with `load` those of `bundleAll`. `came`, where it is
// given, gets every object of the bundle's resolved tree compared.

// The rules of the dialect a URI names, as the build reads it: a URI
// that only looks like a draft's is read as 2020-12, as the index reads
// it, and so is no URI at all. A pattern of the check's own took
// `https://o.example/draft-04/x` for draft-04 where the index did not.
let dialects
const rulesOf = (uri) => {
  if (undefined === dialects) dialects = require(require('node:path').join(__dirname, '..', '..', 'ts', 'dist', 'dialect.js'))
  if (undefined === uri) return dialects.DIALECTS['2020-12']
  try {
    return dialects.dialectOf(uri).dialect
  } catch {
    return dialects.DIALECTS['2020-12']
  }
}

async function agree(O, U, raw, options, came) {
  const { load, maxDocuments, maxRounds, ...rest } = options
  // The documents, as they are given or loaded: the check reads the
  // identifiers they declare.
  const texts = new Map()
  const loading =
    undefined === load
      ? undefined
      : {
          load: async (uri) => {
            const doc = await load(uri)
            texts.set(uri, doc)
            return doc
          },
          maxDocuments,
          maxRounds,
        }
  const bundle = loading ? await O.bundleAll(raw, { ...rest, ...loading }) : O.bundle(raw, rest)
  const before = loading
    ? await O.resolveAll(raw, { ...rest, ...loading, cycles: 'keep' })
    : O.resolve(raw, { ...rest, cycles: 'keep' })
  const { documents, parse, ...alone } = rest
  const after = O.resolve(bundle.tree, { ...alone, cycles: 'keep' })

  // The URIs the description is known by: the one it was retrieved
  // from, and its `$self` where it has one.
  const retrieved = U.withoutFragment(U.normalizeUri(rest.retrievalUri ?? ''))
  const home = [retrieved]
  if (isObj(raw) && 'string' === typeof raw.$self && '' !== retrieved) {
    home.push(U.withoutFragment(U.normalizeUri(U.resolveUri(retrieved, raw.$self))))
  }
  // A reference to one that is left as written is left as that one is.
  // So what is said of a place is said of each reference that leads to
  // it: that the bundle lists it, and why.
  // A place may be listed for more reasons than one.
  const landings = new Map(after.provenance.map((p) => [p.at, p.landing]))
  const listed = new Map()
  for (const l of bundle.left) listed.set(l.at, (listed.get(l.at) ?? new Set()).add(l.why))
  // A part that the bundle says may not be read as it was. What is in
  // it is said with it.
  const unread = bundle.left.filter((l) => 'type' === l.why).map((l) => l.at)
  const DATA = new Set(['type'])
  const saidOf = (at) => {
    const seen = new Set()
    let said
    for (let cur = at; null != cur && !seen.has(cur); cur = landings.get(cur)) {
      const here = listed.get(cur) ?? (unread.some((part) => cur.startsWith(part + '/')) ? DATA : undefined)
      if (undefined !== here) said = new Set([...(said ?? []), ...here])
      seen.add(cur)
    }
    return said
  }
  // What the bundle leaves as a reference, and says so: one it would
  // write inside itself without end, and one it has no place for.
  const leaves = (said) => undefined !== said && (said.has('cycle') || said.has('outside'))
  const loosely = new Set(after.provenance.filter((p) => 'cut' === p.status).map((p) => p.at))
  for (const u of after.unresolved) if (leaves(saidOf(u.at))) loosely.add(u.at)
  const objects = (places) => new Set([...places].map((at) => valueAt(after.tree, at)).filter(isObj))
  const urls = new Set([...before.urls, ...after.urls].map((u) => stepsOf(u.at).pop()))
  const vouched = new Set()
  const passes = new Map()
  for (const p of before.provenance) {
    if (null == p.landing) continue
    const doc = p.doc ?? home[0]
    passes.set(doc + '\0' + p.at, { doc: p.landingDoc ?? p.targetDoc ?? doc, parts: stepsOf(p.landing) })
  }
  // Where a pointer came to, read on through each reference on its way
  // that the documents resolve: the place it reached, with the steps it
  // still had to take.
  const readOn = (doc, parts) => {
    for (let turn = 0; turn < 32; turn++) {
      let moved = false
      for (let n = parts.length - 1; 0 <= n && !moved; n--) {
        const to = passes.get(doc + '\0' + U.pointer(parts.slice(0, n)))
        if (undefined === to) continue
        parts = [...to.parts, ...parts.slice(n)]
        doc = to.doc
        moved = true
      }
      if (!moved) break
    }
    return spot(doc, parts)
  }
  // The base URIs that the schemas of the documents declare with an
  // identifier, each read against the one above it. In a document that
  // is given as text they are looked for in the text, which finds more
  // than there are: a base that nothing was read against explains
  // nothing.
  const declared = new Set()
  const absolute = (base, id) => {
    try {
      return U.withoutFragment(U.normalizeUri(U.resolveUri(base, id)))
    } catch {
      return base
    }
  }
  // Where each identifier is declared, by its document and place.
  const seats = new Map()
  const gather = (node, base, met, doc, path) => {
    if (!isObj(node) || met.has(node) || 4096 <= declared.size) return
    met.add(node)
    let here = base
    if (!Array.isArray(node)) {
      const id = 'string' === typeof node.$id ? node.$id : 'string' === typeof node.id ? node.id : undefined
      if (undefined !== id) {
        declared.add((here = absolute(base, id)))
        if (!seats.has(here)) seats.set(here, [])
        seats.get(here).push([doc, path])
      }
    }
    for (const k of Object.keys(node)) gather(node[k], here, met, doc, [...path, k])
  }
  const ID = /["']?\$id["']?[ \t]*:[ \t]*["']?([^"'\s,}\]]+)/g
  const scan = (text, base) => {
    const found = []
    for (const m of text.matchAll(ID)) if (found.length < 16) found.push(absolute(base, m[1]))
    for (const one of found) declared.add(one)
    for (const m of text.matchAll(ID)) for (const one of found.slice(0, 4)) if (declared.size < 4096) declared.add(absolute(one, m[1]))
  }
  gather(raw, retrieved, new Set(), home[0], [])
  if (undefined === loading) {
    for (const [name, doc] of Object.entries(rest.documents ?? {})) texts.set(absolute(retrieved, name), doc)
  }
  for (const [uri, doc] of texts) {
    if ('string' === typeof doc) scan(doc, uri)
    else gather(doc, uri, new Set(), uri, [])
  }
  // What one `type` row excuses: the part's own content, at its place
  // and wherever a reference that lands on it, or on what holds it,
  // puts that content. Not what a reference in the part names, which is
  // another thing's, and not the fields a reference that lands on it
  // lays over it, which are that reference's own.
  const { originsOf } = allowances(U, bundle, home, new Set(), new Set(), urls, vouched, passes, [...declared])
  // One that names nothing in the bundle is read where its pointer is.
  const pointed = (p) => {
    if (null != p.landing) return p.landing
    if ('string' !== typeof p.ref || !p.ref.startsWith('#/')) return undefined
    try {
      return decodeURIComponent(p.ref.slice(1))
    } catch {
      return undefined
    }
  }
  const givers = after.provenance.filter((p) => undefined !== pointed(p)).map((p) => ({ at: p.at, landing: pointed(p) }))
  // The places the part's content is come to: its own, each reference
  // that lands on it or above it with what is below, and each that lands
  // inside it. Around a loop of references the places are without end,
  // and the places of the resolved tree, each a map and a name, are not.
  const reached = new Set()
  const placeOf = (at) => {
    if ('' === at) return after.tree
    const holder = valueAt(after.tree, at.slice(0, at.lastIndexOf('/')))
    return isObj(holder) ? holder : undefined
  }
  // A place of the tree may be come to by a few ways, each of which a
  // reference may land on: by eight at most.
  const met = new Map()
  const first = (at) => {
    const holder = placeOf(at)
    // A place that the resolved tree does not have holds nothing.
    if (undefined === holder) return false
    const name = '' === at ? '' : stepsOf(at).pop()
    let names = met.get(holder)
    if (undefined === names) met.set(holder, (names = new Map()))
    const ways = names.get(name) ?? 0
    if (8 <= ways) return false
    names.set(name, ways + 1)
    return true
  }
  const parts = unread.filter(first)
  for (const at of parts) reached.add(at)
  for (let i = 0; i < parts.length && parts.length < 10000; i++) {
    const part = parts[i]
    const add = (at) => {
      if (reached.has(at)) return
      reached.add(at)
      if (first(at)) parts.push(at)
    }
    for (const p of givers) {
      if (part === p.landing || part.startsWith(p.landing + '/')) add(p.at + part.slice(p.landing.length))
      else if (p.landing.startsWith(part + '/')) add(p.at)
    }
  }
  // A node of the documents, by its document and steps.
  const docNode = (where) => {
    const hash = where.indexOf('#')
    const doc = hash < 0 ? where : where.slice(0, hash)
    let node = doc === home[0] ? raw : texts.get(doc)
    for (const seg of hash < 0 ? [] : JSON.parse(where.slice(hash + 1))) {
      if (!isObj(node) || !own(node, seg)) return undefined
      node = node[seg]
    }
    return node
  }
  const ownFields = (node) => (isObj(node) && !Array.isArray(node) && 'string' === typeof node.$ref ? Object.keys(node).filter((k) => '$ref' !== k) : [])
  // The objects that are the part's own, and nothing else's: what the
  // resolved tree has where the bundle writes the part's content, down
  // to each reference in it. And by the map that holds it and its name,
  // each place where the content is come to otherwise: through a
  // reference, whose fields of its own are still compared.
  const listedParts = new Set(unread)
  const ownObjects = new Set()
  const byHolder = new Map()
  const excuse = (holder, name, fields) => {
    if (!isObj(holder)) return
    let names = byHolder.get(holder)
    if (undefined === names) byHolder.set(holder, (names = new Map()))
    const had = names.get(name)
    names.set(name, null === fields || null === had ? null : new Set([...(had ?? []), ...fields]))
  }
  const gone = new Set()
  const walk = (doc, tree) => {
    if (!isObj(doc) || !isObj(tree) || gone.has(tree)) return
    gone.add(tree)
    ownObjects.add(tree)
    for (const k of Object.keys(doc)) {
      if (!own(tree, k)) continue
      if (isObj(doc[k]) && !Array.isArray(doc[k]) && 'string' === typeof doc[k].$ref) excuse(tree, k, null)
      else walk(doc[k], tree[k])
    }
  }
  for (const at of parts) {
    const steps = stepsOf(at)
    const holder = 0 === steps.length ? undefined : valueAt(after.tree, at.slice(0, at.lastIndexOf('/')))
    const name = steps[steps.length - 1]
    const node = valueAt(bundle.tree, at)
    if (listedParts.has(at)) {
      if (isObj(node) && !(!Array.isArray(node) && 'string' === typeof node.$ref)) walk(node, valueAt(after.tree, at))
      else excuse(holder, name, null)
      continue
    }
    // A reference that reads the part: its own fields, as the bundle
    // writes them and as the documents did, are its own. One written
    // alike in both is applied as the reading of the part has it, so
    // whether it is applied is the part's.
    const fields = new Map(ownFields(node).map((k) => [k, false]))
    for (const o of [spot(home[0], steps), ...originsOf(steps)]) {
      const dn = docNode(o)
      for (const k of ownFields(dn)) fields.set(k, true === fields.get(k) || (isObj(node) && own(node, k) && JSON.stringify(node[k]) === JSON.stringify(dn[k])))
    }
    excuse(holder, name, 0 === fields.size ? null : fields)
  }
  const allow = allowances(U, bundle, home, objects(loosely), ownObjects, urls, vouched, passes, [...declared])
  allow.came = came
  allow.unreadLeaves = byHolder
  // The mapping maps of the bundle's resolved tree, each the object the
  // tree has there, with the names of its values. A reference may
  // resolve to one, and its values are then come to by another path, as
  // what they are: mapping values. Where the reference has fields of its
  // own that are laid over the map, it resolves to a copy, which has the
  // map's values under the same names.
  const mappingAt = new Map()
  for (const row of after.connections) {
    if ('mapping' !== row.kind) continue
    const at = row.at.slice(0, row.at.lastIndexOf('/'))
    const node = valueAt(after.tree, at)
    if (isObj(node) && !Array.isArray(node)) mappingAt.set(at, new Set(Object.keys(node)))
  }
  for (let grew = true; grew; ) {
    grew = false
    for (const p of after.provenance) {
      if (null == p.landing || mappingAt.has(p.at) || !mappingAt.has(p.landing)) continue
      mappingAt.set(p.at, mappingAt.get(p.landing))
      grew = true
    }
  }
  for (const [at, names] of mappingAt) {
    const node = valueAt(after.tree, at)
    if (isObj(node) && !Array.isArray(node)) allow.mappings.set(node, names)
  }
  // The `$defs` and `definitions` maps of the bundle's resolved tree
  // that the bundle put schemas in, each the object the tree has there,
  // with the names its own `embedded` rows put in it. They are allowed
  // only where the map is come to as that member.
  for (const e of bundle.embedded) {
    if ('defs' !== e.as) continue
    const cut = e.at.lastIndexOf('/')
    const node = valueAt(after.tree, e.at.slice(0, cut))
    if (!isObj(node) || Array.isArray(node)) continue
    const names = allow.defs.get(node) ?? new Set()
    names.add(stepsOf(e.at.slice(cut)).pop())
    allow.defs.set(node, names)
  }
  const why = []

  // A field that the bundle says stands unread beside a reference. The
  // documents read it, in the place of its target's own, and the bundle
  // resolves to the target's own. So the bundle is held to what the
  // documents resolve to without the field: it is taken out where it
  // was written, in a copy of its document, and the documents are
  // resolved again. To allow the field where the bundle's tree has the
  // reference would allow it at the target too, since the tree has the
  // target's own object in both places.
  let expected = before
  // A `version` row at a locator's place says that only the version of
  // its document read it: the bundle writes it, as data, to name what it
  // named. It is held below by its text, not taken out.
  const locatorAts = new Set()
  for (const row of before.connections) {
    if (!LOCATORS.has(row.kind)) continue
    if (undefined === row.doc) locatorAts.add(row.at)
    for (const e of bundle.embedded) {
      if (e.doc === (row.doc ?? home[0]) && (row.at === e.from || row.at.startsWith(e.from + '/'))) locatorAts.add(e.at + row.at.slice(e.from.length))
    }
  }
  const standing = bundle.left.filter((l) => 'version' === l.why && !locatorAts.has(l.at))
  // The fields taken out, each by its document and its place there.
  const removed = []
  if (0 < standing.length) {
    const changed = new Map()
    const treeOf = (uri) => {
      if (changed.has(uri)) return changed.get(uri)
      const doc = texts.get(uri)
      // A document that declares a version is a description, which
      // `parse` reads as `resolve` read it.
      return 'string' === typeof doc || doc instanceof Uint8Array ? O.parse(doc, { ...(rest.parse ?? {}) }) : doc
    }
    for (const l of standing) {
      const parts = stepsOf(l.at)
      const field = parts.pop()
      // Where the reference was written: in what was brought to the
      // place nearest above it. A place further up is another target's,
      // which had a reference where this one was written in.
      const above = bundle.embedded
        .map((e) => ({ e, at: stepsOf(e.at) }))
        .filter(({ at }) => at.length <= parts.length && at.every((seg, i) => seg === parts[i]))
      const nearest = Math.max(...above.map(({ at }) => at.length))
      for (const { e, at } of above) {
        if (at.length !== nearest) continue
        const where = [...stepsOf(e.from), ...parts.slice(at.length)]
        changed.set(e.doc, without(treeOf(e.doc), where, field))
        removed.push({ doc: e.doc, at: '/' + [...where, field].map((s) => String(s).replace(/~/g, '~0').replace(/\//g, '~1')).join('/') })
      }
    }
    const again = { ...rest, cycles: 'keep' }
    if (undefined !== rest.documents) {
      again.documents = {}
      for (const [name, doc] of Object.entries(rest.documents)) again.documents[name] = changed.get(absolute(retrieved, name)) ?? doc
    }
    expected = loading
      ? await O.resolveAll(raw, { ...again, load: async (uri) => changed.get(uri) ?? texts.get(uri), maxDocuments, maxRounds })
      : O.resolve(raw, again)
    // A reference that lands in such a field reads it as it was written,
    // not in the place of the target's own: there the documents are as
    // they were.
    const into = (doc, at) => removed.some((r) => r.doc === doc && (at === r.at || at.startsWith(r.at + '/')))
    // And so does a reference that lands on such a reference, which the
    // chain rule leaves as that one is.
    const siteKey = (doc, at) => (doc ?? home[0]) + '#' + at
    const reading = new Set()
    for (let grew = true; grew; ) {
      grew = false
      for (const p of before.provenance) {
        if (null == p.landing || reading.has(siteKey(p.doc, p.at))) continue
        const doc = p.landingDoc ?? p.targetDoc ?? p.doc ?? home[0]
        if (into(doc, p.landing) || reading.has(siteKey(doc, p.landing))) reading.add(siteKey(p.doc, p.at)), (grew = true)
      }
    }
    // One written in another document is where the documents' tree
    // came to it, which no row names: it is found by walking the two
    // trees together, as the reference left as written, with its text.
    const elsewhere = new Set()
    for (const p of before.provenance) {
      if (null == p.landing || !reading.has(siteKey(p.doc, p.at))) continue
      if (undefined !== p.doc) {
        elsewhere.add(p.ref)
        continue
      }
      const parts = stepsOf(p.at)
      const name = parts.pop()
      const holder = valueAt(expected.tree, 0 === parts.length ? '' : '/' + parts.map((s) => s.replace(/~/g, '~0').replace(/\//g, '~1')).join('/'))
      if (isObj(holder) && undefined !== name) holder[name] = valueAt(before.tree, p.at)
    }
    const walked = new Set()
    const restore = (node, was) => {
      if (!isObj(node) || !isObj(was) || walked.has(node)) return
      walked.add(node)
      for (const k of Object.keys(node)) {
        if (!own(was, k)) continue
        const v = node[k]
        if (isObj(v) && !Array.isArray(v) && 'string' === typeof v.$ref && elsewhere.has(v.$ref) && !(isObj(was[k]) && was[k].$ref === v.$ref)) node[k] = was[k]
        else restore(v, was[k])
      }
    }
    if (0 < elsewhere.size) restore(expected.tree, before.tree)
  }

  // A locator is found where the bundle has it, if it was found, and
  // lands on what it landed on: at its own place in the description,
  // and for one in another document at each place its content was
  // brought to. One that was not found is not found.
  const places = new Map()
  for (const row of after.connections) if (LOCATORS.has(row.kind)) places.set(row.kind + ' ' + row.at, row)
  // What the bundle says it has no place for.
  const outside = new Set(bundle.left.filter((l) => 'outside' === l.why).map((l) => l.at))
  // Where the bundle has what a row of the documents is about: its own
  // place in the description, and each place its content was brought
  // to, which content of the description's own is too where a schema
  // resource has a copy of it.
  const placesOf = (row) => {
    const at = undefined === row.doc ? [row.at] : []
    const doc = row.doc ?? home[0]
    for (const e of bundle.embedded) {
      if (e.doc === doc && (row.at === e.from || row.at.startsWith(e.from + '/'))) at.push(e.at + row.at.slice(e.from.length))
    }
    return at
  }
  // Whether a place of the bundle is what a place of the documents was.
  const sameSpot = (was, here) => spot(home[0], here) === was || allow.originsOf(here).includes(was)

  // A reference that lands on something lands on that in the bundle,
  // whatever its text is now: its pointer may be read on through
  // another reference, which a text does not show.
  const sites = new Map(after.provenance.map((p) => [p.at, p]))
  for (const row of before.provenance) {
    if (null == row.landing || 'string' !== typeof row.ref) continue
    const was = spot(row.landingDoc ?? row.targetDoc ?? row.doc ?? home[0], stepsOf(row.landing))
    for (const place of placesOf(row)) {
      const now = sites.get(place)
      if (undefined === now || null == now.landing || 'string' !== typeof now.ref) continue
      if (sameSpot(was, stepsOf(now.landing))) vouched.add(row.ref + '\0' + now.ref)
    }
  }

  // The base in force at a place of the bundle, and the steps to the
  // schema resource that gives it: the description's, or the identifier
  // of the innermost resource the place is in. An identifier is the
  // member that the dialect in force reads as one: `id` under draft-04
  // and `$id` after, and neither beside a `$ref` that stands alone, as
  // one does before 2019-09. The dialect is the one the root declares,
  // until a `$schema` on the way names another, and a URI names the
  // dialect that the build reads it as (`rulesOf`). A `$id` under
  // draft-04 is a plain member: read as an identifier, it took a
  // fragment in the schema for a place in a resource that the bundle
  // does not have. The walk does not know a schema from plain JSON, so
  // a member of either name in an example is still read as one.
  const resourceAt = (place) => {
    let base = home[0]
    let res = []
    let node = bundle.tree
    const steps = stepsOf(place)
    // A description before 3.1 reads no identifier.
    const ids = /^3\.[12]\./.test(String(bundle.tree?.openapi))
    let dialect = ids && 'string' === typeof bundle.tree.jsonSchemaDialect ? bundle.tree.jsonSchemaDialect : undefined
    for (let i = 0; ids && i < steps.length && isObj(node); i++) {
      if (!Array.isArray(node)) {
        if ('string' === typeof node.$schema) dialect = node.$schema
        const rules = rulesOf(dialect)
        const alone = rules.refAlone && 'string' === typeof node.$ref
        const id = alone ? undefined : node[rules.id]
        if ('string' === typeof id) {
          try {
            // One that names the resource it is in names nothing new.
            const next = U.withoutFragment(U.normalizeUri(U.resolveUri(base, id)))
            if (next !== base) {
              base = next
              res = steps.slice(0, i)
            }
          } catch {}
        }
      }
      node = node[steps[i]]
    }
    return { base, res }
  }
  // What a text names, read as a URI reference against the base in force
  // at a place of the bundle. `was` is returned where the place it names
  // in the bundle is what was named.
  const textNames = (place, text, was) => {
    if ('string' !== typeof text) return undefined
    const { base, res } = resourceAt(place)
    let uri
    try {
      uri = U.normalizeUri(U.resolveUri(base, text))
    } catch {
      return undefined
    }
    const doc = U.withoutFragment(uri)
    const hash = uri.indexOf('#')
    const parts = U.pointerParts(hash < 0 ? '' : uri.slice(hash + 1))
    if (null === parts) return undefined
    if (doc === base && 0 < res.length) return sameSpot(was, [...res, ...parts]) ? was : spot(home[0], [...res, ...parts])
    if (doc === home[0]) return sameSpot(was, parts) ? was : spot(doc, parts)
    for (const [d, path] of seats.get(doc) ?? []) if (spot(d, [...path, ...parts]) === was) return was
    return readOn(doc, parts)
  }
  let located = 0
  for (const row of before.connections) {
    if (!LOCATORS.has(row.kind)) continue
    for (const place of placesOf(row)) {
      const now = places.get(row.kind + ' ' + place)
      if (undefined === now) {
        // One that the bundle reads as data, where a row says that only
        // its own version read it, names what it found by its text, read
        // against the description's URI, whatever form the text has.
        if (!row.found || !bundle.left.some((l) => 'version' === l.why && l.at === place)) continue
        if (unread.some((part) => place === part || place.startsWith(part + '/'))) continue
        const text = valueAt(bundle.tree, place)
        const was = spot((undefined === row.landing ? row.targetDoc : row.landingDoc) ?? home[0], stepsOf(row.landing ?? row.target))
        const named = textNames(place, text, was)
        if (named === was) vouched.add(row.name + '\0' + text)
        else why.push(`${row.kind} ${place}: ${JSON.stringify(text)} names ${named ?? 'nothing'}, where it named ${was}`)
        continue
      }
      located++
      const names = `${JSON.stringify(row.name)} / ${JSON.stringify(now.name)}`
      // One in a part that the bundle says is not read as it was is
      // read as the bundle reads the part.
      if (unread.some((part) => place === part || place.startsWith(part + '/'))) continue
      if (!row.found) {
        if (now.found) why.push(`${row.kind} ${place}: ${names}: was not found, and is found in the bundle`)
        continue
      }
      if (!now.found) {
        if (!outside.has(place)) why.push(`${row.kind} ${place}: ${names}: was found, and is not found in the bundle`)
        continue
      }
      // A row says where a pointer lands where that is not where it is
      // written, with its document where that is not the description.
      const doc = undefined === row.landing ? row.targetDoc : row.landingDoc
      const was = spot(doc ?? home[0], stepsOf(row.landing ?? row.target))
      if (sameSpot(was, stepsOf(now.landing ?? now.target))) vouched.add(row.name + '\0' + now.name)
      else why.push(`${row.kind} ${place}: ${names}: lands on another place in the bundle`)
    }
  }

  // A reference that is left names what it named in its own document:
  // its text, read against the base of the place it is written in, and
  // against the schema resource it is in, names the same document and
  // the same place, whether the bundle has that place or not. A place
  // named through an identifier is named by that identifier too, which
  // is all a bundle that does not hold the resource can keep.
  const namedBy = (row, doc) => {
    const at = null != row.target ? [spot(row.targetDoc ?? doc, stepsOf(row.target))] : []
    if ('string' !== typeof row.uri) return at
    return [...at, ...byUri(row)]
  }
  const byUri = (row) => {
    const uri = U.withoutFragment(U.normalizeUri(row.uri))
    const fragment = row.fragment ?? ''
    if ('' === fragment) return [uri]
    try {
      return ['/' === fragment[0] ? spot(uri, U.pointerParts(fragment)) : uri + '#' + fragment]
    } catch {
      return [uri + '#' + fragment]
    }
  }
  // What a reference named: its target, and where its pointer came to.
  const wasNamed = new Map()
  for (const p of before.provenance) {
    const doc = p.doc ?? home[0]
    const named = namedBy(p, doc)
    if (null != p.landing) named.push(spot(p.landingDoc ?? p.targetDoc ?? doc, stepsOf(p.landing)))
    else if (null != p.target) named.push(readOn(p.targetDoc ?? doc, stepsOf(p.target)))
    wasNamed.set(spot(doc, stepsOf(p.at)), named)
  }
  const nowAt = new Map(after.provenance.map((p) => [p.at, p]))
  // What a row says of a member beside a reference.
  const beside = new Map()
  for (const l of bundle.left) {
    if ('sibling' !== l.why && 'version' !== l.why) continue
    const cut = l.at.lastIndexOf('/')
    const key = l.at.slice(0, cut)
    if (!beside.has(key)) beside.set(key, new Map())
    beside.get(key).set(stepsOf(l.at).pop(), l.why)
  }
  const gaveDialect = new Set(bundle.dialects.map((d) => d.at))
  // A reference that is left has the members beside it that it had where
  // it was written: the same names, and the same value for each that is
  // no map or list. A map or a list is held by its name alone.
  const besideAsWritten = (l) => {
    // A part listed as `type` is not compared.
    if (unread.some((part) => l.at === part || l.at.startsWith(part + '/'))) return undefined
    const node = valueAt(bundle.tree, l.at)
    if (!isObj(node) || Array.isArray(node) || 'string' !== typeof node.$ref) return undefined
    const steps = stepsOf(l.at)
    // Where the bundle wrote the reference alone, naming the reference
    // itself put in a place of its own, the members are there.
    const ways = [[l.at, node]]
    for (let [at, n] = ways[0]; ways.length < 8 && 1 === Object.keys(n).length && n.$ref.startsWith('#/'); ) {
      // A fragment is read in the schema resource the reference is in.
      // Where resolving the bundle read the reference, it says what the
      // text names: `resourceAt` takes any `$id` on the way for a
      // resource's, and one in a schema of draft-04 or in plain JSON is
      // none.
      let to
      const read = nowAt.get(at)
      if (undefined !== read && 'string' === typeof read.target && undefined === read.targetDoc) {
        to = read.target
      } else {
        try {
          to = U.pointer([...resourceAt(at).res, ...U.pointerParts(n.$ref.slice(1))])
        } catch {
          break
        }
      }
      const next = valueAt(bundle.tree, to)
      if (!isObj(next) || Array.isArray(next) || 'string' !== typeof next.$ref || ways.some(([w]) => w === to)) break
      ways.push([to, next])
      ;[at, n] = [to, next]
    }
    let first
    for (const o of [spot(home[0], steps), ...allow.originsOf(steps)]) {
      const dn = docNode(o)
      if (!isObj(dn) || Array.isArray(dn) || 'string' !== typeof dn.$ref) continue
      for (const [at, n] of ways) {
        const problem = differs(n, dn, beside.get(at) ?? new Map(), at)
        if (undefined === problem) return undefined
        first ??= problem
      }
    }
    return first
  }
  const differs = (node, dn, said, at) => {
    for (const k of Object.keys(dn)) {
      if ('$ref' === k || own(node, k) || 'sibling' === said.get(k)) continue
      return `${k} is gone`
    }
    for (const k of Object.keys(node)) {
      if ('$ref' === k) continue
      if (!own(dn, k)) {
        if ('$schema' === k && gaveDialect.has(at)) continue
        return `${k} is added`
      }
      const a = dn[k]
      const b = node[k]
      if (isObj(a) || isObj(b)) {
        if (isObj(a) !== isObj(b) || Array.isArray(a) !== Array.isArray(b)) return `${k} is another kind of value`
        continue
      }
      if (a === b || ('string' === typeof a && 'string' === typeof b && allow.explained(a, b))) continue
      return `${k} is ${JSON.stringify(b).slice(0, 60)}, where it was ${JSON.stringify(a).slice(0, 60)}`
    }
    return undefined
  }
  // So has one that resolving the bundle cuts as a cycle, or leaves with
  // a reference that is left.
  const leftAts = new Set(bundle.left.map((l) => l.at))
  for (const p of after.provenance) {
    if (leftAts.has(p.at)) continue
    if ('cut' !== p.status && !('unresolved' === p.status && leaves(saidOf(p.at)))) continue
    const unlike = besideAsWritten(p)
    if (undefined !== unlike) why.push(`${'cut' === p.status ? 'cut' : 'left with'} ${p.at}: beside the reference, ${unlike}`)
  }
  for (const l of bundle.left) {
    if ('string' !== typeof l.ref || !['outside', 'cycle', 'not-found', 'external', 'loop', 'no-anchor', 'not-a-pointer'].includes(l.why)) continue
    const unlike = besideAsWritten(l)
    if (undefined !== unlike) why.push(`left ${l.at}: beside the reference, ${unlike}`)
    const now = nowAt.get(l.at)
    if (undefined === now) {
      // A row says that a reference is left at its place: the bundle
      // has one there, or a locator, which no reference row reads.
      const there = valueAt(bundle.tree, l.at)
      if ('string' !== typeof there && !(isObj(there) && 'string' === typeof there.$ref)) why.push(`left ${l.at}: the bundle has no reference there`)
      continue
    }
    // In a part listed as `type` the documents read the reference as
    // the part was read, which the bundle does not.
    if (unread.some((part) => l.at === part || l.at.startsWith(part + '/'))) continue
    const origins = [spot(home[0], stepsOf(l.at)), ...allow.originsOf(stepsOf(l.at))]
    const was = origins.flatMap((o) => wasNamed.get(o) ?? [])
    if (0 === was.length) continue
    const named = null != now.target ? [spot(home[0], stepsOf(now.target)), ...allow.originsOf(stepsOf(now.target))] : namedBy(now, home[0])
    if (null == now.target && 'string' === typeof now.uri && (now.fragment ?? '/').startsWith('/')) {
      let parts = []
      try {
        parts = U.pointerParts(now.fragment ?? '')
      } catch {}
      for (const [doc, path] of seats.get(U.withoutFragment(U.normalizeUri(now.uri))) ?? []) named.push(spot(doc, [...path, ...parts]))
    }
    // A text that names what it named is that text written again.
    if (was.some((w) => named.includes(w))) vouched.add(l.ref + '\0' + now.ref)
    else why.push(`left ${l.at}: ${JSON.stringify(now.ref)} names ${named[0] ?? 'nothing'}, where it named ${was[0]}`)
  }

  // A row of `dialects` says that the bundle gave a schema its dialect:
  // the schema has it.
  for (const d of bundle.dialects) {
    const node = valueAt(bundle.tree, d.at)
    if (!isObj(node) || node.$schema !== d.dialect) why.push(`dialects ${d.at}: the bundle has no $schema ${JSON.stringify(d.dialect)} there`)
  }

  allow.root = after.tree
  allow.rootWas = expected.tree
  same(expected.tree, after.tree, [], allow, new Map(), why)

  // The description's own places are where they were. What was brought
  // in is under the place an `embedded` row gives.
  const brought = bundle.embedded.map((e) => e.at)
  const inEntry = (at) => !brought.some((b) => at === b || at.startsWith(b + '/'))
  const was = new Set(before.unresolved.filter((u) => undefined === u.doc).map((u) => u.at))
  const now = new Set(after.unresolved.map((u) => u.at))
  // A reference to a loop of references was cut with it. The loop is a
  // reference left as written in the bundle, and so is one to it.
  const cut = new Set(before.provenance.filter((p) => 'cut' === p.status && undefined === p.doc).map((p) => p.at))
  // A reference that the bundle reads in a part that it says is not
  // read as it was gives what it lands on a type, which the documents
  // may not: a reference in that, or one read on through it, may name
  // nothing or something in the bundle where it did the other in the
  // documents. The trees still have to agree.
  const under = (at, part) => at === part || at.startsWith(part + '/')
  const touched = after.provenance.filter((p) => null != p.landing && unread.some((part) => under(p.at, part))).map((p) => p.landing)
  // A mapping value there gives a type as a reference does. And what was
  // given a type so is read by that type: a reference in it gives a
  // type in turn.
  for (const row of after.connections) {
    if (('mapping' === row.kind || 'defaultMapping' === row.kind) && row.found && unread.some((part) => under(row.at, part))) {
      const to = row.landing ?? row.target
      if ('string' === typeof to) touched.push(to)
    }
  }
  for (let grew = 0 < touched.length; grew && touched.length < 10000; ) {
    grew = false
    for (const p of after.provenance) {
      if (null == p.landing || touched.includes(p.landing) || !touched.some((t) => under(p.at, t))) continue
      touched.push(p.landing)
      grew = true
    }
  }
  // So may one that lands in such a part, where the documents typed
  // what it lands on, or read on through it.
  // A reference to such a reference is read as that one is.
  const afterAt = new Map(after.provenance.map((p) => [p.at, p]))
  const beforeAt = new Map(before.provenance.filter((p) => undefined === p.doc).map((p) => [p.at, p]))
  const byTouched = (at) => {
    const met = new Set()
    for (let cur = at; null != cur && !met.has(cur); ) {
      met.add(cur)
      if (touched.some((t) => under(cur, t))) return true
      const row = afterAt.get(cur) ?? beforeAt.get(cur)
      if (undefined === row) return false
      if ([row.target, ...(row.through ?? [])].some((t) => null != t && [...touched, ...unread].some((u) => under(t, u)))) return true
      cur = row.target
    }
    return false
  }
  // A reference in a part that the bundle says is not read as it was
  // may be no reference in the bundle, and one in a member that
  // resolving the documents leaves out, beside a reference, reads
  // nothing.
  for (const at of was) {
    if (now.has(at) || unread.some((part) => at === part || at.startsWith(part + '/'))) continue
    if (undefined === valueAt(before.tree, at) || byTouched(at)) continue
    why.push(`unresolved: ${at} named nothing, and names something in the bundle`)
  }
  for (const at of now) {
    const said = saidOf(at)
    if (undefined === said) {
      if (!byTouched(at)) why.push(`unresolved: ${at} names nothing in the bundle, and the bundle does not say so`)
    }
    else if (inEntry(at) && !was.has(at) && !leaves(said) && !(said.has('loop') && cut.has(at)) && !byTouched(at) && !unread.some((part) => under(at, part))) {
      why.push(`unresolved: ${at} names nothing in the bundle, and named something`)
    }
  }

  return { ok: 0 === why.length, why, bundle, before, after, located }
}

// Whether each bundle of a file agrees with its documents: the bundle
// is the one the file gives, and not one this package writes.
// `onSet`, when given, is told each set's number as it is done.
async function checkWritten(O, U, held, onSet) {
  const results = []
  for (const [n, set] of held.sets.entries()) {
    const options = { retrievalUri: held.retrievalUri, documents: set.documents, ...(set.options ?? {}) }
    // The documents a bundle was made of, where it does not list them:
    // the ones the set gives, each by its URI in normal form.
    const documents = Object.keys(set.documents ?? {}).map((uri) => U.withoutFragment(U.normalizeUri(U.resolveUri(held.retrievalUri ?? '', uri))))
    const written = { documents, embedded: [], left: [], dialects: [], ...set.bundle }
    let result
    try {
      result = await agree({ ...O, bundle: () => written }, U, O.parse(JSON.stringify(set.entry)), options)
    } catch (e) {
      result = { ok: false, why: ['the check could not be made: ' + String(e && e.message).split('\n')[0]] }
    }
    results.push({ ok: result.ok, why: result.why })
    if (undefined !== onSet) onSet(n + 1, held.sets.length)
  }
  return results
}

module.exports = { agree, same, loose, allowances, checkWritten }

if (require.main === module) {
  const Fs = require('node:fs')
  const Path = require('node:path')
  const files = process.argv.slice(2)
  if (0 === files.length || files.some((f) => f.startsWith('-'))) {
    console.error('usage: node tools/corpus/bundle-agree.cjs <file.json>...')
    process.exit(2)
  }
  const dist = Path.join(__dirname, '..', '..', 'ts', 'dist')
  ;(async () => {
    const O = require(Path.join(dist, 'openapi.js'))
    const U = require(Path.join(dist, 'uri.js'))
    let failed = 0
    for (const file of files) {
      const held = JSON.parse(Fs.readFileSync(file, 'utf8'))
      // A line at least every ten seconds, with how far through the file it is.
      let said = Date.now()
      const results = await checkWritten(O, U, held, (done, of) => {
        if (Date.now() - said < 10000) return
        said = Date.now()
        console.log(`bundle-agree: ${file}: ${done} of ${of} sets (${((100 * done) / of).toFixed(1)}%)`)
      })
      for (const [n, r] of results.entries()) {
        if (r.ok) continue
        failed++
        console.log(`bundle-agree: ${file}, set ${n}: ${r.why.join('; ')}`)
      }
      console.log(`bundle-agree: ${file}: ${results.filter((r) => r.ok).length} of ${results.length} bundles agree with their documents`)
    }
    process.exit(0 === failed ? 0 : 1)
  })().catch((e) => {
    console.error('bundle-agree: ' + String(e && e.message))
    process.exit(2)
  })
}
