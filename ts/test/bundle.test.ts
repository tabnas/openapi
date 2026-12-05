/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */

// `bundle` and `bundleAll`, for what a case of test/bundle/ cannot say:
// the options, the bounds, the loading, and that the bundle agrees with
// its documents on sets of documents that are generated.

import { describe, test } from 'node:test'
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import * as O from '../dist/openapi'
import * as U from '../dist/uri'
import { bundle, bundleAll, parse, ResolveError } from '../dist/openapi'
import { firstSet, reviewSets, widerSets, versionSets, fifthSets } from './bundle-sets'

const ROOT = join(__dirname, '..', '..')
const { agree, checkWritten } = require(join(ROOT, 'tools', 'corpus', 'bundle-agree.cjs'))
const { generate } = require(join(ROOT, 'tools', 'apidef-preset', 'generate.cjs'))

const BASE = 'https://example.com/api/'
const HOME = BASE + 'openapi.json'
const info = { title: 't', version: '1' }
const ok = { 200: { description: 'ok' } }

// A value as JSON has it: a map of a tree has no prototype.
const C = (x: unknown) => JSON.parse(JSON.stringify(x))

const description = (rest: object, version: object = { openapi: '3.1.0' }) => parse(JSON.stringify({ ...version, info, ...rest }))

describe('bundle', () => {
  test('it takes the options that say how the documents are read, and no other', () => {
    const raw = description({ paths: {} })
    const takes = /it takes version, retrievalUri, documents, parse, maxDepth, maxSteps, onCheck, checkEveryN, slots, extensions$/
    for (const name of ['strict', 'sharing', 'cycles', 'siblings', 'targets', 'refs', 'xref', 'compat', 'budget', 'operations', 'load']) {
      assert.throws(
        () => bundle(raw, { [name]: true } as any),
        (e: any) => e instanceof TypeError && e.message.startsWith(`bundle: no option "${name}"; `) && takes.test(e.message),
        name,
      )
    }
    // One that is given as undefined is not given.
    assert.deepEqual(C(bundle(raw, { cycles: undefined } as any).tree), C(raw))
    assert.throws(() => bundle(raw, null as any), /^TypeError: bundle: options must be an object$/)
    assert.throws(() => bundle(raw, 'all' as any), /^TypeError: bundle: options must be an object$/)
    // What is wrong with one says whose it is.
    assert.throws(() => bundle(raw, { maxDepth: 0 }), /^TypeError: bundle: maxDepth must be a whole number above 0, not 0$/)
    assert.throws(() => bundle(raw, { slots: 'some' as any }), /^TypeError: bundle: slots must be one of spec, all, not "some"$/)
    assert.throws(() => bundle(raw, { documents: [] as any }), /^TypeError: bundle: documents must be a map from URI to document$/)
    assert.throws(
      () => bundle(raw, { documents: { 'x.json': {} } }),
      /^TypeError: bundle: documents names "x.json", which is relative, and no retrievalUri says what it is relative to$/,
    )
  })

  test('a description in one document is its own bundle', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const raw = parse(JSON.stringify(generate(seed)))
      const b = bundle(raw, { retrievalUri: HOME })
      assert.equal(JSON.stringify(b.tree), JSON.stringify(raw), 'seed ' + seed)
      assert.deepEqual(b.embedded, [])
      assert.deepEqual(b.dialects, [])
      assert.deepEqual(b.documents, [])
    }
  })

  test('the result says the version, and the documents that were read', () => {
    const raw = description({ paths: {}, components: { schemas: { A: { $ref: 'a.json' } } } })
    const b = bundle(raw, { retrievalUri: HOME, documents: { 'a.json': { type: 'string' }, 'sub/../unused.json': {} } })
    assert.equal(b.version, '3.1')
    assert.deepEqual(b.documents, [BASE + 'a.json', BASE + 'unused.json'])
    assert.deepEqual(Object.keys(b).sort(), ['dialects', 'documents', 'embedded', 'left', 'tree', 'version'])
  })

  test('the bundle shares nothing with what it was made of', () => {
    const raw = description({ paths: {}, components: { schemas: { A: { $ref: 'a.json' }, B: { type: 'object', properties: { p: { enum: [1, 2] } } } } } })
    const documents = { 'a.json': { type: 'object', properties: { q: { enum: ['x'] } } } }
    const before = JSON.stringify([raw, documents])
    const b = bundle(raw, { retrievalUri: HOME, documents })
    assert.notStrictEqual(b.tree, raw)
    assert.notStrictEqual(b.tree.components.schemas.B, raw.components.schemas.B)
    assert.notStrictEqual(b.tree.components.schemas.a, documents['a.json'])
    b.tree.info.title = 'changed'
    b.tree.components.schemas.B.properties.p.enum.push(3)
    b.tree.components.schemas.a.properties.q.enum.push('y')
    assert.equal(JSON.stringify([raw, documents]), before)
  })

  test('a reference that names the description by its URI is written as the pointer alone', () => {
    const raw = description({
      paths: {},
      components: {
        schemas: {
          A: { type: 'string' },
          Rel: { $ref: 'openapi.json#/components/schemas/A' },
          Abs: { $ref: 'https://EXAMPLE.com:443/api/x/../openapi.json#/components/schemas/A' },
          Whole: { $ref: 'openapi.json' },
          Back: { $ref: 'far.json#/there' },
        },
      },
    })
    const b = bundle(raw, { retrievalUri: HOME, documents: { 'far.json': { there: { $ref: 'openapi.json#/components/schemas/A' } } } })
    const s = C(b.tree.components.schemas)
    assert.deepEqual(s.Rel, { $ref: '#/components/schemas/A' })
    assert.deepEqual(s.Abs, { $ref: '#/components/schemas/A' })
    assert.deepEqual(s.Whole, { $ref: '#' })
    assert.deepEqual(s.Back, { $ref: '#/components/schemas/there' })
    assert.deepEqual(s.there, { $ref: '#/components/schemas/A' })
  })

  test('a member named __proto__ is data', () => {
    const raw = parse('{"openapi":"3.1.0","info":{"title":"t","version":"1"},"paths":{},"components":{"schemas":{"A":{"properties":{"__proto__":{"$ref":"a.json"}}}}}}')
    const b = bundle(raw, { retrievalUri: HOME, documents: { 'a.json': JSON.parse('{"properties":{"__proto__":{"type":"string"}}}') } })
    const props = b.tree.components.schemas.A.properties
    assert.deepEqual(Object.keys(props), ['__proto__'])
    assert.deepEqual(C(props.__proto__), { $ref: '#/components/schemas/a' })
    assert.deepEqual(Object.keys(b.tree.components.schemas.a.properties), ['__proto__'])
    assert.equal(Object.getPrototypeOf(b.tree.components.schemas.a), null)
  })

  test('a reference that names nothing stands, with the reason resolve gives', () => {
    const schemas = {
      NotText: { $ref: 5 },
      BadPointer: { $ref: '#/a~2' },
      NoAnchor: { $ref: '#nowhere' },
      NotFound: { $ref: '#/components/schemas/Nope' },
      External: { $ref: 'other.json#/x' },
      Loop: { $ref: '#/components/schemas/Loop/properties/p' },
    }
    const raw = description({ paths: {}, components: { schemas } })
    const b = bundle(raw, { retrievalUri: HOME })
    assert.equal(JSON.stringify(b.tree), JSON.stringify(raw))
    assert.deepEqual(
      b.left.map((l) => [l.at.replace('/components/schemas/', ''), l.ref, l.why]),
      [
        ['NotText', 5, 'not-a-string'],
        ['BadPointer', '#/a~2', 'bad-fragment'],
        ['NoAnchor', '#nowhere', 'no-anchor'],
        ['NotFound', '#/components/schemas/Nope', 'not-found'],
        ['External', 'other.json#/x', 'external'],
        ['Loop', '#/components/schemas/Loop/properties/p', 'loop'],
      ],
    )
  })

  test('a root that is no map has no place for a target', () => {
    for (const raw of ['text', 7, null, true]) assert.deepEqual(bundle(raw).tree, raw)
    const documents = { 'x.json': { a: 1 } }
    // Nothing in a list is a reference, by the object model.
    const asWritten = bundle([{ $ref: 'x.json' }], { retrievalUri: HOME, documents })
    assert.deepEqual(C(asWritten.tree), [{ $ref: 'x.json' }])
    assert.deepEqual(asWritten.embedded, [])
    // Under `slots: 'all'` it is, and its target stands in its place.
    const all = bundle([{ $ref: 'x.json' }, { $ref: 'x.json' }], { retrievalUri: HOME, documents, slots: 'all' })
    assert.deepEqual(C(all.tree), [{ a: 1 }, { $ref: '#/0' }])
    assert.deepEqual(all.embedded, [{ at: '/0', doc: BASE + 'x.json', from: '', as: 'inline' }])
  })

  test('a reference in an extension that the caller names is one', () => {
    const raw = description({ paths: {}, 'x-shared': { first: { $ref: 'data.json#/a' }, second: { $ref: 'data.json#/a' } }, 'x-other': { $ref: 'data.json#/a' } })
    const b = bundle(raw, { retrievalUri: HOME, documents: { 'data.json': { a: { n: 1 } } }, extensions: ['x-shared'] })
    assert.deepEqual(C(b.tree['x-shared']), { first: { n: 1 }, second: { $ref: '#/x-shared/first' } })
    assert.deepEqual(C(b.tree['x-other']), { $ref: 'data.json#/a' })
  })

  test('a name is the last step, or the name of the file, in the characters a component has', () => {
    const names = (uri: string, ref = uri) => {
      const raw = description({ paths: {}, components: { schemas: { A: { $ref: ref } } } })
      const b = bundle(raw, { retrievalUri: HOME, documents: { [uri]: { type: 'string', defs: { 'a b/c~d': { type: 'number' } } } } })
      return b.embedded.map((e) => e.at.replace('/components/schemas/', ''))
    }
    assert.deepEqual(names('pet.json'), ['pet'])
    assert.deepEqual(names('schemas/my%20pet.v2.yaml'), ['my_pet.v2'])
    assert.deepEqual(names('schemas/'), ['schemas'])
    assert.deepEqual(names('schemas/pet?version=2'), ['pet'])
    assert.deepEqual(names('schemas/.json'), ['bundled'])
    // A name the map has is not taken again.
    assert.deepEqual(names('A.json'), ['A_2'])
    assert.deepEqual(names('pet.json', 'pet.json#/defs/a%20b~1c~0d'), ['a_b_c_d'])
  })

  test('the pointer of a reference is written as a fragment that reads back', async () => {
    const raw = description({
      paths: {},
      components: { schemas: { Outer: { $ref: 'lib.json#/defs/Outer' }, Odd: { $ref: 'lib.json#/defs/Outer/properties/a%25b%23c%20d~1e~0f' } } },
    })
    const documents = { 'lib.json': { defs: { Outer: { properties: { 'a%b#c d/e~f': { type: 'string' } } } } } }
    const b = bundle(raw, { retrievalUri: HOME, documents })
    assert.deepEqual(C(b.tree.components.schemas.Odd), { $ref: '#/components/schemas/Outer_2/properties/a%25b%23c d~1e~0f' })
    const held = await agree(O, U, raw, { retrievalUri: HOME, documents })
    assert.ok(held.ok, held.why.join('; '))
    assert.deepEqual(held.after.unresolved, [])
  })

  test('a document given as text is read as resolve reads one', () => {
    const raw = description({ paths: { '/a': { $ref: 'a.yaml' } } })
    const b = bundle(raw, { retrievalUri: HOME, documents: { 'a.yaml': 'get:\n  responses:\n    "200": { description: ok }\n' } })
    assert.deepEqual(C(b.tree.components.pathItems.a), { get: { responses: ok } })
    // An error in a text names the document it is in.
    assert.throws(
      () => bundle(raw, { retrievalUri: HOME, documents: { 'a.yaml': 'get: *nothing\n' } }),
      (e: any) => 'yaml_undefined_alias' === e.code && e.message.includes(BASE + 'a.yaml'),
    )
    // The texts of one description are read against one limit.
    assert.throws(
      () => bundle(raw, { retrievalUri: HOME, parse: { maxBytes: 20 }, documents: { 'a.yaml': 'get: {}\n', 'b.yaml': 'summary: more than the limit has left\n' } }),
      (e: any) => e instanceof ResolveError && 'openapi_size' === e.code && e.message.startsWith('bundle: the documents given as text are more than 20 bytes together'),
    )
  })
})

describe('bundle, its bounds', () => {
  // A Path Item of 3.0 has no component. One that is named with fields
  // of its own beside the reference is written in that place, and is the
  // target's place for nobody else. Two such references in each Path
  // Item double the copies at every level.
  const doubling = (levels: number, branches: number) => {
    const documents: Record<string, unknown> = {}
    for (let i = 0; i < levels; i++) {
      const callbacks: Record<string, unknown> = {}
      if (i + 1 < levels) for (let b = 0; b < branches; b++) callbacks['c' + b] = { '{$url}': { $ref: `L${i + 1}.json`, summary: 'mine' } }
      documents[`L${i}.json`] = { post: { responses: {}, callbacks } }
    }
    const raw = description({ paths: { '/start': { $ref: 'L0.json', summary: 'mine' } } }, { openapi: '3.0.3' })
    return { raw, documents }
  }

  test('copies that multiply are held to the allowance of the index', () => {
    const small = doubling(6, 2)
    assert.equal(bundle(small.raw, { retrievalUri: HOME, documents: small.documents }).embedded.length, 63)
    const { raw, documents } = doubling(24, 2)
    assert.throws(
      () => bundle(raw, { retrievalUri: HOME, documents }),
      (e: any) =>
        e instanceof ResolveError &&
        'openapi_work' === e.code &&
        /^bundle: bundling this description takes more than 16 times the work of reading its documents once at "\/paths\/~1start\/post\/callbacks\//.test(e.message) &&
        e.at.startsWith('/paths/~1start/post/callbacks/'),
    )
  })

  test('the bundle nests no deeper than maxDepth, as no document does', () => {
    // Each target written inside the last is four deeper than it.
    const fits = doubling(4, 1)
    assert.equal(bundle(fits.raw, { retrievalUri: HOME, documents: fits.documents, maxDepth: 20 }).embedded.length, 4)
    const { raw, documents } = doubling(5, 1)
    assert.throws(
      () => bundle(raw, { retrievalUri: HOME, documents, maxDepth: 20 }),
      (e: any) => e instanceof ResolveError && 'openapi_depth' === e.code && /^bundle: the bundle nests deeper than 20 at "\/paths\/~1start\/post\/callbacks\//.test(e.message),
    )
    // With no option given it is the default that holds, or the stack
    // where that is the smaller of the two: a copy goes as deep as the
    // bundle nests, and how deep the stack goes is the machine's. Either
    // way the bundle is refused with the code, and never a RangeError.
    const deep = doubling(400, 1)
    assert.throws(
      () => bundle(deep.raw, { retrievalUri: HOME, documents: deep.documents }),
      (e: any) =>
        e instanceof ResolveError &&
        'openapi_depth' === e.code &&
        /^bundle: (the bundle nests deeper than 1000 at |the stack ran out before maxDepth \(1000\) was reached)/.test(e.message),
    )
  })

  test('references that each name the next are written one in another, to maxDepth', () => {
    // Each document is a reference to the next, and the last a Path
    // Item. One is written in the place of another, and none is deeper.
    const chain = (length: number) => {
      const documents: Record<string, unknown> = {}
      for (let i = 0; i < length; i++) documents[`R${i}.json`] = i + 1 < length ? { $ref: `R${i + 1}.json` } : { get: { responses: ok } }
      return { raw: description({ paths: { '/start': { $ref: 'R0.json' } } }, { openapi: '3.0.3' }), documents }
    }
    const fits = chain(8)
    const b = bundle(fits.raw, { retrievalUri: HOME, documents: fits.documents, maxDepth: 8 })
    assert.deepEqual(C(b.tree.paths), { '/start': { get: { responses: ok } } })
    assert.equal(b.embedded.length, 8)
    const { raw, documents } = chain(9)
    assert.throws(
      () => bundle(raw, { retrievalUri: HOME, documents, maxDepth: 8 }),
      (e: any) => e instanceof ResolveError && 'openapi_depth' === e.code && 'bundle: targets written one inside another deeper than 8 at "/paths/~1start"' === e.message,
    )
    const long = chain(500)
    assert.equal(bundle(long.raw, { retrievalUri: HOME, documents: long.documents }).embedded.length, 500)
    // Past what the stack holds, a chain is refused as one past maxDepth
    // is: with a code, whichever of the two it meets first.
    const endless = chain(5000)
    assert.throws(
      () => bundle(endless.raw, { retrievalUri: HOME, documents: endless.documents, maxDepth: 100000 }),
      (e: any) => e instanceof ResolveError && 'openapi_depth' === e.code,
    )
  })

  test('a document nested deeper than maxDepth is refused as resolve refuses it', () => {
    let deep: any = {}
    for (let i = 0; i < 12; i++) deep = { properties: { p: deep } }
    const raw = description({ paths: {}, components: { schemas: { A: { $ref: 'deep.json' } } } })
    assert.throws(
      () => bundle(raw, { retrievalUri: HOME, documents: { 'deep.json': deep }, maxDepth: 10 }),
      (e: any) => e instanceof ResolveError && 'openapi_depth' === e.code && e.message.startsWith('bundle: nesting deeper than 10'),
    )
  })

  test('what a pointer reads into is marked once for each location', () => {
    // Many references to one place deep in a schema, one with a member
    // beside it: each location on the way is marked once, not once for
    // each reference that passes it.
    let deep: any = { type: 'string' }
    for (let i = 0; i < 40; i++) deep = { type: 'object', properties: { p: deep } }
    const to = '#/components/schemas/S' + '/properties/p'.repeat(40)
    const props: any = {}
    for (let i = 0; i < 3000; i++) props['q' + i] = 0 === i ? { $ref: to, description: 'd0' } : { $ref: to }
    const raw = description({ paths: {}, components: { schemas: { S: deep, Big: { type: 'object', properties: props } } } })
    const b = bundle(raw, { retrievalUri: HOME, documents: {} })
    assert.deepEqual(b.left, [])
    // A chain 900 deep with a reference to every level.
    let chain: any = { type: 'string' }
    for (let i = 0; i < 900; i++) chain = { not: chain }
    const each: any = {}
    for (let i = 0; i <= 900; i++) each['q' + i] = { $ref: '#/components/schemas/S' + '/not'.repeat(i), ...(900 === i ? { description: 'd' } : {}) }
    const long = description({ paths: {}, components: { schemas: { S: chain, Big: { type: 'object', properties: each } } } })
    assert.deepEqual(bundle(long, { retrievalUri: HOME, documents: {} }).left, [])
  })

  test('the members left out beside a reference are looked at once, and the looks are counted', () => {
    // A reference in data with many members beside it, each a reference
    // that names nothing: the target takes the reference's place, and
    // each member is left out with its row. A pass over the rows for
    // each member took the square of them, uncounted: 22 seconds here
    // where this takes half of one.
    const shape = (n: number) => {
      const one: any = { $ref: 'a.json#/S0' }
      for (let i = 0; i < n; i++) one['m' + i] = { $ref: '#/nope' + i }
      return description({ paths: {}, 'x-data': { one } })
    }
    const documents = { 'a.json': { S0: { type: 'string' } } }
    const stepsOf = (n: number) => {
      let steps = 0
      const b = bundle(shape(n), { retrievalUri: HOME, documents, slots: 'all', onCheck: (k: number) => ((steps = k), true), checkEveryN: 1 })
      assert.deepEqual(b.left, [])
      assert.deepEqual(b.embedded.map((e) => e.at), ['/x-data/one'])
      assert.deepEqual(b.tree['x-data'], { one: { type: 'string' } })
      return steps
    }
    // Each row is looked at once: the steps grow with the members, by
    // the same number for each.
    const [a, b, c] = [stepsOf(1000), stepsOf(2000), stepsOf(4000)]
    assert.equal(c - b, 2 * (b - a))
    const started = process.hrtime.bigint()
    stepsOf(30000)
    const ms = Number(process.hrtime.bigint() - started) / 1e6
    assert.ok(ms < 8000, ms + ' ms')
    // The same where the description's version reads a member that the
    // document's did not: each is left out, with a row that says so.
    const beside: any = {}
    for (let i = 0; i < 4000; i++) beside['x-m' + i] = { a: { $ref: '#/nope' + i } }
    const mixed = bundle(description({ paths: {}, components: { schemas: { A: { $ref: 'b.json#/components/schemas/B' } } } }), {
      retrievalUri: HOME,
      slots: 'all',
      documents: { 'b.json': { openapi: '3.0.3', info: { title: 'b', version: '1' }, paths: {}, components: { schemas: { B: { $ref: '#/components/schemas/C', ...beside }, C: { type: 'string' } } } } },
    })
    assert.equal(mixed.left.length, 4000)
    assert.ok(mixed.left.every((row) => 'sibling' === row.why))
  })

  test('the steps are counted, the copying with the reading', () => {
    const raw = description({ paths: {}, components: { schemas: { A: { $ref: 'a.json' } } } })
    const documents = { 'a.json': { type: 'object', properties: { p: { type: 'string' } } } }
    let steps = 0
    const b = bundle(raw, { retrievalUri: HOME, documents, onCheck: (n: number) => ((steps = n), true), checkEveryN: 1 })
    assert.equal(b.embedded.length, 1)
    // The index's reading of every map, and then a copy of each.
    assert.ok(16 <= steps, steps + ' steps')
    assert.throws(() => bundle(raw, { retrievalUri: HOME, documents, maxSteps: steps - 1 }), (e: any) => 'openapi_work' === e.code && e.message === `bundle: more than ${steps - 1} steps`)
    assert.equal(bundle(raw, { retrievalUri: HOME, documents, maxSteps: steps }).embedded.length, 1)
    assert.throws(
      () => bundle(raw, { retrievalUri: HOME, documents, onCheck: () => false, checkEveryN: 5 }),
      (e: any) => 'openapi_cancel' === e.code && 'bundle: stopped by onCheck after 5 steps' === e.message,
    )
  })
})

describe('bundle, the work it takes', () => {
  // Which maps references land on is found once for each bundle, from
  // the index, and each site, mapping value and document reached is a
  // step. A review found it built again for each writing, with a list
  // copied for each reference, which is the square of the references
  // from one document to another.
  test('takes the same steps for each reference more', () => {
    const steps = (n: number) => {
      const properties: Record<string, object> = {}
      for (let i = 0; i < n; i++) properties['p' + i] = { $ref: 'a.json#/components/schemas/X' }
      const raw = description({ components: { schemas: { Big: { type: 'object', properties } } } })
      const documents = { 'a.json': { openapi: '3.1.0', info, components: { schemas: { X: { type: 'string' } } } } }
      let count = 0
      bundle(raw, { retrievalUri: HOME, documents, onCheck: (k: number) => ((count = k), true), checkEveryN: 1 })
      return count
    }
    const counts = [100, 200, 400, 800].map(steps)
    assert.deepEqual(counts, [820, 1620, 3220, 6420])
  })
})

describe('bundle, what a review of it found', () => {
  const schemaAt = (ref: string) => ({
    get: { responses: { 200: { description: 'ok', content: { 'application/json': { schema: { $ref: ref } } } } } },
  })

  test('nothing is put where the description has something that is no map', () => {
    const documents = { 'a.json': { Pet: { type: 'string' } } }
    const cases: [object, object, string][] = [
      [{ paths: { '/a': schemaAt('a.json#/Pet') }, components: [1] }, { openapi: '3.1.0' }, 'components'],
      [{ paths: { '/a': schemaAt('a.json#/Pet') }, components: { schemas: 'text' } }, { openapi: '3.0.3' }, 'components'],
      [
        { paths: { '/a': { get: { responses: { 200: { description: 'ok', schema: { $ref: 'a.json#/Pet' } } } } } }, definitions: 5 },
        { swagger: '2.0' },
        'definitions',
      ],
    ]
    for (const [rest, version, member] of cases) {
      const raw = description(rest, version)
      const b = bundle(raw, { retrievalUri: HOME, documents })
      // What was there is there, and the schema is where its reference was.
      assert.deepEqual(C(b.tree[member]), C((raw as any)[member]), member)
      assert.deepEqual(b.embedded.map((e) => e.as), ['inline'], member)
      assert.deepEqual(b.left, [], member)
    }
  })

  test('a name that a reference hopes for is kept clear of, whichever of the two is met first', async () => {
    const documents = { 'a.json': { Pet: { type: 'string' } } }
    const hopes = { $ref: '#/components/schemas/Pet' }
    const has = { $ref: 'a.json#/Pet' }
    // The second order finds the hope after the name was given, and
    // the bundle is written again.
    for (const schemas of [{ Hopes: hopes, Has: has }, { Has: has, Hopes: hopes }]) {
      const held = await agree(O, U, description({ paths: {}, components: { schemas } }), { retrievalUri: HOME, documents })
      assert.ok(held.ok, held.why.join('; '))
      const got = C(held.bundle.tree.components.schemas)
      assert.deepEqual(got.Has, { $ref: '#/components/schemas/Pet_2' })
      assert.deepEqual(got.Hopes, hopes)
      assert.deepEqual(got.Pet_2, { type: 'string' })
      assert.deepEqual(held.bundle.left, [{ at: '/components/schemas/Hopes', ref: '#/components/schemas/Pet', why: 'not-found' }])
    }
  })

  test('a place that a reference hopes for is not made', async () => {
    // The reference names the map of the schema components, and the
    // description has none. A new one would be what it names.
    const raw = description({ paths: { '/a': schemaAt('a.json#/Pet') }, 'x-hopes': { $ref: '#/components/schemas' } })
    const held = await agree(O, U, raw, { retrievalUri: HOME, documents: { 'a.json': { Pet: { type: 'string' } } }, slots: 'all' as const })
    assert.ok(held.ok, held.why.join('; '))
    assert.equal(held.bundle.tree.components, undefined)
    assert.deepEqual(held.bundle.embedded.map((e: any) => e.as), ['inline'])
    assert.deepEqual(held.bundle.left, [{ at: '/x-hopes', ref: '#/components/schemas', why: 'not-found' }])
  })

  test("a root that is a reference is written as what it names, under slots: 'all'", async () => {
    const raw = parse(JSON.stringify({ $ref: 'root.json', openapi: '3.1.0', info, paths: {} }))
    const documents = {
      'root.json': { openapi: '3.1.0', info, paths: {}, components: { schemas: { A: { $ref: 'a.json#/X' } } } },
      'a.json': { X: { type: 'string' } },
    }
    const held = await agree(O, U, raw, { retrievalUri: HOME, documents, slots: 'all' as const })
    assert.ok(held.ok, held.why.join('; '))
    assert.deepEqual(C(held.bundle.tree), { openapi: '3.1.0', info, paths: {}, components: { schemas: { A: { type: 'string' } } } })
  })

  test('many targets of one name are each given one', () => {
    const documents: Record<string, unknown> = {}
    const schemas: Record<string, unknown> = {}
    for (let i = 0; i < 2000; i++) {
      documents[`d${i}.json`] = { Same: { title: 'n' + i } }
      schemas['S' + i] = { $ref: `d${i}.json#/Same` }
    }
    const b = bundle(description({ paths: {}, components: { schemas } }), { retrievalUri: HOME, documents })
    const got = b.tree.components.schemas
    assert.equal(Object.keys(got).length, 4000)
    assert.deepEqual(C(got.S0), { $ref: '#/components/schemas/Same' })
    assert.deepEqual(C(got.S1999), { $ref: '#/components/schemas/Same_2000' })
    assert.deepEqual(C(got.Same_2000), { title: 'n1999' })
  })

  test('schemas that only mapping values name are brought in, and their steps are those of one run', () => {
    // Each names the next, so the index types one more in each of its
    // rounds, and the bundle is written once.
    const documents: Record<string, unknown> = {}
    const length = 5
    for (let i = 0; i < length; i++) {
      documents[`m${i}.json`] = { type: 'object', discriminator: { propertyName: 'k', mapping: { n: `m${i + 1}.json` } } }
    }
    documents[`m${length}.json`] = { type: 'object' }
    const raw = () => description({ paths: {}, components: { schemas: { P: { discriminator: { propertyName: 'k', mapping: { a: 'm0.json' } } } } } })
    const seen: number[] = []
    const b = bundle(raw(), { retrievalUri: HOME, documents, onCheck: (n: number) => (seen.push(n), true), checkEveryN: 1 })
    assert.deepEqual(Object.keys(b.tree.components.schemas), ['P', 'm0', 'm1', 'm2', 'm3', 'm4', 'm5'])
    const total = seen.length
    assert.deepEqual(seen, Array.from({ length: total }, (_, i) => i + 1))
    assert.throws(() => bundle(raw(), { retrievalUri: HOME, documents, maxSteps: total - 1 }), (e: any) => 'openapi_work' === e.code)
    assert.equal(bundle(raw(), { retrievalUri: HOME, documents, maxSteps: total }).embedded.length, length + 1)
  })
})

describe('the check of a bundle', () => {
  // tools/corpus/bundle-agree.cjs holds every bundle here to its
  // documents, so it has to fail the ones that are wrong. Each of these
  // is the bundle of one description, changed in one way.
  const entry = () =>
    description({
      paths: {},
      components: {
        schemas: {
          Has: { $ref: 'a.json#/Pet' },
          Hopes: { $ref: '#/components/schemas/Pet' },
          Animal: { discriminator: { propertyName: 'kind', mapping: { cat: 'a.json#/Cat' } }, oneOf: [{ $ref: 'a.json#/Cat' }] },
        },
      },
    })
  const documents = { 'a.json': { Pet: { type: 'object', title: 'A pet' }, Cat: { type: 'string' } } }
  const checked = (change: (b: any) => void) =>
    agree(
      {
        ...O,
        bundle: (raw: any, options: any) => {
          const b = bundle(raw, options)
          change(b)
          return b
        },
      },
      U,
      entry(),
      { retrievalUri: HOME, documents },
    )

  test('holds the bundle as it is', async () => {
    const held = await checked(() => undefined)
    assert.ok(held.ok, held.why.join('; '))
    assert.deepEqual(Object.keys(held.bundle.tree.components.schemas), ['Has', 'Hopes', 'Animal', 'Pet_2', 'Cat'])
    assert.equal(held.located, 1)
  })

  const wrong: [string, (b: any) => void, RegExp][] = [
    ['a string that no bundle writes again', (b) => (b.tree.info.title = './t'), /^info\/title: /],
    ['a member of a target that is gone', (b) => delete b.tree.components.schemas.Pet_2.title, /members /],
    [
      'a reference that named nothing, and names a target',
      (b) => {
        const schemas = b.tree.components.schemas
        schemas.Pet = schemas.Pet_2
        delete schemas.Pet_2
        schemas.Has.$ref = '#/components/schemas/Pet'
        b.embedded[0].at = '/components/schemas/Pet'
      },
      /named nothing, and names something in the bundle$/,
    ],
    [
      'a mapping value that lands on another schema',
      (b) => (b.tree.components.schemas.Animal.discriminator.mapping.cat = '#/components/schemas/Pet_2'),
      /lands on another place in the bundle$/,
    ],
    ['a mapping value that names nothing now', (b) => (b.tree.components.schemas.Animal.discriminator.mapping.cat = '#/components/schemas/Gone'), /was found, and is not found in the bundle$/],
    ['a reference that names nothing, with nothing said of it', (b) => (b.left.length = 0), /names nothing in the bundle, and the bundle does not say so$/],
  ]
  for (const [name, change, said] of wrong) {
    test('fails ' + name, async () => {
      const held = await checked(change)
      assert.equal(held.ok, false)
      assert.ok(held.why.some((line: string) => said.test(line)), held.why.join('; '))
    })
  }

  // A reference the bundle leaves names what it named: its text, read
  // against the base of its place and the schema resource it is in,
  // names the same document and the same place.
  const resource = () => description({ paths: {}, components: { schemas: { Has: { $ref: 'other.json#/R' } } } })
  const inResource = { 'other.json': { R: { $id: 'sub/r.json', properties: { p: { $ref: '../a.json#/x' } } } } }
  const leftText = (text: string | undefined) =>
    agree(
      {
        ...O,
        bundle: (raw: any, options: any) => {
          const b = bundle(raw, options)
          if (undefined !== text) b.tree.components.schemas.R.properties.p.$ref = text
          return b
        },
      },
      U,
      resource(),
      { retrievalUri: HOME, documents: inResource },
    )

  test('holds a reference that is left as it is', async () => {
    const held = await leftText(undefined)
    assert.ok(held.ok, held.why.join('; '))
    assert.deepEqual(held.bundle.left, [{ at: '/components/schemas/R/properties/p', ref: '../a.json#/x', why: 'external' }])
  })

  for (const [name, text] of [
    ['another document', '../b.json#/x'],
    ['another place', '../a.json#/y'],
    ['the right place against the wrong base', 'a.json#/x'],
  ]) {
    test(`fails a reference that is left and names ${name}`, async () => {
      const held = await leftText(text)
      assert.equal(held.ok, false)
      assert.ok(held.why.some((line: string) => line.startsWith('left /components/schemas/R/properties/p: ')), held.why.join('; '))
    })
  }

  // A set of test/bundle-held/, with its bundle changed in one way.
  const heldChecked = (file: string, change: (b: any) => void) => {
    const c = JSON.parse(readFileSync(join(ROOT, 'test', 'bundle-held', file), 'utf8'))
    const set = c.sets[0]
    return agree(
      {
        ...O,
        bundle: (raw: any, options: any) => {
          const b = bundle(raw, options)
          change(b)
          return b
        },
      },
      U,
      parse(JSON.stringify(set.entry)),
      { retrievalUri: c.retrievalUri, documents: set.documents, ...(set.options ?? {}) },
    )
  }

  test('fails a reference restored past a version row that names another place', async () => {
    const held = await heldChecked('version-field-read-through-a-chain.json', (b) => (b.tree.components.parameters['1'].examples.r.$ref = '#/components/examples/N0_2'))
    assert.equal(held.ok, false)
  })

  test('fails a dialect that moved where the bundle says it gave none', async () => {
    const held = await heldChecked('dialect-given-before-a-field.json', (b) => (b.dialects = []))
    assert.equal(held.ok, false)
    assert.ok(held.why.some((line: string) => /members \$dynamicRef,\$schema \/ \$schema,\$dynamicRef$/.test(line)), held.why.join('; '))
  })

  test('fails a row of dialects where the schema has no such $schema', async () => {
    const wrong = await heldChecked('dialect-given-before-a-field.json', (b) => delete b.tree.components.schemas.contains.$schema)
    assert.equal(wrong.ok, false)
    assert.ok(wrong.why.some((line: string) => line.startsWith('dialects /components/schemas/contains: ')), wrong.why.join('; '))
  })

  test('fails a reader field changed at a place reached by more than one way', async () => {
    const held = await heldChecked('reader-reached-by-more-than-one-way.json', () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    const wrong = await heldChecked('reader-reached-by-more-than-one-way.json', (b) => (b.tree.paths['/q'].summary = 'p'))
    assert.equal(wrong.ok, false)
  })

  test('fails a left reference that names a place its pointer never came to', async () => {
    const held = await heldChecked('left-named-where-its-pointer-came-to.json', () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    const wrong = await heldChecked('left-named-where-its-pointer-came-to.json', (b) => (b.tree.components.schemas.pet_2.properties.q.default.k.$ref = 'sub/b.json#/pet'))
    assert.equal(wrong.ok, false)
    assert.ok(wrong.why.some((line: string) => line.startsWith('left /components/schemas/pet_2/properties/q/default/k: ')), wrong.why.join('; '))
  })

  test('fails a locator read against an identifier that its dialect does not read', async () => {
    const file = 'locator-under-an-identifier-its-dialect-does-not-read.json'
    const held = await heldChecked(file, () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    // The schema the text names, moved into the `$defs` of the schema
    // that holds the text, and the text a fragment to there. A `$id`
    // under draft-04 starts no resource, so the fragment is read
    // against the description, where it names nothing.
    const wrong = await heldChecked(file, (b) => {
      const { W, Cat } = b.tree.components.schemas
      W.$defs = { Cat }
      delete b.tree.components.schemas.Cat
      W.discriminator.defaultMapping = '#/$defs/Cat'
      b.embedded = b.embedded.filter((e: any) => '/components/schemas/Cat' !== e.at)
      b.embedded.push({ at: '/components/schemas/W/$defs/Cat', doc: 'https://example.com/api/b.json', from: '/components/schemas/Cat', as: 'defs' })
    })
    assert.equal(wrong.ok, false)
    assert.ok(wrong.why.some((line: string) => line.startsWith('defaultMapping /components/schemas/W/discriminator/defaultMapping: "#/$defs/Cat" names ')), wrong.why.join('; '))
  })

  test('reads a dialect as the build reads it, a URI it does not know as 2020-12', async () => {
    const file = 'identifier-under-a-dialect-the-package-does-not-know.json'
    const held = await heldChecked(file, () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    // The schema the text names, put among the components, and the text
    // naming it there. The `$id` starts a resource under 2020-12, so the
    // text is read against it, where it names nothing.
    const wrong = await heldChecked(file, (b) => {
      const { W } = b.tree.components.schemas
      b.tree.components.schemas.Q = JSON.parse(JSON.stringify(W.$defs.Q))
      W.discriminator.defaultMapping = '#/components/schemas/Q'
      b.embedded.push({ at: '/components/schemas/Q', doc: 'https://example.com/api/b.json', from: '/components/schemas/W/$defs/Q', as: 'component' })
    })
    assert.equal(wrong.ok, false)
    assert.ok(wrong.why.some((line: string) => line.startsWith('defaultMapping /components/schemas/W/discriminator/defaultMapping: "#/components/schemas/Q" names ')), wrong.why.join('; '))
  })

  test('holds a reference into a part listed as type as it holds any other', async () => {
    // A reference the bundle leaves, and says so: what is beside it is
    // held as written, and not against what the documents combined it
    // with.
    const leaves = 'type-row-on-a-reference-the-bundle-leaves.json'
    assert.ok((await heldChecked(leaves, () => undefined)).ok)
    const r = (b: any) => b.tree.components.schemas.N0.prefixItems[0].dependentSchemas.r
    for (const [change, line] of [
      [(b: any) => (r(b)['x-m'] = 1), 'left with /components/schemas/N0/prefixItems/0/dependentSchemas/r: beside the reference, x-m is added'],
      [(b: any) => delete r(b).allOf, 'left with /components/schemas/N0/prefixItems/0/dependentSchemas/r: beside the reference, allOf is gone'],
    ] as const) {
      const wrong = await heldChecked(leaves, change)
      assert.equal(wrong.ok, false)
      assert.ok(wrong.why.includes(line), wrong.why.join('; '))
    }
    // A `$schema` that a `dialects` row gives is allowed there too, and
    // one that no row gives is not.
    const gives = 'type-row-beside-a-dialect-the-bundle-gives.json'
    assert.ok((await heldChecked(gives, () => undefined)).ok)
    const wrong = await heldChecked(gives, (b) => (b.dialects = []))
    assert.equal(wrong.ok, false)
    assert.ok(wrong.why.includes('components/schemas/N0/prefixItems/0/contains/allOf/0/r/parameters/0/schema: $schema is added'), wrong.why.join('; '))
  })

  test('fails a row of left where the bundle has no reference', async () => {
    const held = await heldChecked('left-row-of-a-member-left-out.json', () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    const wrong = await heldChecked('chain-where-none-is-read.json', (b) => delete b.tree.paths['/p'].parameters[0].$ref)
    assert.equal(wrong.ok, false)
    assert.ok(wrong.why.some((line: string) => line === 'left /paths/~1p/parameters/0: the bundle has no reference there'), wrong.why.join('; '))
  })

  test('fails a member beside a reference that is left, unlike the one it had', async () => {
    const changes = [
      (b: any) => (b.tree.paths['/p'].parameters[0]['x-m'] = 1),
    ]
    for (const change of changes) {
      const wrong = await heldChecked('chain-where-none-is-read.json', change)
      assert.equal(wrong.ok, false)
      assert.ok(wrong.why.some((line: string) => line.startsWith('left /paths/~1p/parameters/0: beside the reference, ')), wrong.why.join('; '))
    }
    const held = await heldChecked('reference-named-through-its-own-component.json', () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    for (const change of [(b: any) => (b.tree.components.parameters['0'].description = 'other'), (b: any) => delete b.tree.components.parameters['0'].description]) {
      const wrong = await heldChecked('reference-named-through-its-own-component.json', change)
      assert.equal(wrong.ok, false)
    }
    const inPart = await heldChecked('reference-left-inside-a-listed-part.json', () => undefined)
    assert.ok(inPart.ok, inPart.why.join('; '))
    // A fragment that names the reference among a resource's definitions
    // is read in the resource.
    const inResource = await heldChecked('reference-named-through-a-resource-definition.json', () => undefined)
    assert.ok(inResource.ok, inResource.why.join('; '))
    const gone = await heldChecked('reference-named-through-a-resource-definition.json', (b) => delete b.tree.components.schemas.X_2.properties.q.$defs.default.note)
    assert.equal(gone.ok, false)
  })

  test('does not hold the text of a left reference inside a listed part to the documents', async () => {
    const held = await heldChecked('left-inside-a-listed-part.json', () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    // Outside a listed part it does.
    const wrong = await heldChecked('left-named-where-its-pointer-came-to.json', (b) => (b.tree.components.schemas.pet_2.properties.q.default.k.$ref = 'sub/b.json#/pet'))
    assert.equal(wrong.ok, false)
  })

  test('fails a locator that only its own version reads, written to name another place', async () => {
    const held = await heldChecked('locator-only-its-version-reads.json', () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    const wrong = await heldChecked('locator-only-its-version-reads.json', (b) => (b.tree.components.schemas.Pet_2.discriminator.defaultMapping = '#/components/schemas/Dog'))
    assert.equal(wrong.ok, false)
    assert.ok(wrong.why.some((line: string) => line.startsWith('defaultMapping /components/schemas/Pet_2/discriminator/defaultMapping: ')), wrong.why.join('; '))
  })

  test('takes a left text written again for the old one only where it names what that named', async () => {
    const held = await heldChecked('left-text-written-again-in-data.json', () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    const at = (b: any) => b.tree.definitions.contentSchema.allOf[0].unevaluatedItems
    const wrong = await heldChecked('left-text-written-again-in-data.json', (b) => (at(b).$ref = 'a.json#/components/schemas/N0'))
    assert.equal(wrong.ok, false)
    assert.ok(wrong.why.some((line: string) => line.startsWith('left /definitions/contentSchema/allOf/0/unevaluatedItems: ')), wrong.why.join('; '))
  })

  test('fails a name in a section the bundle adds that no embedded row names', async () => {
    const held = await heldChecked('field-beside-a-reference-named-later.json', () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    for (const change of [(b: any) => (b.tree.components.schemas.Q = { type: 'string' }), (b: any) => (b.tree.components.links = { L: {} })]) {
      const wrong = await heldChecked('field-beside-a-reference-named-later.json', change)
      assert.equal(wrong.ok, false)
    }
  })

  test('fails a member added where targets are put that no embedded row names', async () => {
    for (const change of [(b: any) => (b.tree.components['x-m'] = 1), (b: any) => (b.tree.components.schemas.Q = { type: 'string' }), (b: any) => (b.tree['x-q'] = {})]) {
      const wrong = await heldChecked('reader-reached-by-more-than-one-way.json', change)
      assert.equal(wrong.ok, false)
    }
  })

  // A `type` row excuses one part: its own content, where it is and where
  // a reference that lands on it puts it. Each of these bundles is wrong
  // outside that.
  const typed = (rest: object, documents: object, change: (b: any) => void, more: object = {}) =>
    agree(
      {
        ...O,
        bundle: (raw: any, options: any) => {
          const b = bundle(raw, options)
          change(b)
          return b
        },
      },
      U,
      description(rest),
      { retrievalUri: HOME, documents, ...more },
    )
  const shape = (item: object) => ({ 'a.json': { Shape: { type: 'object', properties: { item } } } })
  const pets = { Shape: { $ref: 'a.json#/Shape' }, Pet: { type: 'object', required: ['id'] }, Other: { properties: { pet: { $ref: '#/components/schemas/Pet' } } } }

  test('fails a component that a reference in a listed part names', async () => {
    const rest = { paths: { '/q': { $ref: 'a.json#/Shape/properties/item' } }, components: { schemas: pets } }
    const documents = shape({ get: { responses: ok }, anyOf: [{ $ref: 'openapi.json#/components/schemas/Pet' }] })
    const held = await typed(rest, documents, () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    assert.ok(held.bundle.left.some((l: any) => 'type' === l.why))
    const wrong = await typed(rest, documents, (b) => (b.tree.components.schemas.Pet.type = 'string'))
    assert.ok(wrong.why.some((line: string) => /^components\/schemas\/Pet\/type: /.test(line)), wrong.why.join('; '))
  })

  test('fails a component that a listed part that is a bare reference names', async () => {
    const rest = { paths: { '/q': { $ref: 'a.json#/Shape/properties/item' } }, components: { schemas: pets } }
    const documents = shape({ $ref: 'openapi.json#/components/schemas/Pet' })
    const held = await typed(rest, documents, () => undefined)
    assert.ok(held.ok, held.why.join('; '))
    assert.ok(held.bundle.left.some((l: any) => 'type' === l.why))
    const wrong = await typed(rest, documents, (b) => (b.tree.components.schemas.Pet.type = 'string'))
    assert.ok(wrong.why.some((line: string) => /^components\/schemas\/Pet\/type: /.test(line)), wrong.why.join('; '))
  })

  // A reference that reads a listed part has fields of its own.
  const reader = (change: (b: any) => void) =>
    typed(
      {
        paths: {
          '/q': { $ref: 'a.json#/Shape/properties/item' },
          '/z': { $ref: 'a.json#/Shape/properties/item', summary: 'mine', get: { responses: { 200: { description: 'z own' } } } },
        },
        components: { schemas: { Shape: { $ref: 'a.json#/Shape' } } },
      },
      shape({ get: { responses: ok } }),
      change,
    )

  test('holds the fields of a reference that reads a listed part', async () => {
    const held = await reader(() => undefined)
    assert.ok(held.ok, held.why.join('; '))
    assert.ok(held.bundle.left.some((l: any) => 'type' === l.why))
  })

  for (const [name, change] of [
    ['changed', (b: any) => (b.tree.paths['/z'].summary = 'changed')],
    ['dropped', (b: any) => delete b.tree.paths['/z'].summary],
    ['added', (b: any) => (b.tree.paths['/z'].delete = { responses: { 500: { description: 'added' } } })],
    ['changed below', (b: any) => (b.tree.paths['/z'].get.responses['200'].description = 'changed')],
  ] as [string, (b: any) => void][]) {
    test(`fails a field of a reference that reads a listed part, ${name}`, async () => {
      const wrong = await reader(change)
      assert.equal(wrong.ok, false)
      assert.ok(wrong.why.some((line: string) => line.startsWith('paths//z')), wrong.why.join('; '))
    })
  }

  test('fails a reference to the root where the documents named another map', async () => {
    const one = await typed(
      { paths: {}, components: { schemas: { E: { $ref: 'a.json#/E' }, Holder: { properties: { p: { $ref: '#/components/schemas/E' } } } } } },
      { 'a.json': { E: { info } } },
      (b) => (b.tree.components.schemas.Holder.properties.p = { $ref: '#' }),
    )
    assert.equal(one.ok, false)
    const all = await typed(
      { paths: {}, 'x-copy': { $ref: 'a.json#/E' }, components: { schemas: { Pet: { type: 'object' } } } },
      { 'a.json': { E: { info, paths: {} } } },
      (b) => (b.tree['x-copy'] = { $ref: '#' }),
      { slots: 'all' },
    )
    assert.equal(all.ok, false)
  })

  // A document of a later version than the description's, with a field
  // beside a reference that its own version read and the description's
  // does not. The bundle says so, and the check holds the bundle to the
  // documents without that field, and to all else of them.
  const later = () => description({ paths: { '/a': { get: { responses: { 200: { $ref: 'new.json#/components/responses/R' } } } } } }, { openapi: '3.0.3' })
  const newer = {
    'new.json': {
      openapi: '3.1.0',
      info,
      paths: {},
      components: { responses: { R: { $ref: '#/components/responses/S', description: 'mine' }, S: { description: 'theirs' } } },
    },
  }
  const versioned = (change: (b: any) => void) =>
    agree(
      {
        ...O,
        bundle: (raw: any, options: any) => {
          const b = bundle(raw, options)
          change(b)
          return b
        },
      },
      U,
      later(),
      { retrievalUri: HOME, documents: newer },
    )

  test('allows a field that the bundle says stands unread, and only that', async () => {
    const held = await versioned(() => undefined)
    assert.ok(held.ok, held.why.join('; '))
    assert.deepEqual(held.bundle.left, [{ at: '/components/responses/R/description', ref: 'mine', why: 'version' }])
    // With nothing said of it, the field is a difference.
    const silent = await versioned((b) => (b.left.length = 0))
    assert.equal(silent.ok, false)
    assert.ok(silent.why.some((line: string) => /description: "mine" \/ "theirs"$/.test(line)), silent.why.join('; '))
    // And another field of the same response is one still.
    const other = await versioned((b) => (b.tree.components.responses.S.headers = {}))
    assert.equal(other.ok, false)
    // So is the same field of the response that the reference names. The
    // bundle's tree has that response's own object where the reference
    // is, and what is allowed is the field beside the reference alone.
    const named = await versioned((b) => (b.tree.components.responses.S.description = 'wrong'))
    assert.equal(named.ok, false)
    assert.ok(named.why.some((line: string) => /description: "theirs" \/ "wrong"$/.test(line)), named.why.join('; '))
    // The documents are as they were given.
    assert.deepEqual(newer['new.json'].components.responses.R, { $ref: '#/components/responses/S', description: 'mine' })
  })

  // A reference may resolve to a map that the bundle writes in, or to
  // what holds one: a discriminator's mapping, whose values it writes
  // again, and a schema resource's definitions, which it adds to where no
  // reference lands on them. A mapping value written again is the new
  // text wherever the map is read, as a URL is. A definition added is
  // allowed only where the map is come to as `$defs` or `definitions`,
  // and only under the names that that resource's own `embedded` rows
  // give: read as anything else, the map has a member more.
  const reaching = (change: (b: any) => void) =>
    agree(
      {
        ...O,
        bundle: (raw: any, options: any) => {
          const b = bundle(raw, options)
          change(b)
          return b
        },
      },
      U,
      description(
        {
          paths: {},
          'x-note': { cat: 'a.json#/Cat' },
          components: {
            schemas: {
              Animal: { discriminator: { propertyName: 'kind', mapping: { cat: 'a.json#/Cat' } } },
              Defs: { $ref: 'b.json#/components/schemas/S' },
              Other: { $ref: 'b.json#/components/schemas/T' },
            },
            responses: { Map: { $ref: '#/components/schemas/Animal/discriminator/mapping' } },
            examples: { Over: { $ref: '#/components/schemas/Animal/discriminator/mapping', description: 'mine' } },
          },
        },
        { openapi: '3.2.0' },
      ),
      {
        retrievalUri: HOME,
        documents: {
          'a.json': { Cat: { type: 'string' }, N1: { type: 'number' } },
          'b.json': {
            openapi: '3.2.0',
            info,
            components: { schemas: { S: { $id: 'I.s', contains: { $ref: 'a.json#/N1' }, $defs: {} }, T: { $id: 'J.s', $defs: {} } } },
          },
        },
      },
    )

  test('allows a map that the bundle writes in, as that map, and only that', async () => {
    const held = await reaching(() => undefined)
    assert.ok(held.ok, held.why.join('; '))
    const schemas = held.bundle.tree.components.schemas
    assert.equal(schemas.Animal.discriminator.mapping.cat, '#/components/schemas/Cat')
    assert.deepEqual(Object.keys(schemas.S.$defs), ['N1'])
    // A mapping value that names another schema is wrong.
    const moved = await reaching((b) => (b.tree.components.schemas.Animal.discriminator.mapping.cat = '#/components/schemas/S'))
    assert.equal(moved.ok, false)
    assert.ok(moved.why.some((line: string) => line.startsWith('components/schemas/Animal/discriminator/mapping/cat: ')), moved.why.join('; '))
    // So is a map of the same member, which the bundle has in the place
    // of the reference to the mapping, and which is no mapping.
    const copied = await reaching((b) => (b.tree.components.responses.Map = { cat: '#/components/schemas/S' }))
    assert.equal(copied.ok, false)
    assert.ok(copied.why.some((line: string) => line.startsWith('components/responses/Map/cat: ')), copied.why.join('; '))
    // The text of a mapping value, written again, is no allowance for a
    // string of data that the bundle had to keep as written.
    const noted = await reaching((b) => (b.tree['x-note'].cat = '#/components/schemas/Cat'))
    assert.equal(noted.ok, false)
    assert.ok(noted.why.some((line: string) => line.startsWith('x-note/cat: ')), noted.why.join('; '))
    // A member of the definitions that no `embedded` row gives is one
    // more, by the reference to the resource too.
    const more = await reaching((b) => (b.tree.components.schemas.S.$defs.Extra = {}))
    assert.equal(more.ok, false)
    assert.ok(more.why.some((line: string) => line.startsWith('components/schemas/Defs/$defs: members ')), more.why.join('; '))
    // A name that an `embedded` row put in one resource's definitions is
    // no allowance for another's.
    const elsewhere = await reaching((b) => (b.tree.components.schemas.T.$defs.N1 = { type: 'number' }))
    assert.equal(elsewhere.ok, false)
    assert.ok(elsewhere.why.some((line: string) => /^components\/schemas\/(Other|T)\/\$defs: members /.test(line)), elsewhere.why.join('; '))
  })

  // A reference may land on a resource's definitions and read them as
  // what its own place reads: the properties of a schema. A member put
  // there is a property more, wherever the map is come to first, so the
  // bundle puts none there, and the check holds a bundle that does to
  // failing under either order of the members.
  for (const order of [
    ['B', 'Z'],
    ['Z', 'B'],
  ]) {
    test(`fails a definition put where a reference reads the definitions as properties, ${order.join(' before ')}`, async () => {
      const schemas: Record<string, unknown> = {
        B: { type: 'object', properties: { $ref: 'r.json#/$defs' } },
        Z: { $ref: 'r.json' },
      }
      const raw = description({ paths: {}, components: { schemas: Object.fromEntries(order.map((k) => [k, schemas[k]])) } }, { openapi: '3.1.0' })
      const options = {
        retrievalUri: HOME,
        slots: 'all',
        documents: {
          'r.json': { $id: 'https://example.com/api/r.json', $defs: { a: { $ref: 'o.json#/components/schemas/X' } } },
          'o.json': { openapi: '3.1.0', info, components: { schemas: { X: { type: 'string' } } } },
        },
      }
      const own = await agree(O, U, C(raw), options)
      assert.ok(own.ok, own.why.join('; '))
      const held = await agree(
        {
          ...O,
          bundle: (r: any, o: any) => {
            const b = bundle(r, o)
            const r2 = b.tree.components.schemas.r
            r2.$defs.a = { $ref: '#/$defs/X' }
            r2.$defs.X = { type: 'string' }
            b.left.length = 0
            b.embedded.push({ at: '/components/schemas/r/$defs/X', doc: 'https://example.com/api/o.json', from: '/components/schemas/X', as: 'defs' })
            return b
          },
        },
        U,
        C(raw),
        options,
      )
      assert.equal(held.ok, false)
      assert.ok(held.why.some((line: string) => line.startsWith('components/schemas/B/properties: members ')), held.why.join('; '))
    })
  }

  // A reference that a `left` row says has no place in the bundle is
  // allowed to stand where the documents have what it names, whatever
  // that is: a string here.
  test('allows a reference it is told was left, where the documents have a string', async () => {
    const raw = parse(
      JSON.stringify({ swagger: '2.0', paths: { '/p': { patch: { parameters: [{ $ref: 'a.json#/components/parameters/N0' }] } } } }),
    )
    const ref = 'sub/b.json#/components/parameters/N1/examples/r'
    const options = {
      retrievalUri: HOME,
      slots: 'all',
      documents: {
        'a.json': { components: { parameters: { N0: { examples: { r: { $ref: ref } } } } } },
        'sub/b.json': {
          openapi: '3.2.0',
          components: {
            mediaTypes: { N1: { itemSchema: { unevaluatedItems: { prefixItems: [{ description: 'mine' }] } } } },
            parameters: { N1: { examples: { r: { $ref: 'b.json#/components/mediaTypes/N1/itemSchema/unevaluatedItems/prefixItems/0/description' } } } },
          },
        },
      },
    }
    const leaving = (said: boolean) => ({
      ...O,
      bundle: (r: any, o: any) => {
        const b = bundle(r, o)
        b.tree.parameters.N0.examples.r = { $ref: ref }
        b.embedded.splice(1)
        if (said) b.left.push({ at: '/parameters/N0/examples/r', ref, why: 'outside' })
        return b
      },
    })
    const own = await agree(O, U, C(raw), options)
    assert.ok(own.ok, own.why.join('; '))
    const left = await agree(leaving(true), U, C(raw), options)
    assert.ok(left.ok, left.why.join('; '))
    const silent = await agree(leaving(false), U, C(raw), options)
    assert.equal(silent.ok, false)
  })

  test('checks a bundle that was written elsewhere, as it is given', async () => {
    const set = { entry: C(entry()), documents }
    const b = bundle(entry(), { retrievalUri: HOME, documents })
    const written = C({ tree: b.tree, embedded: b.embedded, left: b.left, dialects: b.dialects })
    const changed = C(written)
    changed.tree.components.schemas.Has.$ref = '#/components/schemas/Cat'
    const seen: number[] = []
    const results = await checkWritten(O, U, { retrievalUri: HOME, sets: [{ ...set, bundle: written }, { ...set, bundle: changed }] }, (n: number) => seen.push(n))
    assert.deepEqual(results.map((r: any) => r.ok), [true, false])
    assert.ok(0 < results[1].why.length)
    assert.deepEqual(seen, [1, 2])
  })
})

describe('bundleAll', () => {
  const files: Record<string, unknown> = {
    [BASE + 'a.json']: { type: 'object', properties: { b: { $ref: 'sub/b.yaml' } } },
    [BASE + 'sub/b.yaml']: 'type: object\nproperties:\n  c: { $ref: c.json }\n',
    [BASE + 'sub/c.json']: Buffer.from('{"type":"string"}'),
  }
  const entry = () => description({ paths: {}, components: { schemas: { A: { $ref: 'a.json' }, Gone: { $ref: 'gone.json' } } } })

  test('it loads what the description names, in rounds, and bundles that', async () => {
    const asked: string[] = []
    const load = (uri: string) => (asked.push(uri), files[uri])
    const b = await bundleAll(entry(), { retrievalUri: HOME, load })
    assert.deepEqual(asked, [BASE + 'a.json', BASE + 'gone.json', BASE + 'sub/b.yaml', BASE + 'sub/c.json'])
    assert.deepEqual(b.documents, [BASE + 'a.json', BASE + 'sub/b.yaml', BASE + 'sub/c.json'])
    assert.deepEqual(C(b.tree.components.schemas), {
      A: { $ref: '#/components/schemas/a' },
      Gone: { $ref: 'gone.json' },
      a: { type: 'object', properties: { b: { $ref: '#/components/schemas/b' } } },
      b: { type: 'object', properties: { c: { $ref: '#/components/schemas/c' } } },
      c: { type: 'string' },
    })
    assert.deepEqual(b.left, [{ at: '/components/schemas/Gone', ref: 'gone.json', why: 'external' }])
    // It is `bundle` with the documents given.
    const documents = { 'a.json': files[BASE + 'a.json'], 'sub/b.yaml': files[BASE + 'sub/b.yaml'], 'sub/c.json': files[BASE + 'sub/c.json'] }
    assert.equal(JSON.stringify(bundle(entry(), { retrievalUri: HOME, documents })), JSON.stringify(b))
    // And it agrees with what `resolveAll` makes of the same documents.
    const held = await agree(O, U, entry(), { retrievalUri: HOME, load: (uri: string) => files[uri] })
    assert.ok(held.ok, held.why.join('; '))
  })

  test('it loads what a schema names that only a mapping value names', async () => {
    const more: Record<string, unknown> = {
      [BASE + 'dog.yaml']: 'type: object\nproperties:\n  name: {$ref: "name.yaml"}\ndiscriminator:\n  propertyName: breed\n  mapping:\n    puppy: "sub/puppy.yaml#/Puppy"\n',
      [BASE + 'sub/puppy.yaml']: { Puppy: { allOf: [{ $ref: '../dog.yaml' }, { $ref: 'toy.yaml' }] }, Unused: { $ref: 'never.yaml' } },
      [BASE + 'sub/toy.yaml']: { type: 'string' },
      [BASE + 'name.yaml']: { type: 'string' },
      [BASE + 'never.yaml']: { never: 'asked for' },
    }
    const pets = () =>
      description({
        paths: {},
        components: { schemas: { Pet: { type: 'object', discriminator: { propertyName: 'kind', mapping: { dog: 'dog.yaml', gone: 'gone.yaml' } } } } },
      })
    const asked: string[] = []
    const b = await bundleAll(pets(), { retrievalUri: HOME, load: (uri: string) => (asked.push(uri), more[uri]) })
    assert.deepEqual(asked, [BASE + 'dog.yaml', BASE + 'gone.yaml', BASE + 'name.yaml', BASE + 'sub/puppy.yaml', BASE + 'sub/toy.yaml'])
    assert.deepEqual(C(b.tree.components.schemas), {
      Pet: { type: 'object', discriminator: { propertyName: 'kind', mapping: { dog: '#/components/schemas/dog', gone: 'gone.yaml' } } },
      dog: {
        type: 'object',
        properties: { name: { $ref: '#/components/schemas/name' } },
        discriminator: { propertyName: 'breed', mapping: { puppy: '#/components/schemas/Puppy' } },
      },
      name: { type: 'string' },
      Puppy: { allOf: [{ $ref: '#/components/schemas/dog' }, { $ref: '#/components/schemas/toy' }] },
      toy: { type: 'string' },
    })
    assert.deepEqual(
      b.embedded.map((e) => [e.at, e.doc, e.from]),
      [
        ['/components/schemas/dog', BASE + 'dog.yaml', ''],
        ['/components/schemas/name', BASE + 'name.yaml', ''],
        ['/components/schemas/Puppy', BASE + 'sub/puppy.yaml', '/Puppy'],
        ['/components/schemas/toy', BASE + 'sub/toy.yaml', ''],
      ],
    )
    assert.deepEqual(b.left, [])
    const held = await agree(O, U, pets(), { retrievalUri: HOME, load: (uri: string) => more[uri] })
    assert.ok(held.ok, held.why.join('; '))
  })

  test('a loader may be asynchronous, and what it throws is thrown', async () => {
    const b = await bundleAll(entry(), { retrievalUri: HOME, load: async (uri: string) => files[uri] })
    assert.equal(b.embedded.length, 3)
    await assert.rejects(
      bundleAll(entry(), {
        retrievalUri: HOME,
        load: async () => {
          throw new Error('no network here')
        },
      }),
      /no network here/,
    )
  })

  test('its own options are checked, and the loading is bounded as resolveAll bounds it', async () => {
    const load = (uri: string) => files[uri]
    await assert.rejects(bundleAll(entry(), { retrievalUri: HOME } as any), /^TypeError: bundleAll: load must be a function, not undefined$/)
    await assert.rejects(bundleAll(entry(), { retrievalUri: HOME, load, strict: true } as any), /^TypeError: bundleAll: no option "strict"; /)
    await assert.rejects(bundleAll(entry(), { retrievalUri: HOME, load, maxRounds: 0 }), /^TypeError: bundleAll: maxRounds must be a whole number above 0, not 0$/)
    await assert.rejects(
      bundleAll(entry(), { retrievalUri: HOME, load, maxDocuments: 2 }),
      (e: any) => e instanceof ResolveError && 'openapi_work' === e.code && e.message.startsWith('bundleAll: more than 2 documents to load'),
    )
    await assert.rejects(
      bundleAll(entry(), { retrievalUri: HOME, load, maxRounds: 2 }),
      (e: any) => e instanceof ResolveError && 'openapi_work' === e.code && e.message.startsWith('bundleAll: the documents name one another more than 2 rounds of loading deep'),
    )
    assert.equal((await bundleAll(entry(), { retrievalUri: HOME, load, maxRounds: 3, maxDocuments: 4 })).embedded.length, 3)
  })
})

describe('bundle, on sets of documents that are generated', () => {
  // A small generator of descriptions in several documents: schemas,
  // parameters, responses and Path Items that name one another across
  // the documents, by every form of reference, some of them naming
  // nothing. What it writes need not be a valid description. It has to
  // be something `resolve` reads, and the bundle of it has to resolve to
  // the same.
  test('the bundle resolves to what the documents resolve to, and bundled again is itself', async () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { entry, documents } = firstSet(seed)
      const raw = parse(JSON.stringify(entry))
      const options = { retrievalUri: HOME, documents }
      const held = await agree(O, U, raw, options)
      assert.ok(held.ok, `seed ${seed}: ${held.why.slice(0, 3).join('; ')}`)
      const again = bundle(held.bundle.tree, { retrievalUri: HOME })
      assert.equal(JSON.stringify(again.tree), JSON.stringify(held.bundle.tree), 'seed ' + seed)
      assert.deepEqual(again.embedded, [], 'seed ' + seed)
    }
  })

  // A mapping value says that what it names is a schema, and the index
  // types it as one. So `resolve` and the bundle read such a schema
  // alike, where nothing else but a reference in data names it. These
  // sets have mapping values, and references in an extension.
  test("and under slots: 'all', where a reference in data is one", async () => {
    for (let seed = 301; seed <= 400; seed++) {
      const { entry, documents } = firstSet(seed)
      entry['x-data'] = { one: { $ref: 'a.json#/schemas/S0' }, two: { $ref: 'a.json#/schemas/S0' }, three: { $ref: '#/x-data/one' } }
      const raw = parse(JSON.stringify(entry))
      const held = await agree(O, U, raw, { retrievalUri: HOME, documents, slots: 'all' as const })
      assert.ok(held.ok, `seed ${seed}: ${held.why.slice(0, 3).join('; ')}`)
    }
  })
})

// Hold `count` sets of a generator to the check: the bundle of each
// resolves to what the documents resolve to, with what it could not keep
// in its reports, and is its own bundle unless it lists a part whose
// type it could not keep.
const held = async (next: () => { entry: any; documents: Record<string, any> }, seed: number, count: number, more: object) => {
  for (let i = 0; i < count; i++) {
    const { entry, documents } = next()
    const options = { retrievalUri: HOME, documents, ...more }
    let got
    try {
      got = await agree(O, U, parse(JSON.stringify(entry)), options)
    } catch (e: any) {
      // A set may be past a bound, and is then refused with its code.
      assert.ok(e instanceof ResolveError && ['openapi_depth', 'openapi_work'].includes(e.code as string), `seed ${seed}, set ${i}: ${e}`)
      continue
    }
    assert.ok(got.ok, `seed ${seed}, set ${i}: ${got.why.slice(0, 3).join('; ')}`)
    if (got.bundle.left.some((l: any) => 'type' === l.why)) continue
    const again = bundle(got.bundle.tree, { retrievalUri: HOME, ...more })
    assert.equal(JSON.stringify(again.tree), JSON.stringify(got.bundle.tree), `seed ${seed}, set ${i}`)
    assert.deepEqual(again.embedded, [], `seed ${seed}, set ${i}`)
  }
}

describe('bundle, on sets that a review of it generated', () => {
  // The generator an independent review of `bundle` wrote to break it.
  // Its sets are worse than a description is: a schema named where a
  // Path Item is and a Path Item where a schema is, two schemas with one
  // identifier, references to references that name nothing, pointers
  // that are read on through references, a mapping value of every kind,
  // and whole documents named as schemas. A bundle of one still has to
  // resolve to what the documents resolve to, with what it could not
  // keep in its reports, and to be its own bundle unless it lists a part
  // whose type it could not keep.
  test('the bundle resolves to what the documents resolve to', async () => {
    await held(reviewSets(1), 1, 600, {})
  })

  test("and under slots: 'all'", async () => {
    await held(reviewSets(2), 2, 300, { slots: 'all' })
  })
})

describe('bundle, on sets with what the generators before never wrote', () => {
  // The review's generator, with three things more. A reference may land
  // on a value that the model reads as plain JSON, a schema's `default`
  // or `example`, and such a value may hold what reads as a reference or
  // as a schema. One document of the set is a description itself, of
  // 3.0 or 3.1 whatever the entry is, so that a schema resource of 3.1
  // comes into a description of 3.0, which has none. And a reference may
  // be where the model puts an operation or a response, where only
  // `slots: 'all'` reads the first.
  //
  // The first run of it found what the sets before could not: a schema
  // resource written into a 3.0 description as one, a reference that
  // landed on plain JSON written among the schemas, a part that a
  // reference had typed left where no reference types it, and under
  // `slots: 'all'` content with no type written where it gained one.
  test('the bundle resolves to what the documents resolve to', async () => {
    await held(widerSets(1), 1, 600, {})
  })

  test("and under slots: 'all'", async () => {
    await held(widerSets(2), 2, 400, { slots: 'all' })
  })
})

describe('bundle, on sets of documents of every version', () => {
  // A description and documents of other versions than its own, with
  // content in the places that the object models of the two versions
  // read differently: a schema in a member one dialect has and another
  // lacks, a component that is a reference where the other version has
  // no Reference Object, a section of components one version lacks, and
  // the 2.0 shapes of a parameter, a response and a header. References,
  // mapping values and `operationRef` values land on such places and in
  // them, and schemas there have identifiers and anchors.
  //
  // Before the repair one set in five failed under the default slots,
  // and one in twenty-four under `slots: 'all'`: a reference read where
  // the documents read data, a response that is itself a reference put
  // where 2.0 reads none, and a schema of one dialect read by another.
  test('the bundle resolves to what the documents resolve to', async () => {
    await held(versionSets(1), 1, 600, {})
  })

  test("and under slots: 'all'", async () => {
    await held(versionSets(2), 2, 400, { slots: 'all' })
  })
})

describe('bundle, on the fifth generator', () => {
  // The sets of the fourth, with what an independent review wrote into
  // them: a sibling of another dialect beside a schema's reference,
  // `$schema`, `$dynamicAnchor` and `$dynamicRef` in a schema, a
  // reference in a `not` and plain JSON in an `example` beside it, an
  // extension that holds a schema, a document that declares no
  // version, and pointers read on through references.
  test('the bundle resolves to what the documents resolve to', async () => {
    await held(fifthSets(1), 1, 600, {})
  })

  test("and under slots: 'all'", async () => {
    await held(fifthSets(2), 2, 400, { slots: 'all' })
  })
})

describe('what the check sees of a bundle', () => {
  // tools/corpus/bundle-mutate.cjs changes one map of each bundle that
  // passes, and counts what the check makes of the change. A change it
  // passes elsewhere than where resolving does not see it, in a part
  // listed as `type` or in brought content the comparison does not come
  // to is a change the check cannot tell from a right bundle: the count
  // is held to what it is.
  const { mutate, KINDS } = require(join(ROOT, 'tools', 'corpus', 'bundle-mutate.cjs'))
  const G = require(join(__dirname, 'bundle-sets'))
  const passed = async (generator: string, seed: number, slots?: string) => {
    const tally = await mutate({ O, U, G, agree, generator, seed, count: 150, slots })
    const sum = (c: string) => KINDS.reduce((n: number, k: string) => n + tally[k][c], 0)
    return { caught: sum('caught'), elsewhere: sum('elsewhere') }
  }

  test('on the fifth generator', async () => {
    const got = await passed('fifth', 710)
    assert.ok(100 <= got.caught, JSON.stringify(got))
    assert.ok(got.elsewhere <= 0, JSON.stringify(got))
  })

  test("on the fourth, under slots: 'all'", async () => {
    const got = await passed('versions', 711, 'all')
    assert.ok(90 <= got.caught, JSON.stringify(got))
    assert.ok(got.elsewhere <= 1, JSON.stringify(got))
  })
})
