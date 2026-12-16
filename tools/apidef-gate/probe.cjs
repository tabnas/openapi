/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */
'use strict'

// tools/apidef-gate/probe.cjs: which copies of the `@tabnas` packages a
// built apidef really loads. It resolves `@tabnas/openapi` from apidef's
// `ts/dist`, runs apidef's exported `parse` on one OpenAPI description,
// and then reads Node's module cache: every `@tabnas` package with a file
// loaded, by real path and version. tools/apidef-gate.cjs judges which
// copy of `@tabnas/openapi` each side ought to load, and whether apidef
// loads it at all rather than only being able to find it.
//
// tools/apidef-gate.cjs runs it in a process of its own:
//
//   node probe.cjs <apidef ts/ folder> <description>
//
// It prints one JSON object.

const Fs = require('node:fs')
const Path = require('node:path')

// The package a folder is in: the nearest folder, it or one above it, with
// a package.json that names a package. Memoised by folder.
function packageOf(dir, memo) {
  const walked = []
  let found = null
  for (let at = dir; ; at = Path.dirname(at)) {
    if (memo.has(at)) {
      found = memo.get(at)
      break
    }
    walked.push(at)
    let json = null
    try {
      json = JSON.parse(Fs.readFileSync(Path.join(at, 'package.json'), 'utf8'))
    } catch {
      // No package.json, or one that does not read: not a package root.
    }
    if (json?.name) {
      found = { dir: at, name: json.name, version: json.version }
      break
    }
    if (at === Path.dirname(at)) break
  }
  for (const at of walked) memo.set(at, found)
  return found
}

async function probe(tsdir, defFile) {
  const out = { resolved: null, resolveError: null, parsed: null, parseError: null, loaded: [] }
  const dist = Path.join(tsdir, 'dist')
  try {
    out.resolved = Fs.realpathSync(
      Path.dirname(require.resolve('@tabnas/openapi/package.json', { paths: [dist] })),
    )
  } catch (err) {
    out.resolveError = String(err?.message ?? err).split('\n')[0]
  }

  try {
    const { parse } = require(Path.join(dist, 'apidef.js'))
    const def = await parse('OpenAPI', Fs.readFileSync(defFile, 'utf8'), { file: defFile })
    out.parsed = { paths: Object.keys(def?.paths ?? {}).length }
  } catch (err) {
    out.parseError = String(err?.message ?? err).split('\n')[0]
  }

  const memo = new Map()
  const roots = new Map()
  for (const file of Object.keys(require.cache)) {
    if (file === __filename) continue
    const root = packageOf(Path.dirname(file), memo)
    if (null != root && root.name.startsWith('@tabnas/')) roots.set(root.dir, root)
  }
  out.loaded = [...roots.values()].sort((a, b) =>
    a.name === b.name ? a.dir.localeCompare(b.dir) : a.name.localeCompare(b.name),
  )
  return out
}

if (require.main === module) {
  const [tsdir, defFile] = process.argv.slice(2)
  probe(tsdir, defFile).then(
    (out) => {
      process.stdout.write(JSON.stringify(out) + '\n')
      process.exit(0)
    },
    (err) => {
      console.error(err)
      process.exit(1)
    },
  )
}
