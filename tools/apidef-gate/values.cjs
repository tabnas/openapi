/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */
'use strict'

// tools/apidef-gate/values.cjs: how the gate writes down one output of
// apidef, reads it back, and tells which values of two outputs are equal.
//
// An output shares values: a schema that two references name is one object
// in it, held twice. Plain JSON copies such a value out once for each path
// to it, and a small definition can have more paths than can be written.
// In apidef's deep-share-def.json each of 26 schemas names the next one
// twice, and the plain JSON of its output is 55 GB. Here each distinct
// value is written once.
//
// The text is a JSON list of rows, one for each distinct map or list, each
// after the ones it holds, so that the output itself is the last. In a row
// a map or a list stands as `[n]`, the number of its row, and nothing else
// in a row is a list. Two values that are the same as JSON have one row
// between them, whether or not they are one object. So two outputs have
// the same text exactly where their plain JSON is the same, and a
// comparison of the texts is a comparison of the JSON.
//
// Nothing here is recursive, since an output can nest deeper than calls can.

const { isBoxedPrimitive } = require('node:util').types

const isNested = (value) => null != value && 'object' === typeof value && !isBoxedPrimitive(value)

// JSON.stringify's own text of a map or a list, with what `stand` gives in
// the place of each map and list in it. So what JSON leaves out or rewrites,
// an undefined member or a date, is left out or rewritten here.
function textOf(value, stand) {
  let root = true
  // `value` was asked for its toJSON where the value that holds it was read.
  // What a replacer gives is not asked.
  return JSON.stringify(0, (_key, held) => {
    if (root) {
      root = false
      return value
    }
    return isNested(held) ? stand(held) : held
  })
}

// The number of the row of each map and list in `output`, which is one of
// them itself, with no toJSON of its own. `rows` has each row's number by its
// text, and two outputs numbered in the same `rows` have one number for two
// equal values.
function number(output, rows) {
  const numbers = new Map()
  const open = isNested(output) ? [output] : []
  // What each value on the way to the last of `open` holds.
  const holds = new Map()
  while (0 < open.length) {
    const value = open.at(-1)
    const held = holds.get(value)
    if (numbers.has(value)) {
      open.pop()
    } else if (held) {
      let i = 0
      const text = textOf(value, () => [numbers.get(held[i++])])
      if (!rows.has(text)) rows.set(text, rows.size)
      numbers.set(value, rows.get(text))
      holds.delete(value)
    } else {
      // What it holds is numbered before it, the first of them first, so that
      // the rows are in the order of the output.
      const first = []
      textOf(value, (v) => {
        first.push(v)
        return 0
      })
      holds.set(value, first)
      for (const v of first.toReversed()) {
        if (holds.has(v)) throw new TypeError('a value in the output holds itself')
        if (!numbers.has(v)) open.push(v)
      }
    }
  }
  return numbers
}

function write(output) {
  const rows = new Map()
  number(output, rows)
  return '[' + [...rows.keys()].join(',\n') + ']\n'
}

// The output a text holds, with the members whose key `keep` accepts. A value
// that has one row is one object in it.
function read(text, keep = () => true) {
  const values = []
  const held = (v) => (Array.isArray(v) ? values[v[0]] : v)
  for (const row of JSON.parse(text)) {
    values.push(Array.isArray(row)
      ? row.map((v) => held(v))
      : Object.fromEntries(Object.entries(row).filter(([k]) => keep(k)).map(([k, v]) => [k, held(v)])))
  }
  return values.at(-1)
}

module.exports = { number, write, read }
