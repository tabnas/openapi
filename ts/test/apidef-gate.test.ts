/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */

// The apidef gate's own code, on small inline values.
//
// tools/apidef-gate.cjs runs voxgig/apidef's suite on this checkout's
// build, and compares apidef's output with this checkout's build against
// its output with the published release apidef has installed. It needs a
// clone of apidef, so it is run by hand and not here. What is run here is
// the code that decides: which of apidef's test files are descriptions,
// and whether two outputs differ. If that code stopped seeing a
// difference, the gate would report a regression as identical. How an
// output is written down is part of that. It has to take a fixed number of
// steps for each distinct value, whatever the output shares and however
// deep it nests: apidef's own definitions have one whose plain JSON cannot
// be written. Which copy of this package each side runs: this checkout in
// the candidate, and in the base the release apidef has installed, never a
// link and never this checkout, or the comparison would be equal by
// construction. And the node_modules the gate gives its worktrees, which
// must leave apidef's as it was.
//
// The tool is plain JavaScript, loaded with require so that it stays
// outside the compilation, as the port-deps test loads its tool.

import { after, describe, test } from 'node:test'
import assert from 'node:assert'
import { spawnSync } from 'node:child_process'
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync,
  rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

type Difference = { at: string; candidate?: string; base?: string } | null
type Compared = {
  label: string
  bytes: { candidate: number; base: number }
  byteIdentical: boolean
  outputIdentical: boolean
  first?: Difference
  offset?: number
  errors?: { candidate: string | null; base: string | null }
  ok?: { candidate: boolean | null; base: boolean | null }
}
type Options = {
  apidef: string | null
  patch: string[]
  ref: string | null
  base: string | null
  extra: string[]
  allowFailures: number
  jobs: number
  timeout: number
  build: boolean
  keep: boolean
}
type Installed =
  | { path: string; kind: 'none' }
  | { path: string; kind: 'link'; target: string }
  | { path: string; kind: 'copy'; version: string | null; resolved: string | null; recorded: string | null }
type Copy = { dir: string; name: string; version: string }
type Probed = { probeError?: string; resolved?: string | null; loaded?: Copy[] }
type Gate = {
  readArgs(argv: string[]): Options
  isDescription(file: string): boolean
  core(text: string): any
  firstDifference(a: unknown, b: unknown): Difference
  compareOne(item: { label: string }, candidate: string, base: string): Compared
  declaredSelf(pkg: unknown): string | null
  installedSelf(modules: string): Installed
  notRelease(installed: Installed, range: string): string | null
  selfCopies(probed: Probed): Copy[]
  wrongCopy(side: string, probed: Probed, expected: string | null): string[]
  makeModules(source: string, dest: string, self: string | null): void
  removeModules(dest: string): void
}

type Values = { write(output: unknown): string; read(text: string): any }

// At runtime this file is in ts/dist-test, so the repository root is two up.
const G: Gate = require(join(__dirname, '..', '..', 'tools', 'apidef-gate.cjs'))
const V: Values = require(join(__dirname, '..', '..', 'tools', 'apidef-gate', 'values.cjs'))

// One run of apidef on one definition, as tools/apidef-gate/model.cjs writes it.
function output(change: (out: any) => void = () => {}): string {
  const out = {
    ok: true,
    steps: ['parse', 'guide', 'transformers', 'builders'],
    guide: {
      entity: { pet: { path: { '/pets/{id}': { op: { load: { method: 'get' } } } } } },
      def$: { paths: { '/pets/{id}': { get: { operationId: 'getPet' } } } },
    },
    apimodel: { main: { kit: { entity: { pet: { fields: [{ name: 'id', type: '`$STRING`' }] } } } } },
  }
  change(out)
  return V.write(out)
}

type Watch = <T extends object>(value: T) => T

// A map that holds the one under it twice, and that one the next, down to
// `leaf`: a map more for each layer, and twice the paths.
function ladder(layers: number, leaf: object, watch: Watch = (v) => v): any {
  let at: object = watch(leaf)
  for (let i = 0; i < layers; i++) at = watch({ id: i, left: at, right: at })
  return at
}

// `watch` gives a value like the one it is given, and `reads` is how many
// times the members of all such values have been read.
function counter(): { watch: Watch; reads: () => number } {
  let n = 0
  const watch: Watch = (value) => new Proxy(value, {
    ownKeys: (t) => (n++, Reflect.ownKeys(t)),
    get: (t, k, r) => ('length' === k && Array.isArray(t) && n++, Reflect.get(t, k, r)),
  })
  return { watch, reads: () => n }
}

// `leaf` under `levels` maps and lists, each of which holds the next.
function nested(levels: number, leaf: unknown): any {
  let at = leaf
  for (let i = 0; i < levels; i++) at = 0 === i % 2 ? { in: at } : [at]
  return at
}

const item = { label: 'inline' }

describe('apidef gate: which files are descriptions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'apidef-gate-'))
  const file = (name: string, text: string): string => {
    const path = join(dir, name)
    writeFileSync(path, text)
    return path
  }
  after(() => rmSync(dir, { recursive: true, force: true }))

  test('JSON is a description by its root\'s version member', () => {
    assert.strictEqual(G.isDescription(file('a.json', '{"openapi":"3.0.3","paths":{}}')), true)
    assert.strictEqual(G.isDescription(file('b.json', '{"swagger":"2.0"}')), true)
    assert.strictEqual(G.isDescription(file('c.json', '{"graphql":{},"info":{"openapi":"3.0.3"}}')), false)
    assert.strictEqual(G.isDescription(file('d.json', '["openapi"]')), false)
    assert.strictEqual(G.isDescription(file('e.json', '{"openapi":')), false)
  })

  test('YAML is a description by a version member at the start of a line', () => {
    assert.strictEqual(G.isDescription(file('a.yaml', 'openapi: 3.0.0\ninfo:\n  title: t\n')), true)
    assert.strictEqual(G.isDescription(file('b.yml', 'info:\n  title: t\n"swagger": "2.0"\n')), true)
    assert.strictEqual(G.isDescription(file('c.yaml', 'info:\n  openapi: 3.0.0\n')), false)
    assert.strictEqual(G.isDescription(file('d.yaml', 'title: the openapi: of things\n')), false)
  })

  test('any other file is not', () => {
    assert.strictEqual(G.isDescription(file('a.graphql', 'openapi: 3.0.0\n')), false)
  })
})

describe('apidef gate: comparing two outputs', () => {
  test('the same text is identical', () => {
    const c = G.compareOne(item, output(), output())
    assert.strictEqual(c.byteIdentical, true)
    assert.strictEqual(c.outputIdentical, true)
    assert.strictEqual(c.first, undefined)
    assert.deepStrictEqual(c.ok, { candidate: true, base: true })
  })

  test('a difference in the model is a difference in apidef\'s output, named by its pointer', () => {
    const c = G.compareOne(item, output((o) => { o.apimodel.main.kit.entity.pet.fields[0].type = '`$NUMBER`' }), output())
    assert.strictEqual(c.byteIdentical, false)
    assert.strictEqual(c.outputIdentical, false)
    assert.deepStrictEqual(c.first, {
      at: '/apimodel/main/kit/entity/pet/fields/0/type',
      candidate: '"`$NUMBER`"',
      base: '"`$STRING`"',
    })
  })

  test('a difference in the guide is one too, with its pointer escaped', () => {
    const c = G.compareOne(item, output((o) => { o.guide.entity.pet.path['/pets/{id}'].op.load.method = 'post' }), output())
    assert.strictEqual(c.outputIdentical, false)
    assert.strictEqual(c.first?.at, '/guide/entity/pet/path/~1pets~1{id}/op/load/method')
  })

  test('a member only one side has is a difference', () => {
    const c = G.compareOne(item, output((o) => { delete o.apimodel.main.kit.entity.pet.fields }), output())
    assert.strictEqual(c.outputIdentical, false)
    assert.strictEqual(c.first?.at, '/apimodel/main/kit/entity/pet/fields')
    assert.strictEqual(c.first?.candidate, '(absent)')
  })

  test('a member only one side has is a difference by any name, one that every object inherits included', () => {
    for (const name of ['constructor', 'toString', 'valueOf', '__proto__']) {
      const one = output((o) => { o.apimodel.main.kit.entity = JSON.parse(`{"${name}":{"id":1}}`) })
      const none = output((o) => { o.apimodel.main.kit.entity = {} })
      const at = '/apimodel/main/kit/entity/' + name
      assert.deepStrictEqual(G.compareOne(item, one, none).first, { at, candidate: '{"id":1}', base: '(absent)' })
      assert.deepStrictEqual(G.compareOne(item, none, one).first, { at, candidate: '(absent)', base: '{"id":1}' })
    }
  })

  test('the guide\'s copies of the input, under keys ending in $, are told apart from output', () => {
    const c = G.compareOne(item, output((o) => { o.guide.def$.paths['/pets/{id}'].get.operationId = 'loadPet' }), output())
    assert.strictEqual(c.byteIdentical, false)
    assert.strictEqual(c.outputIdentical, true)
    assert.strictEqual(c.first?.at, '/guide/def$/paths/~1pets~1{id}/get/operationId')
    assert.ok('number' === typeof c.offset && 0 < c.offset)
  })

  test('a run that fell short, or stopped at another step, is a difference', () => {
    assert.strictEqual(G.compareOne(item, output((o) => { o.ok = false }), output()).outputIdentical, false)
    assert.strictEqual(G.compareOne(item, output((o) => { o.steps.pop() }), output()).outputIdentical, false)
  })

  test('two runs that fail the same way compare as identical, and say that they failed', () => {
    const failed = V.write({ error: 'no servers' })
    const c = G.compareOne(item, failed, failed)
    assert.strictEqual(c.byteIdentical, true)
    assert.deepStrictEqual(c.errors, { candidate: 'no servers', base: 'no servers' })
    const one = G.compareOne(item, failed, output())
    assert.strictEqual(one.outputIdentical, false)
    assert.deepStrictEqual(one.errors, { candidate: 'no servers', base: null })
  })

  test('output that is not JSON is a difference', () => {
    const c = G.compareOne(item, '{"ok":', output())
    assert.strictEqual(c.outputIdentical, false)
    assert.strictEqual(c.first?.at, '(not JSON)')
  })

  test('sizes are in bytes', () => {
    const c = G.compareOne(item, V.write({ ok: true, guide: { name: 'é' } }), V.write({ ok: true, guide: { name: 'e' } }))
    assert.strictEqual(c.bytes.candidate, c.bytes.base + 1)
  })

  test('outputs with more paths than can be written compare all the same', () => {
    const at = (leaf: object) => output((o) => { o.apimodel.main.kit.entity.pet.res = ladder(60, leaf) })
    assert.strictEqual(G.compareOne(item, at({ type: 'string' }), at({ type: 'string' })).byteIdentical, true)
    const c = G.compareOne(item, at({ type: 'string' }), at({ type: 'number' }))
    assert.strictEqual(c.outputIdentical, false)
    assert.deepStrictEqual(c.first, {
      at: '/apimodel/main/kit/entity/pet/res' + '/left'.repeat(60) + '/type', candidate: '"string"', base: '"number"',
    })
    const inGuide = (leaf: object) => output((o) => { o.guide.def$ = ladder(60, leaf) })
    const copies = G.compareOne(item, inGuide({ type: 'string' }), inGuide({ type: 'number' }))
    assert.strictEqual(copies.byteIdentical, false)
    assert.strictEqual(copies.outputIdentical, true)
    assert.strictEqual(copies.first?.at, '/guide/def$' + '/left'.repeat(60) + '/type')
  })

  test('outputs that nest deeper than calls can compare all the same', () => {
    const at = (part: string, key: string, leaf: string) => output((o) => { o[part][key] = nested(20000, leaf) })
    for (const [part, key] of [['apimodel', 'main'], ['guide', 'entity']]) {
      assert.strictEqual(G.compareOne(item, at(part, key, 'one'), at(part, key, 'one')).byteIdentical, true)
      const c = G.compareOne(item, at(part, key, 'one'), at(part, key, 'two'))
      assert.strictEqual(c.outputIdentical, false)
      assert.deepStrictEqual(c.first, {
        at: `/${part}/${key}` + '/0/in'.repeat(10000), candidate: '"one"', base: '"two"',
      })
    }
    const copies = G.compareOne(item, at('guide', 'def$', 'one'), at('guide', 'def$', 'two'))
    assert.strictEqual(copies.outputIdentical, true)
    assert.strictEqual(copies.first?.at, '/guide/def$' + '/0/in'.repeat(10000))
  })
})

describe('apidef gate: an output, written down', () => {
  const shared = { type: 'string' }
  const samples: unknown[] = [
    {}, [], [[]], [{}, []], { a: null, b: true, c: 1.5, d: 'x', e: '', f: -3 },
    { a: [0], b: [[0]], c: { 0: 0 } }, [1, [1], [[1]]],
    { '200': { a: 1 }, default: { a: 1 }, 'a/b~c': 'é\u2028"\\' },
    JSON.parse('{"__proto__": {"x": 1}, "constructor": [{"__proto__": 2}]}'),
    { a: shared, b: [shared, shared], c: { type: 'string' } },
    ladder(8, { type: 'string' }),
  ]

  test('a row for each distinct map or list, in the output\'s order, each after those it holds', () => {
    assert.strictEqual(
      V.write({ a: [1, { b: 'x' }], c: { b: 'x' }, d: [], e: null }),
      '[{"b":"x"},\n[1,[0]],\n[],\n{"a":[1],"c":[0],"d":[2],"e":null}]\n',
    )
  })

  test('it reads back as the same JSON, in the same order', () => {
    for (const sample of samples) {
      assert.strictEqual(JSON.stringify(V.read(V.write(sample))), JSON.stringify(sample))
    }
  })

  test('two texts are the same exactly where the plain JSON is, whatever is shared', () => {
    const copies = samples.map((s) => JSON.parse(JSON.stringify(s)))
    const more = [{ a: 1, b: 2 }, { b: 2, a: 1 }, { a: '1' }, { a: 1 }, { a: [1] }, { a: { 0: 1 } }, [{ a: 1 }]]
    const all = [...samples, ...copies, ...more]
    for (const a of all) {
      for (const b of all) {
        assert.strictEqual(V.write(a) === V.write(b), JSON.stringify(a) === JSON.stringify(b),
          JSON.stringify(a) + ' and ' + JSON.stringify(b))
      }
    }
  })

  test('what plain JSON leaves out or rewrites, it leaves out or rewrites', () => {
    const odd = { a: undefined, b: () => 1, c: [undefined, () => 1], d: NaN, e: new Date(0), f: Object.create(null) }
    assert.strictEqual(JSON.stringify(V.read(V.write(odd))), JSON.stringify(odd))
    assert.notStrictEqual(V.write({ at: new Date(0) }), V.write({ at: new Date(1) }))
    // A Buffer's JSON is a new map each time, a toJSON is not asked of what
    // a toJSON gave, and a boxed value is no map.
    const twice = { toJSON: () => ({ a: 1, toJSON: () => ({ a: 2 }) }) }
    const more = { a: Buffer.from('ab'), b: twice, c: [new Number(1), new String('s'), new Boolean(false)] }
    assert.strictEqual(JSON.stringify(V.read(V.write(more))), JSON.stringify(more))
    assert.strictEqual(V.write(more), V.write(JSON.parse(JSON.stringify(more))))
  })

  test('each distinct value has one row, and is one object when it is read', () => {
    const text = V.write(ladder(60, { type: 'string' }))
    assert.strictEqual(JSON.parse(text).length, 61)
    const top = V.read(text)
    assert.strictEqual(top.left, top.right)
  })

  test('a value that nests deeper than calls can is written, and read', () => {
    const text = V.write(nested(20000, 'x'))
    assert.strictEqual(JSON.parse(text).length, 20000)
    let at = V.read(text)
    for (let i = 0; i < 10000; i++) at = at[0].in
    assert.strictEqual(at, 'x')
    assert.strictEqual(V.write(V.read(text)), text)
  })

  test('a value that holds itself is refused', () => {
    const loop: any = { a: {} }
    loop.a.b = [loop]
    assert.throws(() => V.write(loop), /holds itself/)
    const self: any[] = []
    self.push({}, self)
    assert.throws(() => V.write({ self }), /holds itself/)
  })
})

describe('apidef gate: one definition, run by model.cjs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'apidef-gate-'))
  after(() => rmSync(dir, { recursive: true, force: true }))

  // model.cjs in a process of its own, as the gate runs it, on a stand-in
  // for a built apidef whose build does what `body` says.
  function run(name: string, body: string): { code: number | null; text: string | null; last: string } {
    const at = join(dir, name)
    mkdirSync(join(at, 'ts', 'dist'), { recursive: true })
    writeFileSync(join(at, 'ts', 'dist', 'apidef.js'),
      `exports.ApiDef = { makeBuild: async () => async () => { ${body} } }`)
    writeFileSync(join(at, 'some-def.json'), '{"openapi":"3.0.3"}')
    const out = join(at, 'out.json')
    const r = spawnSync(process.execPath, [
      join(__dirname, '..', '..', 'tools', 'apidef-gate', 'model.cjs'),
      join(at, 'ts'), join(at, 'some-def.json'), out, join(at, 'scratch'),
    ], { encoding: 'utf8' })
    return {
      code: r.status,
      text: existsSync(out) ? readFileSync(out, 'utf8') : null,
      last: r.stderr.trim().split('\n').pop() ?? '',
    }
  }

  test('what apidef made is written, and nothing else of its result', () => {
    const r = run('made', 'const s = { t: 1 }; return { ok: true, steps: ["parse"], guide: { s }, apimodel: { a: s, b: s }, ctx: 1 }')
    assert.strictEqual(r.code, 0)
    assert.strictEqual(r.text, V.write({ ok: true, steps: ['parse'], guide: { s: { t: 1 } }, apimodel: { a: { t: 1 }, b: { t: 1 } } }))
  })

  test('a failure of apidef\'s is its output, by the first line of its message', () => {
    const r = run('failed', 'throw new Error("no paths\\nand more")')
    assert.strictEqual(r.code, 0)
    assert.strictEqual(r.text, V.write({ error: 'no paths' }))
  })

  test('an output that cannot be written is no failure of apidef\'s: there is no output, and the run fails', () => {
    const r = run('unwritten', 'const guide = {}; guide.at = guide; return { ok: true, steps: [], guide, apimodel: {} }')
    assert.strictEqual(r.code, 1)
    assert.strictEqual(r.text, null)
    assert.match(r.last, /holds itself/)
  })
})

describe('apidef gate: the pieces of the comparison', () => {
  test('core leaves out every key of the guide that ends in $, at any depth, and nothing else', () => {
    const value = { a: 1, b$: 2, c: [{ d$: 3, e: 4, $f: 5 }], g: { h$: { i: 6 } } }
    assert.deepStrictEqual(
      G.core(V.write({ ok: true, guide: value, apimodel: value })),
      { ok: true, guide: { a: 1, c: [{ e: 4, $f: 5 }], g: {} }, apimodel: value },
    )
    const { guide } = G.core(V.write({ guide: ladder(12, { type: 'string', def$: 1 }) }))
    assert.strictEqual(guide.left, guide.right)
  })

  test('each distinct value is read a fixed number of times, however many paths lead to it', () => {
    const written = counter()
    V.write(ladder(20, { type: 'string' }, written.watch))
    assert.ok(written.reads() <= 2 * 21, `${written.reads()} reads of 21 values to write them`)

    const equal = counter()
    const at = (leaf: object, watch: Watch) => ladder(20, leaf, watch)
    assert.strictEqual(G.firstDifference(at({ type: 'string' }, equal.watch), at({ type: 'string' }, equal.watch)), null)
    assert.ok(equal.reads() <= 2 * 42, `${equal.reads()} reads of 42 values to find them equal`)

    const other = counter()
    const d = G.firstDifference(at({ type: 'string' }, other.watch), at({ type: 'number' }, other.watch))
    assert.strictEqual(d?.at, '/left'.repeat(20) + '/type')
    assert.ok(other.reads() <= 3 * 42, `${other.reads()} reads of 42 values to find where they part`)
  })

  test('equal values are not compared pair by pair', () => {
    // 40 equal maps in each layer, each with two of the next, not the same two on both sides.
    const { watch, reads } = counter()
    const side = (step: number) => {
      let layer: object[] = Array.from({ length: 40 }, () => watch({ type: 'string' }))
      for (let i = 0; i < 8; i++) {
        const under = layer
        layer = under.map((_, j) => watch({ left: under[(j * step + 1) % 40], right: under[(j * step + 4) % 40] }))
      }
      return watch(layer)
    }
    assert.strictEqual(G.firstDifference(side(2), side(3)), null)
    assert.ok(reads() <= 2 * 722, `${reads()} reads of 722 values`)
  })

  test('a value found equal to one value is not taken as equal to another', () => {
    const one = { type: 'string' }
    const two = { x: { type: 'string' }, y: { type: 'number' } }
    assert.strictEqual(G.firstDifference({ x: one, y: one }, two)?.at, '/y/type')
    assert.strictEqual(G.firstDifference(two, { x: one, y: one })?.at, '/y/type')
  })

  test('what a difference shows is the start of the value\'s JSON, and no more of it is read', () => {
    const deep = ladder(12, { type: 'string' })
    let lists: unknown[] = []
    for (let i = 1; i < 120; i++) lists = [lists]
    for (const value of [deep, [deep, deep], lists, 'x'.repeat(200), { a: 1 }, Array(300).fill(0)]) {
      const d = G.firstDifference({ at: value }, {})
      assert.strictEqual(d?.candidate, JSON.stringify(value).slice(0, 100))
      assert.strictEqual(d?.base, '(absent)')
    }
    // 8,191 paths lead to its 13 values.
    const { watch, reads } = counter()
    assert.strictEqual(G.firstDifference({}, { at: ladder(12, {}, watch) })?.base?.length, 100)
    assert.ok(reads() <= 2 * 13 + 100, `${reads()} reads`)
  })

  test('the first difference is null for equal values, in any type', () => {
    assert.strictEqual(G.firstDifference({ a: [1, { b: null }] }, { a: [1, { b: null }] }), null)
    assert.strictEqual(G.firstDifference('x', 'x'), null)
  })

  test('the first difference sees a type, a length and an order of members', () => {
    assert.deepStrictEqual(G.firstDifference({ a: [1] }, { a: { 0: 1 } }), { at: '/a', candidate: '[1]', base: '{"0":1}' })
    assert.strictEqual(G.firstDifference({ a: [1, 2] }, { a: [1] })?.at, '/a/1')
    assert.strictEqual(G.firstDifference({ a: null }, { a: {} })?.at, '/a')
    const order = G.firstDifference({ m: { a: 1, b: 2 } }, { m: { b: 2, a: 1 } })
    assert.deepStrictEqual(order, { at: '/m', candidate: 'keys a,b', base: 'keys b,a' })
    assert.notStrictEqual(G.firstDifference({ a: 1, 'a\0a': 1 }, { 'a\0a': 1, a: 1 }), null)
  })
})

describe('apidef gate: its arguments', () => {
  test('the run this repository documents reads as written', () => {
    const o = G.readArgs([
      '../apidef', '--patch', 'docs/x.diff', '--patch', 'docs/y.diff', '--allow-failures', '1',
      '--extra', 'a.json', 'b.yaml', '--no-build', '--jobs', '2', '--timeout', '60',
    ])
    assert.strictEqual(o.apidef, resolve('../apidef'))
    // Each --patch is one diff, applied in the order given.
    assert.deepStrictEqual(o.patch, [resolve('docs/x.diff'), resolve('docs/y.diff')])
    assert.strictEqual(o.allowFailures, 1)
    assert.deepStrictEqual(o.extra, [resolve('a.json'), resolve('b.yaml')])
    assert.strictEqual(o.build, false)
    assert.strictEqual(o.jobs, 2)
    assert.strictEqual(o.timeout, 60)
  })

  test('nothing is allowed to fail, and this checkout is built, unless the run says so', () => {
    const o = G.readArgs(['../apidef'])
    assert.strictEqual(o.allowFailures, 0)
    assert.strictEqual(o.build, true)
    assert.deepStrictEqual(o.patch, [])
    assert.deepStrictEqual(o.extra, [])
    assert.strictEqual(o.keep, false)
  })

  test('the base is the candidate\'s commit unless --base names another', () => {
    assert.strictEqual(G.readArgs(['../apidef']).base, null)
    assert.strictEqual(G.readArgs(['../apidef']).ref, null)
    assert.strictEqual(G.readArgs(['../apidef', '--base', 'ae09717']).base, 'ae09717')
  })
})

describe('apidef gate: which copy of this package each side runs', () => {
  const own = '/work/openapi/ts'
  const release = '/work/apidef/ts/node_modules/@tabnas/openapi'
  const copy = (dir: string, version: string): Copy => ({ dir, name: '@tabnas/openapi', version })
  const parser: Copy = { dir: '/work/apidef/ts/node_modules/@tabnas/parser', name: '@tabnas/parser', version: '0.12.20' }

  test('the range is read from whichever table of the manifest names this package', () => {
    assert.strictEqual(G.declaredSelf({ peerDependencies: { '@tabnas/openapi': '>=0.1.1' } }), '>=0.1.1')
    assert.strictEqual(G.declaredSelf({ dependencies: { '@tabnas/openapi': '0.1.1' } }), '0.1.1')
    assert.strictEqual(G.declaredSelf({ devDependencies: { '@tabnas/openapi': '*' } }), '*')
    // apidef before its import of this package.
    assert.strictEqual(G.declaredSelf({ peerDependencies: { '@tabnas/jsonic': '>=0.6.0', '@tabnas/yaml': '>=0.5.15' } }), null)
    assert.strictEqual(G.declaredSelf({}), null)
  })

  const fetched = 'https://registry.npmjs.org/@tabnas/openapi/-/openapi-0.1.1.tgz'

  test('an installed copy from the registry, in the range, is a release', () => {
    const it = { path: release, kind: 'copy', version: '0.1.1', resolved: fetched, recorded: '0.1.1' } as const
    assert.strictEqual(G.notRelease(it, '>=0.1.1'), null)
    // A range the gate cannot read is not held against it.
    assert.strictEqual(G.notRelease(it, '^0.1.0 || ^0.2.0'), null)
    // Nor is one it can read in part: a comparator that fails does not
    // stand in for the part it cannot read, which npm may satisfy.
    assert.strictEqual(G.notRelease(it, '>=0.1.2 || >=0.1.1'), null)
    // To npm a partial version is a range of its own, 0.1 being 0.1.x, so
    // it reads as zeros only after >= and <.
    assert.strictEqual(G.notRelease(it, '0.1'), null)
    assert.strictEqual(G.notRelease(it, '=0.1'), null)
    assert.strictEqual(G.notRelease(it, '<=0.1'), null)
    assert.strictEqual(G.notRelease(it, '>=0.1 <0.2'), null)
  })

  test('nothing installed, a link, or a copy that is no release, is refused and named', () => {
    const none = G.notRelease({ path: release, kind: 'none' }, '>=0.1.1')
    assert.match(String(none), /no @tabnas\/openapi installed: nothing is at .*openapi/)
    // A link may lead to a checkout, this one among them.
    const link = G.notRelease({ path: release, kind: 'link', target: own }, '>=0.1.1')
    assert.match(String(link), /is a link to \/work\/openapi\/ts, not an installed release/)
    const bare = G.notRelease({ path: release, kind: 'copy', version: null, resolved: null, recorded: null }, '>=0.1.1')
    assert.match(String(bare), /no package\.json for it/)
    const packed = G.notRelease({ path: release, kind: 'copy', version: '0.1.2', resolved: 'file:../../openapi/ts/tabnas-openapi-0.1.2.tgz', recorded: '0.1.2' }, '>=0.1.1')
    assert.match(String(packed), /installed from file:.*, not from a registry/)
    // A copy that npm has no record of may be anything, this checkout copied by hand among them.
    const unrecorded = G.notRelease({ path: release, kind: 'copy', version: '0.1.2', resolved: null, recorded: null }, '>=0.1.1')
    assert.match(String(unrecorded), /does not say where apidef's @tabnas\/openapi 0\.1\.2 came from/)
    // So may one put over the copy npm installed.
    const over = G.notRelease({ path: release, kind: 'copy', version: '0.1.2', resolved: fetched, recorded: '0.1.1' }, '>=0.1.1')
    assert.match(String(over), /is 0\.1\.2, where npm's record says it installed 0\.1\.1/)
    const old = G.notRelease({ path: release, kind: 'copy', version: '0.1.1', resolved: fetched, recorded: '0.1.1' }, '>=0.1.2')
    assert.match(String(old), /0\.1\.1 installed, outside the range >=0\.1\.2/)
    const below = G.notRelease({ path: release, kind: 'copy', version: '0.1.1', resolved: fetched, recorded: '0.1.1' }, '>=0.2')
    assert.match(String(below), /0\.1\.1 installed, outside the range >=0\.2/)
    const above = G.notRelease({ path: release, kind: 'copy', version: '0.2.0', resolved: fetched, recorded: '0.2.0' }, '>=0.1 <0.2')
    assert.match(String(above), /0\.2\.0 installed, outside the range >=0\.1 <0\.2/)
  })

  test('each side is held to its own copy, and to loading no other', () => {
    assert.deepStrictEqual(G.wrongCopy('candidate', { resolved: own, loaded: [copy(own, '0.1.2'), parser] }, own), [])
    assert.deepStrictEqual(G.wrongCopy('base', { resolved: release, loaded: [parser, copy(release, '0.1.1')] }, release), [])
    assert.deepStrictEqual(G.selfCopies({ loaded: [parser, copy(release, '0.1.1')] }), [copy(release, '0.1.1')])
    const two = G.wrongCopy('candidate', { resolved: own, loaded: [copy(own, '0.1.2'), copy(release, '0.1.1')] }, own)
    assert.deepStrictEqual(two, [`the candidate loaded @tabnas/openapi 0.1.1 from ${release}, not from ${own}`])
    assert.deepStrictEqual(G.wrongCopy('candidate', { probeError: 'exit 1' }, own), ['the probe of the candidate failed: exit 1'])
  })

  test('a base that falls back to this checkout fails', () => {
    const fell = G.wrongCopy('base', { resolved: own, loaded: [copy(own, '0.1.2')] }, release)
    assert.deepStrictEqual(fell, [
      `the base resolves @tabnas/openapi to ${own}, not to ${release}`,
      `the base loaded @tabnas/openapi 0.1.2 from ${own}, not from ${release}`,
    ])
  })

  test('a base before the import finds and loads no copy at all', () => {
    assert.deepStrictEqual(G.wrongCopy('base', { resolved: null, loaded: [parser] }, null), [])
    assert.deepStrictEqual(G.wrongCopy('base', { resolved: own, loaded: [copy(own, '0.1.2')] }, null), [
      `the base resolves @tabnas/openapi to ${own}, where it ought to find none`,
      `the base loaded @tabnas/openapi 0.1.2 from ${own}, where it ought to load none`,
    ])
  })

  test('a candidate that resolves another copy, or none, fails', () => {
    assert.deepStrictEqual(G.wrongCopy('candidate', { resolved: release, loaded: [] }, own), [
      `the candidate resolves @tabnas/openapi to ${release}, not to ${own}`,
    ])
    assert.deepStrictEqual(G.wrongCopy('candidate', { resolved: null, loaded: [] }, own), [
      `the candidate resolves @tabnas/openapi to nothing, not to ${own}`,
    ])
  })
})

describe('apidef gate: the node_modules of its worktrees', () => {
  const dir = mkdtempSync(join(tmpdir(), 'apidef-gate-modules-'))
  after(() => rmSync(dir, { recursive: true, force: true }))

  // apidef's own node_modules, as `npm ci` leaves it now that apidef
  // declares this package: an installed copy of it beside other packages,
  // and npm's record of where each came from.
  function apidefModules(name: string, openapi: 'copy' | 'none' | 'link' = 'copy', lock = '{}', pkg?: string): string {
    const modules = join(dir, name, 'node_modules')
    mkdirSync(join(modules, '@tabnas', 'parser'), { recursive: true })
    writeFileSync(join(modules, '@tabnas', 'parser', 'package.json'), '{"name":"@tabnas/parser","version":"0.12.22"}')
    mkdirSync(join(modules, 'aontu'), { recursive: true })
    writeFileSync(join(modules, 'aontu', 'package.json'), '{"name":"aontu","version":"0.76.3"}')
    mkdirSync(join(modules, '.bin'), { recursive: true })
    writeFileSync(join(modules, '.package-lock.json'), lock)
    if ('copy' === openapi) {
      mkdirSync(join(modules, '@tabnas', 'openapi', 'dist'), { recursive: true })
      writeFileSync(join(modules, '@tabnas', 'openapi', 'package.json'), pkg ?? '{"name":"@tabnas/openapi","version":"0.1.1"}')
      writeFileSync(join(modules, '@tabnas', 'openapi', 'dist', 'openapi.js'), 'installed')
    } else if ('link' === openapi) {
      symlinkSync(join(dir, 'elsewhere'), join(modules, '@tabnas', 'openapi'), 'dir')
    }
    return modules
  }

  // Every path under a folder, with what it is, without following a link.
  function tree(root: string): string[] {
    const out: string[] = []
    const walk = (at: string, rel: string) => {
      for (const name of readdirSync(at).sort()) {
        const p = join(at, name)
        const st = lstatSync(p)
        const r = rel + '/' + name
        if (st.isSymbolicLink()) out.push(r + ' -> ' + readlinkSync(p))
        else if (st.isDirectory()) {
          out.push(r + '/')
          walk(p, r)
        } else out.push(r + ' ' + readFileSync(p, 'utf8'))
      }
    }
    walk(root, '')
    return out
  }

  test('in the candidate\'s, this package is this checkout, and every other entry is apidef\'s own', () => {
    const modules = apidefModules('a')
    const ts = join(dir, 'checkout-ts')
    mkdirSync(ts)
    const dest = join(dir, 'a-work', 'modules')
    const before = tree(modules)
    G.makeModules(modules, dest, ts)
    assert.strictEqual(realpathSync(join(dest, '@tabnas', 'openapi')), realpathSync(ts))
    assert.strictEqual(realpathSync(join(dest, '@tabnas', 'parser')), realpathSync(join(modules, '@tabnas', 'parser')))
    for (const name of ['aontu', '.bin', '.package-lock.json']) {
      assert.ok(lstatSync(join(dest, name)).isSymbolicLink(), name)
      assert.strictEqual(realpathSync(join(dest, name)), realpathSync(join(modules, name)))
    }
    // The scope is a folder of the gate's own, so that apidef's is not written.
    assert.ok(lstatSync(join(dest, '@tabnas')).isDirectory())
    assert.ok(!lstatSync(join(dest, '@tabnas')).isSymbolicLink())
    assert.deepStrictEqual(readdirSync(dest).sort(), ['.bin', '.package-lock.json', '@tabnas', 'aontu'])
    assert.deepStrictEqual(tree(modules), before)
  })

  test('taking them away leaves apidef\'s node_modules, and its installed copy, as they were', () => {
    const modules = apidefModules('b')
    const ts = join(dir, 'checkout-ts-b')
    mkdirSync(ts)
    writeFileSync(join(ts, 'kept'), 'this checkout')
    const work = join(dir, 'b-work')
    const dest = join(work, 'modules')
    const before = tree(modules)
    G.makeModules(modules, dest, ts)
    G.removeModules(dest)
    assert.deepStrictEqual(readdirSync(join(dest, '@tabnas')), [])
    assert.deepStrictEqual(readdirSync(dest), ['@tabnas'])
    rmSync(work, { recursive: true, force: true })
    assert.deepStrictEqual(tree(modules), before)
    assert.strictEqual(readFileSync(join(modules, '@tabnas', 'openapi', 'dist', 'openapi.js'), 'utf8'), 'installed')
    assert.strictEqual(readFileSync(join(ts, 'kept'), 'utf8'), 'this checkout')
  })

  test('apidef may have no copy of this package, or a link an earlier gate made', () => {
    for (const kind of ['none', 'link'] as const) {
      const modules = apidefModules('c-' + kind, kind)
      const ts = join(dir, 'checkout-ts-c-' + kind)
      mkdirSync(ts)
      const dest = join(dir, 'c-' + kind + '-work', 'modules')
      G.makeModules(modules, dest, ts)
      assert.strictEqual(realpathSync(join(dest, '@tabnas', 'openapi')), realpathSync(ts), kind)
    }
  })

  test('in the base\'s, this package is the copy apidef installed', () => {
    const modules = apidefModules('g')
    const before = tree(modules)
    const dest = join(dir, 'g-work', 'modules', 'base')
    G.makeModules(modules, dest, join(modules, '@tabnas', 'openapi'))
    assert.strictEqual(realpathSync(join(dest, '@tabnas', 'openapi')), realpathSync(join(modules, '@tabnas', 'openapi')))
    assert.strictEqual(readFileSync(join(dest, '@tabnas', 'openapi', 'dist', 'openapi.js'), 'utf8'), 'installed')
    assert.strictEqual(realpathSync(join(dest, '@tabnas', 'parser')), realpathSync(join(modules, '@tabnas', 'parser')))
    G.removeModules(dest)
    assert.deepStrictEqual(tree(modules), before)
  })

  test('in the base\'s, before apidef\'s import, there is no copy of this package at all', () => {
    const modules = apidefModules('h')
    const dest = join(dir, 'h-work', 'modules', 'base')
    G.makeModules(modules, dest, null)
    assert.deepStrictEqual(readdirSync(join(dest, '@tabnas')), ['parser'])
    assert.ok(!existsSync(join(dest, '@tabnas', 'openapi')))
    assert.ok(existsSync(join(modules, '@tabnas', 'openapi', 'package.json')))
  })

  test('what apidef has installed is read, and named', () => {
    assert.deepStrictEqual(G.installedSelf(apidefModules('d')), {
      path: join(dir, 'd', 'node_modules', '@tabnas', 'openapi'), kind: 'copy', version: '0.1.1', resolved: null, recorded: null,
    })
    assert.strictEqual(G.installedSelf(apidefModules('e', 'none')).kind, 'none')
    const link = G.installedSelf(apidefModules('f', 'link'))
    assert.strictEqual(link.kind, 'link')
    assert.strictEqual('link' === link.kind && link.target, join(dir, 'elsewhere'))
    assert.ok(existsSync(join(dir, 'd', 'node_modules', '@tabnas', 'openapi', 'package.json')))
  })

  test('where npm recorded that the copy came from is read with it', () => {
    const url = 'https://registry.npmjs.org/@tabnas/openapi/-/openapi-0.1.1.tgz'
    const lock = JSON.stringify({ packages: { 'node_modules/@tabnas/openapi': { version: '0.1.1', resolved: url } } })
    const it = G.installedSelf(apidefModules('i', 'copy', lock))
    assert.deepStrictEqual(it, {
      path: join(dir, 'i', 'node_modules', '@tabnas', 'openapi'), kind: 'copy', version: '0.1.1', resolved: url, recorded: '0.1.1',
    })
    assert.strictEqual(G.notRelease(it, '>=0.1.1'), null)
    // The record is npm's, of the copy it installed, and another put over it is not that copy.
    const over = G.installedSelf(apidefModules('k', 'copy', lock, '{"name":"@tabnas/openapi","version":"0.1.2"}'))
    assert.strictEqual('copy' === over.kind && over.recorded, '0.1.1')
    assert.match(String(G.notRelease(over, '>=0.1.1')), /is 0\.1\.2, where npm's record says it installed 0\.1\.1/)
    // Without the record, nothing shows where the copy came from.
    assert.match(String(G.notRelease(G.installedSelf(apidefModules('d2')), '>=0.1.1')), /does not say where/)
  })

  test('a folder whose package.json names another package has no version of this one', () => {
    const it = G.installedSelf(apidefModules('j', 'copy', '{}', '{"name":"@tabnas/other","version":"0.1.1"}'))
    assert.strictEqual('copy' === it.kind && it.version, null)
    assert.match(String(G.notRelease(it, '>=0.1.1')), /no package\.json for it/)
  })
})
