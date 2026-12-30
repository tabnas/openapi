/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */
'use strict'

// tools/apidef-gate/values.cjs: how the gate writes down one output of
// apidef, and reads it back.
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

// Each row is JSON.stringify's own text of the value, so what plain JSON
// leaves out or rewrites, an undefined member or a date, is left out or
// rewritten here. A value that holds itself has no JSON, and is refused.
function write(output) {
  const rows = []
  const byText = new Map()
  const byValue = new Map()
  const rowOf = (value) => {
    if (byValue.has(value)) {
      const known = byValue.get(value)
      if (null === known) throw new TypeError('a value in the output holds itself')
      return known
    }
    byValue.set(value, null)
    let own = true
    const text = JSON.stringify(value, (_key, held) => {
      if (own) {
        own = false
        return held
      }
      return null != held && 'object' === typeof held ? [rowOf(held)] : held
    })
    if (!byText.has(text)) byText.set(text, rows.push(text) - 1)
    byValue.set(value, byText.get(text))
    return byText.get(text)
  }
  rowOf(output)
  return '[' + rows.join(',\n') + ']\n'
}

// The output a text holds. A value that has one row is one object in it.
function read(text) {
  const values = []
  const held = (v) => (Array.isArray(v) ? values[v[0]] : v)
  for (const row of JSON.parse(text)) {
    values.push(Array.isArray(row)
      ? row.map((v) => held(v))
      : Object.fromEntries(Object.entries(row).map(([k, v]) => [k, held(v)])))
  }
  return values.at(-1)
}

module.exports = { write, read }
