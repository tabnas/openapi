#!/usr/bin/env node
/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */
'use strict'

// tools/corpus/bundle-sets.cjs: many sets of one generator, each held to
// the check of a bundle.
//
// The suite holds a few hundred sets of each generator of
// ts/test/bundle-sets.ts to tools/corpus/bundle-agree.cjs. A change to
// `bundle` is run on far more, under a seed that has not been run, and
// this is that run. A set passes as the suite's `held` has it: the
// bundle resolves to what its documents resolve to, with what it could
// not keep in its reports, or is refused for a bound with its code; and
// it is its own bundle unless it lists a part under `type`.
//
// Run from the repository root, after `npm run build` in ts/:
//
//   node tools/corpus/bundle-sets.cjs --generator wider --seed 21 --count 100000
//   node tools/corpus/bundle-sets.cjs --generator versions --seed 22 --count 100000 --slots all
//   node tools/corpus/bundle-sets.cjs --generator fifth --seed 23 --count 100000
//   node tools/corpus/bundle-sets.cjs --generator first --seed 200001 --count 100000
//
// `first` takes one set from each seed, from `--seed` on, and under
// `--slots all` adds the references in an extension that the suite adds.
// The others take `--count` sets from the stream of one seed. It prints
// a line at least every 15 seconds, and each set that fails, as its
// seed and its number in the stream; `--stop` ends the run at the first.
// Exit status: 0 when every set passes, 1 when one fails, 2 when it
// could not run.

const Path = require('node:path')

const ROOT = Path.join(__dirname, '..', '..')
const argv = process.argv.slice(2)
const valueOf = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined)
const generator = valueOf('--generator')
const seed = Number(valueOf('--seed'))
const count = Number(valueOf('--count'))
const slots = valueOf('--slots')
const stop = argv.includes('--stop')
const NAMES = { first: 'firstSet', review: 'reviewSets', wider: 'widerSets', versions: 'versionSets', fifth: 'fifthSets' }
if (!Object.prototype.hasOwnProperty.call(NAMES, generator) || !Number.isInteger(seed) || !Number.isInteger(count) || count < 1) {
  console.error('usage: node tools/corpus/bundle-sets.cjs --generator first|review|wider|versions|fifth --seed <n> --count <n> [--slots all] [--stop]')
  process.exit(2)
}

const O = require(Path.join(ROOT, 'ts', 'dist', 'openapi.js'))
const U = require(Path.join(ROOT, 'ts', 'dist', 'uri.js'))
const G = require(Path.join(ROOT, 'ts', 'dist-test', 'bundle-sets.js'))
const { agree } = require(Path.join(__dirname, 'bundle-agree.cjs'))

const HOME = G.BASE + 'openapi.json'
const more = 'all' === slots ? { slots: 'all' } : {}
const stream = 'first' === generator ? undefined : G[NAMES[generator]](seed)
const next = (i) => {
  if (undefined !== stream) return stream()
  const set = G.firstSet(seed + i)
  if ('all' === slots) set.entry['x-data'] = { one: { $ref: 'a.json#/schemas/S0' }, two: { $ref: 'a.json#/schemas/S0' }, three: { $ref: '#/x-data/one' } }
  return set
}
const name = (i) => ('first' === generator ? `seed ${seed + i}` : `seed ${seed}, set ${i}`)

;(async () => {
  let failed = 0
  let refused = 0
  let typed = 0
  let said = Date.now()
  const started = Date.now()
  for (let i = 0; i < count; i++) {
    const { entry, documents } = next(i)
    const options = { retrievalUri: HOME, documents, ...more }
    let why
    try {
      const got = await agree(O, U, O.parse(JSON.stringify(entry)), options)
      if (!got.ok) why = got.why.slice(0, 3).join('; ')
      else if (got.bundle.left.some((l) => 'type' === l.why)) typed++
      else {
        const again = O.bundle(got.bundle.tree, { retrievalUri: HOME, ...more })
        if (JSON.stringify(again.tree) !== JSON.stringify(got.bundle.tree) || 0 < again.embedded.length) why = 'bundled again, it is not itself'
      }
    } catch (e) {
      if (e instanceof O.ResolveError && ['openapi_depth', 'openapi_work'].includes(e.code)) refused++
      else why = 'threw: ' + String(e && e.stack).split('\n').slice(0, 3).join(' ')
    }
    if (undefined !== why) {
      failed++
      console.log(`bundle-sets: ${generator}, ${name(i)}: ${why}`)
      if (stop) break
    }
    if (15000 <= Date.now() - said || i + 1 === count) {
      said = Date.now()
      const s = Math.round((Date.now() - started) / 1000)
      console.log(`bundle-sets: ${generator} seed ${seed}${slots ? ' slots ' + slots : ''}: ${i + 1} of ${count} sets (${((100 * (i + 1)) / count).toFixed(1)}%), ${failed} failed, ${refused} refused for a bound, ${typed} with a type row, ${s}s`)
    }
  }
  process.exit(0 === failed ? 0 : 1)
})().catch((e) => {
  console.error('bundle-sets: ' + String(e && e.stack))
  process.exit(2)
})
