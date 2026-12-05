#!/usr/bin/env node
/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */
'use strict'

// tools/corpus/bundle-mutate.cjs: how much of a bundle the check sees.
//
// For each set of a generator that passes the check, the bundle is
// changed in one map, chosen by the seed, in one of three ways: a member
// added, a string member changed, or a member taken out. The check is
// run again on the changed bundle, and should fail it. A change it
// passes is counted by where it was made: inside a part that `left`
// lists as `type`, which the check does not compare, or elsewhere,
// where a change it passes is a hole in the check, or a change that the
// bundle's meaning does not see.
//
// Run from the repository root, after `npm run build` in ts/:
//
//   node tools/corpus/bundle-mutate.cjs --generator fifth --seed 701 --count 2000 [--slots all]
//
// It prints a line at least every 15 seconds, each change passed
// elsewhere, and a table at the end. Exit status: 0, or 2 when it could
// not run.

const Path = require('node:path')

const ROOT = Path.join(__dirname, '..', '..')
const argv = process.argv.slice(2)
const valueOf = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined)
const generator = valueOf('--generator')
const seed = Number(valueOf('--seed'))
const count = Number(valueOf('--count'))
const slots = valueOf('--slots')
const NAMES = { first: 'firstSet', review: 'reviewSets', wider: 'widerSets', versions: 'versionSets', fifth: 'fifthSets' }
if (!Object.prototype.hasOwnProperty.call(NAMES, generator) || !Number.isInteger(seed) || !Number.isInteger(count) || count < 1) {
  console.error('usage: node tools/corpus/bundle-mutate.cjs --generator first|review|wider|versions|fifth --seed <n> --count <n> [--slots all]')
  process.exit(2)
}

const O = require(Path.join(ROOT, 'ts', 'dist', 'openapi.js'))
const U = require(Path.join(ROOT, 'ts', 'dist', 'uri.js'))
const G = require(Path.join(ROOT, 'ts', 'dist-test', 'bundle-sets.js'))
const { agree } = require(Path.join(__dirname, 'bundle-agree.cjs'))

const HOME = G.BASE + 'openapi.json'
const more = 'all' === slots ? { slots: 'all' } : {}
const stream = 'first' === generator ? undefined : G[NAMES[generator]](seed)
const next = (i) => (undefined !== stream ? stream() : G.firstSet(seed + i))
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
const change = (map, kind, n) => {
  const keys = Object.keys(map)
  if ('add' === kind) return void (map['x-mutant'] = n)
  const strings = keys.filter((k) => 'string' === typeof map[k])
  if ('change' === kind && 0 < strings.length) return void (map[strings[n % strings.length]] += '-mutant')
  if ('remove' === kind && 0 < keys.length) return void delete map[keys[n % keys.length]]
  return 'none'
}

;(async () => {
  const tally = {}
  for (const k of KINDS) tally[k] = { caught: 0, typed: 0, elsewhere: 0 }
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
    const typed = got.bundle.left.some((l) => 'type' === l.why && (pick.at === l.at || pick.at.startsWith(l.at + '/')))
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
    try {
      again = await agree(B, U, raw(), options)
    } catch {
      continue
    }
    if (skipped) continue
    if (!again.ok) tally[kind].caught++
    else if (typed) tally[kind].typed++
    else {
      tally[kind].elsewhere++
      console.log(`bundle-mutate: ${generator}, seed ${seed}, set ${i}: ${kind} at ${pick.at} passed`)
    }
    if (15000 <= Date.now() - said || i + 1 === count) {
      said = Date.now()
      console.log(`bundle-mutate: ${i + 1} of ${count} sets (${((100 * (i + 1)) / count).toFixed(1)}%)`)
    }
  }
  for (const k of KINDS) console.log(`bundle-mutate: ${k}: ${tally[k].caught} caught, ${tally[k].typed} passed in a part listed as type, ${tally[k].elsewhere} passed elsewhere`)
  process.exit(0)
})().catch((e) => {
  console.error('bundle-mutate: ' + String(e && e.stack))
  process.exit(2)
})
