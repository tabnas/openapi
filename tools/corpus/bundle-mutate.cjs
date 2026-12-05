#!/usr/bin/env node
/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */
'use strict'

// tools/corpus/bundle-mutate.cjs: how much of a bundle the check sees.
//
// For each set of a generator that passes the check, the bundle is
// changed in one map, chosen by the seed, in one of three ways: a member
// added, a string member changed, or a member taken out. The check is
// run again on the changed bundle, and should fail it. A change it
// passes is counted by what kind it is:
//
// - not seen by resolving: the bundle resolves to the same tree with
//   the change as without it, so no comparison of resolved trees can
//   see it;
// - in a `type` part: inside a part that `left` lists as `type`, which
//   the check does not compare;
// - in brought content the comparison does not come to: inside what
//   `embedded` says was brought, where no object that the change moves
//   in the resolved tree is one the comparison compared;
// - elsewhere: the rest, where a change it passes is a hole in the
//   check, or one that an allowance of the check's lets through.
//
// Run from the repository root, after `npm run build` in ts/:
//
//   node tools/corpus/bundle-mutate.cjs --generator fifth --seed 701 --count 2000 [--slots all]
//
// It prints a line at least every 15 seconds, each change passed
// elsewhere, and a table at the end. Exit status: 0, or 2 when it could
// not run. `mutate` is the same run as a function, for the suite.

const Path = require('node:path')

const ROOT = Path.join(__dirname, '..', '..')
const NAMES = { first: 'firstSet', review: 'reviewSets', wider: 'widerSets', versions: 'versionSets', fifth: 'fifthSets' }

const isObj = (v) => null !== v && 'object' === typeof v && !Array.isArray(v)
const esc = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1')

// Every map of a tree but its root, with its pointer, in document order.
const mapsOf = (tree) => {
  const out = []
  const walk = (v, at) => {
    if (isObj(v) && '' !== at) out.push({ at, map: v })
    if (null !== v && 'object' === typeof v) for (const k of Object.keys(v)) walk(v[k], at + '/' + esc(k))
  }
  walk(tree, '')
  return out
}
const KINDS = ['add', 'change', 'remove']
const COLUMNS = ['caught', 'unseen', 'typed', 'brought', 'elsewhere']
const LABELS = {
  caught: 'caught',
  unseen: 'not seen by resolving',
  typed: "in a part listed as type",
  brought: 'in brought content the comparison does not come to',
  elsewhere: 'elsewhere',
}

// The objects of the second of two resolved trees that differ from
// what the first has in their place, member by member.
const moved = (t0, t1) => {
  const out = new Set()
  const met = new Map()
  const walk = (x, y) => {
    if (null === y || 'object' !== typeof y) return
    if (null === x || 'object' !== typeof x || Array.isArray(x) !== Array.isArray(y)) return void out.add(y)
    let m = met.get(x)
    if (undefined === m) met.set(x, (m = new Set()))
    if (m.has(y)) return
    m.add(y)
    const kx = Object.keys(x)
    const ky = Object.keys(y)
    if (kx.length !== ky.length || ky.some((k) => !Object.prototype.hasOwnProperty.call(x, k))) out.add(y)
    for (const k of ky) {
      if (!Object.prototype.hasOwnProperty.call(x, k)) continue
      const a = x[k]
      const b = y[k]
      if (null !== b && 'object' === typeof b) walk(a, b)
      else if (a !== b) out.add(y)
    }
  }
  walk(t0, t1)
  return out
}
const change = (map, kind, n) => {
  const keys = Object.keys(map)
  if ('add' === kind) return void (map['x-mutant'] = n)
  const strings = keys.filter((k) => 'string' === typeof map[k])
  if ('change' === kind && 0 < strings.length) return void (map[strings[n % strings.length]] += '-mutant')
  if ('remove' === kind && 0 < keys.length) return void delete map[keys[n % keys.length]]
  return 'none'
}

// Change one map of each bundle that passes, and count what the check
// makes of the changes. `say` gets each line the command prints.
async function mutate({ O, U, G, agree, generator, seed, count, slots, say = () => {} }) {
  const HOME = G.BASE + 'openapi.json'
  const more = 'all' === slots ? { slots: 'all' } : {}
  const stream = 'first' === generator ? undefined : G[NAMES[generator]](seed)
  const next = (i) => (undefined !== stream ? stream() : G.firstSet(seed + i))
  const tally = {}
  for (const k of KINDS) tally[k] = Object.fromEntries(COLUMNS.map((c) => [c, 0]))
  let said = Date.now()
  for (let i = 0; i < count; i++) {
    const { entry, documents } = next(i)
    const options = { retrievalUri: HOME, documents, ...more }
    const raw = () => O.parse(JSON.stringify(entry))
    let got
    try {
      got = await agree(O, U, raw(), options)
    } catch {
      continue
    }
    if (!got.ok) continue
    const maps = mapsOf(got.bundle.tree)
    if (0 === maps.length) continue
    const kind = KINDS[i % KINDS.length]
    const pick = maps[(seed * 7919 + i * 104729) % maps.length]
    const under = (at) => pick.at === at || pick.at.startsWith(at + '/')
    const typed = got.bundle.left.some((l) => 'type' === l.why && under(l.at))
    const embedded = got.bundle.embedded.some((e) => under(e.at))
    let skipped = false
    const B = {
      ...O,
      bundle: (r, o) => {
        const b = O.bundle(r, o)
        const there = mapsOf(b.tree).find((m) => m.at === pick.at)
        if (undefined === there || 'none' === change(there.map, kind, i)) skipped = true
        return b
      },
    }
    let again
    const came = new Set()
    try {
      again = await agree(B, U, raw(), options, came)
    } catch {
      continue
    }
    if (skipped) continue
    let column = 'caught'
    if (again.ok) {
      const changed = moved(got.after.tree, again.after.tree)
      if (0 === changed.size) column = 'unseen'
      else if (typed) column = 'typed'
      else if (embedded && ![...changed].some((o) => came.has(o))) column = 'brought'
      else column = 'elsewhere'
    }
    tally[kind][column]++
    if ('caught' !== column) say(`bundle-mutate: ${generator}, seed ${seed}, set ${i}: ${kind} at ${pick.at} passed, ${column}`)
    if (15000 <= Date.now() - said || i + 1 === count) {
      said = Date.now()
      say(`bundle-mutate: ${i + 1} of ${count} sets (${((100 * (i + 1)) / count).toFixed(1)}%)`)
    }
  }
  for (const k of KINDS) say(`bundle-mutate: ${k}: ${COLUMNS.map((c) => `${tally[k][c]} ${LABELS[c]}`).join(', ')}`)
  const sum = (c) => KINDS.reduce((n, k) => n + tally[k][c], 0)
  say(`bundle-mutate: all: ${COLUMNS.map((c) => `${sum(c)} ${LABELS[c]}`).join(', ')}`)
  return tally
}

module.exports = { mutate, KINDS, COLUMNS }

if (require.main === module) {
  const argv = process.argv.slice(2)
  const valueOf = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined)
  const generator = valueOf('--generator')
  const seed = Number(valueOf('--seed'))
  const count = Number(valueOf('--count'))
  const slots = valueOf('--slots')
  if (!Object.prototype.hasOwnProperty.call(NAMES, generator) || !Number.isInteger(seed) || !Number.isInteger(count) || count < 1) {
    console.error('usage: node tools/corpus/bundle-mutate.cjs --generator first|review|wider|versions|fifth --seed <n> --count <n> [--slots all]')
    process.exit(2)
  }
  const O = require(Path.join(ROOT, 'ts', 'dist', 'openapi.js'))
  const U = require(Path.join(ROOT, 'ts', 'dist', 'uri.js'))
  const G = require(Path.join(ROOT, 'ts', 'dist-test', 'bundle-sets.js'))
  const { agree } = require(Path.join(__dirname, 'bundle-agree.cjs'))
  mutate({ O, U, G, agree, generator, seed, count, slots, say: (line) => console.log(line) })
    .then(() => process.exit(0))
    .catch((e) => {
      console.error('bundle-mutate: ' + String(e && e.stack))
      process.exit(2)
    })
}
