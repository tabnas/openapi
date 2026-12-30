#!/usr/bin/env node
/* Copyright (c) 2026 Richard Rodger and other contributors, MIT License */
'use strict'

// tools/apidef-gate.cjs: the apidef gate. It shows, from this checkout,
// what a change here does to apidef: it runs apidef's TypeScript test
// suite against this checkout's build, and compares apidef's guide and
// model on a set of definitions, made with this checkout's build, with
// those apidef makes with the published release of this package that its
// checkout has installed.
//
// Run from the repository root, under the Node version `engines` in
// ts/package.json names:
//
//   node tools/apidef-gate.cjs ../apidef
//   node tools/apidef-gate.cjs ../apidef --patch <a diff to apidef>
//
// The apidef checkout must have its dependencies installed (`npm ci` in
// its ts/), the release of `@tabnas/openapi` among them as a copy, not a
// link. The gate writes nothing in that checkout but its worktrees:
// neither a tracked file nor anything in its `node_modules`. It works in
// temporary git worktrees of it, and removes them at the end. Each has a
// `node_modules` of the gate's own, in the work folder: a link to each
// package the checkout has installed, but for `@tabnas/openapi`, which is
// a link to this checkout's ts/ in the candidate's, and to the installed
// copy in the base's.
//
// A base whose ts/package.json does not name `@tabnas/openapi` predates
// apidef's import of it. Its `node_modules` has no `@tabnas/openapi`,
// none need be installed, and the comparison is with apidef's own
// resolver, not with a release.
//
// Steps:
//
// 1. Its ground: the Node version, the apidef checkout, its commit,
//    branch and tree, its dependencies, the two commits, and which copy
//    of `@tabnas/openapi` each side is to load.
// 2. `npm run build` in this checkout's ts/, unless --no-build.
// 3. The candidate: a worktree of apidef at its current commit (or
//    --ref), with --patch applied if given. The base: a second worktree,
//    at the candidate's commit unpatched, or at --base. Each is built with
//    apidef's own TypeScript.
// 4. Which copies are tested: the real path each side resolves
//    `@tabnas/openapi` to, which must be this checkout's ts/ for the
//    candidate, and the installed copy for the base, or nothing where the
//    base predates the import; and every `@tabnas` package each side
//    loads, with its version.
// 5. apidef's suite in the candidate: the `node --test` run its
//    `npm test` ends with. The comment gate, the dependency gate and the
//    dependency gate's own suite, which its `npm test` runs first, are
//    left out: they judge apidef's source and committed manifests, not
//    what apidef does with this package, and a diff given with --patch
//    is not committed, so the dependency gate could not see it anyway.
// 6. apidef's guide and model, candidate against base, for every OpenAPI
//    description in apidef's ts/test/def/, this repository's
//    test/petstore/ pair and each --extra file: byte for byte, and again
//    with the guide's `$`-suffixed copies of the input left out. An output
//    is written with each distinct value in it once, and compared in as
//    many steps (apidef-gate/values.cjs), since what references share can
//    be more than plain JSON can write out.
//
// Options:
//
//   --patch <diff>        apply this diff to the candidate; given again, a
//                         further diff, applied after the one before
//   --ref <commit>        the candidate's commit (default: the checkout's HEAD)
//   --base <commit>       the base's commit, without --patch (default: the candidate's)
//   --extra <file>...     further descriptions to compare (until the next option)
//   --allow-failures <n>  the number of failing tests accepted (default 0)
//   --jobs <n>            definitions run at a time (default: CPUs less one, at most 4)
//   --timeout <seconds>   the limit for one definition on one side (default 300)
//   --no-build            do not build this checkout first
//   --work <dir>          where the worktrees go (default: a new temporary folder)
//   --keep                keep the worktrees and outputs
//   --report <file>       also write the summary as one JSON object
//
// Exit status: 0 when no test fails beyond --allow-failures, every
// definition compared is byte-identical in apidef's output, the candidate
// loads this checkout's package, and the base the installed release, or
// none before apidef's import; 1 when any of those fails; 2 when the gate
// cannot run (a usage error, or ground it does not stand on, such as a
// base that names `@tabnas/openapi` where the checkout has no release of
// it installed); 3 when everything else holds but apidef at the
// candidate's commit does not import `@tabnas/openapi` at all, so the run
// proves nothing about this package.
//
// What it cannot see: it tests apidef's TypeScript suite and output, and
// nothing else apidef has, and runs the suite in the candidate only. The
// candidate runs whatever this checkout's ts/dist holds when it runs,
// reached through a link, with its dependencies as this checkout installed
// them, not the package as the registry would install it. The base runs
// the installed copy as it is on disk, with apidef's dependencies: the
// gate holds it to npm's record of where it came from and at which
// version, and does not check its files against the registry. So a
// difference may come of a dependency
// the two sides load at another version, which step 4 lists, as well as
// of this checkout's source. The comparison covers the definitions it is
// given, and two runs that fail in the same way compare as identical.

const Fs = require('node:fs')
const Os = require('node:os')
const Path = require('node:path')
const Child = require('node:child_process')
const { read } = require('./apidef-gate/values.cjs')

const ROOT = Path.join(__dirname, '..')
const TS = Path.join(ROOT, 'ts')
const HELPERS = Path.join(__dirname, 'apidef-gate')
const SUITE_GLOB = 'dist-test/**/*.test.js'
const SUITE_SCRIPT = 'node --enable-source-maps --test "dist-test/**/*.test.js"'
const HEARTBEAT_MS = 20000
const SELF = '@tabnas/openapi'

// ---- output, with a heartbeat ----

const started = Date.now()
let lastPrint = Date.now()
let status = () => 'starting'

const shown = (p) => (p.startsWith(ROOT + Path.sep) ? Path.relative(ROOT, p) : p)
const secs = (ms) => (ms / 1000).toFixed(1) + 's'
const pct = (n, total) => (0 < total ? Math.floor((100 * n) / total) + '%' : 'percentage unknown')

function log(line = '') {
  console.log(line)
  lastPrint = Date.now()
}

const heartbeat = setInterval(() => {
  if (HEARTBEAT_MS <= Date.now() - lastPrint) {
    log(`  ... ${status()}, ${secs(Date.now() - started)} in all`)
  }
}, 2000)
heartbeat.unref()

// ---- arguments ----

function usage(msg) {
  if (msg) console.error('apidef-gate: ' + msg)
  console.error('usage: node tools/apidef-gate.cjs <apidef checkout> [--patch <diff>]... [--ref <commit>]')
  console.error('         [--base <commit>] [--extra <file>...] [--allow-failures <n>] [--jobs <n>]')
  console.error('         [--timeout <seconds>] [--no-build] [--work <dir>] [--keep] [--report <file>]')
  process.exit(2)
}

function readArgs(argv) {
  const opts = {
    apidef: null, patch: [], ref: null, base: null, extra: [], allowFailures: 0,
    jobs: Math.max(1, Math.min(4, (Os.availableParallelism?.() ?? Os.cpus().length) - 1)),
    timeout: 300, build: true, work: null, keep: false, report: null,
  }
  const value = (i, name) => {
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) usage(`${name} needs a value`)
    return argv[i + 1]
  }
  const count = (text, name) => {
    if (!/^\d+$/.test(text)) usage(`${name} needs a whole number, not ${JSON.stringify(text)}`)
    return Number(text)
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if ('--patch' === a) opts.patch.push(Path.resolve(value(i++, a)))
    else if ('--ref' === a) opts.ref = value(i++, a)
    else if ('--base' === a) opts.base = value(i++, a)
    else if ('--allow-failures' === a) opts.allowFailures = count(value(i++, a), a)
    else if ('--jobs' === a) opts.jobs = Math.max(1, count(value(i++, a), a))
    else if ('--timeout' === a) opts.timeout = Math.max(1, count(value(i++, a), a))
    else if ('--work' === a) opts.work = Path.resolve(value(i++, a))
    else if ('--report' === a) opts.report = Path.resolve(value(i++, a))
    else if ('--no-build' === a) opts.build = false
    else if ('--keep' === a) opts.keep = true
    else if ('--extra' === a) {
      value(i, a)
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts.extra.push(Path.resolve(argv[++i]))
    } else if ('--help' === a || '-h' === a) usage()
    else if (a.startsWith('--')) usage(`unknown option ${a}`)
    else if (null == opts.apidef) opts.apidef = Path.resolve(a)
    else usage(`unexpected argument ${a}`)
  }
  if (null == opts.apidef) usage('name the apidef checkout')
  if (0 < opts.patch.length && opts.base) usage('--base is for runs without --patch; with --patch the base is the candidate\'s commit, unpatched')
  return opts
}

// ---- processes ----

const children = new Set()

function gitSync(dir, ...args) {
  return Child.execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function tryGit(dir, ...args) {
  try {
    return gitSync(dir, ...args)
  } catch {
    return null
  }
}

// A child process, its output read line by line. `onLine` sees each line
// of stdout; stderr is kept. Resolves with the exit code or signal.
function run(cmd, args, { cwd, env, onLine, timeoutMs, echo } = {}) {
  return new Promise((resolve) => {
    const child = Child.spawn(cmd, args, { cwd, env: env ?? process.env, stdio: ['ignore', 'pipe', 'pipe'] })
    children.add(child)
    let out = ''
    let err = ''
    let timedOut = false
    const timer = timeoutMs ? setTimeout(() => { timedOut = true; child.kill('SIGKILL') }, timeoutMs) : null
    const lines = (chunk, sink) => {
      sink.buf += chunk
      let nl
      while (-1 !== (nl = sink.buf.indexOf('\n'))) {
        const line = sink.buf.slice(0, nl)
        sink.buf = sink.buf.slice(nl + 1)
        sink.each(line)
      }
    }
    const stdout = { buf: '', each: (line) => { if (onLine) onLine(line); else { out += line + '\n'; if (echo) log('    ' + line) } } }
    const stderr = { buf: '', each: (line) => { err += line + '\n'; if (echo) log('    ' + line) } }
    child.stdout.setEncoding('utf8').on('data', (c) => lines(c, stdout))
    child.stderr.setEncoding('utf8').on('data', (c) => lines(c, stderr))
    child.on('error', (e) => { err += String(e.message) + '\n' })
    child.on('close', (code, signal) => {
      if (timer) clearTimeout(timer)
      children.delete(child)
      if (stdout.buf) stdout.each(stdout.buf)
      if (stderr.buf) stderr.each(stderr.buf)
      resolve({ code, signal, out, err, timedOut })
    })
  })
}

// Child processes run this Node first on PATH, so that a script's `node`
// is the one the gate was started with.
const childEnv = () => ({ ...process.env, PATH: Path.dirname(process.execPath) + Path.delimiter + process.env.PATH })

// ---- step 1: ground ----

// A version against a range of comparators (>=, >, <=, <, =), or null for a
// range with a part this does not read. Every part is read before any is
// judged. To npm a partial version is a range of its own (0.1 is 0.1.x), so
// it reads as zeros only after >= and <.
function satisfies(version, range) {
  const num = (v) => v.replace(/^v/, '').split('.').map((n) => Number(n) || 0)
  const cmp = (a, b) => {
    for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0)
    return 0
  }
  const comparators = []
  for (const part of range.trim().split(/\s+/)) {
    const m = /^(>=|<=|>|<|=)?v?(\d+(?:\.\d+){0,2})$/.exec(part)
    if (!m) return null
    const op = m[1] ?? '='
    if (m[2].split('.').length < 3 && '>=' !== op && '<' !== op) return null
    comparators.push([op, num(m[2])])
  }
  const have = num(version)
  return comparators.every(([op, want]) => {
    const c = cmp(have, want)
    return { '>=': 0 <= c, '<=': 0 >= c, '>': 0 < c, '<': 0 > c, '=': 0 === c }[op]
  })
}

function ground(opts, report) {
  log('1. ground')
  const fail = (msg) => {
    log('   FAIL: ' + msg)
    report.reasons.push(msg)
    return false
  }

  const ownPkg = JSON.parse(Fs.readFileSync(Path.join(TS, 'package.json'), 'utf8'))
  const engines = ownPkg.engines?.node
  const ok = engines ? satisfies(process.version, engines) : true
  report.node = { version: process.version, engines: engines ?? null }
  if (null === ok) return fail(`ts/package.json names engines.node ${JSON.stringify(engines)}, which this gate cannot read`)
  if (!ok) return fail(`Node ${process.version} does not satisfy engines.node ${engines} in ts/package.json; put that Node first on PATH`)
  log(`   node ${process.version}, engines.node ${engines ?? '(none)'}: ok`)

  const own = {
    version: ownPkg.version,
    commit: tryGit(ROOT, 'rev-parse', 'HEAD'),
    branch: tryGit(ROOT, 'rev-parse', '--abbrev-ref', 'HEAD'),
    changed: (tryGit(ROOT, 'status', '--short') ?? '').split('\n').filter(Boolean).length,
  }
  report.openapi = { dir: ROOT, ...own }
  log(`   this checkout: ${ROOT}, ${SELF} ${own.version}, ${own.branch} at ${own.commit?.slice(0, 7)}, ` +
    (0 === own.changed ? 'tree clean' : `${own.changed} paths changed or untracked`))

  const dir = opts.apidef
  if (!Fs.existsSync(dir)) return fail(`no apidef checkout at ${dir}`)
  const top = tryGit(dir, 'rev-parse', '--show-toplevel')
  if (null == top || Fs.realpathSync(top) !== Fs.realpathSync(dir)) return fail(`${dir} is not the top of a git checkout`)
  const tsdir = Path.join(dir, 'ts')
  let pkg
  try {
    pkg = JSON.parse(Fs.readFileSync(Path.join(tsdir, 'package.json'), 'utf8'))
  } catch {
    return fail(`${dir} has no ts/package.json; is it apidef?`)
  }
  if ('@voxgig/apidef' !== pkg.name) return fail(`${dir}/ts/package.json names ${pkg.name}, not @voxgig/apidef`)

  const apidef = {
    dir,
    commit: gitSync(dir, 'rev-parse', 'HEAD'),
    branch: gitSync(dir, 'rev-parse', '--abbrev-ref', 'HEAD'),
    changed: gitSync(dir, 'status', '--short').split('\n').filter(Boolean).length,
    version: pkg.version,
  }
  report.apidef = apidef
  log(`   apidef: ${dir}, ${pkg.name} ${pkg.version}, ${apidef.branch} at ${apidef.commit.slice(0, 7)}, ` +
    (0 === apidef.changed
      ? 'tree clean'
      : `${apidef.changed} paths changed or untracked (not tested: the gate works from commits)`))

  // Dependencies: every package apidef's manifest names, bar optional peers
  // and this package, which is judged below, for each side.
  const modules = Path.join(tsdir, 'node_modules')
  const optional = new Set(Object.keys(pkg.peerDependenciesMeta ?? {}).filter((n) => pkg.peerDependenciesMeta[n]?.optional))
  const wanted = [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}).filter((n) => !optional.has(n)),
  ].filter((n) => SELF !== n)
  const missing = [...new Set(wanted)].filter((n) => !Fs.existsSync(Path.join(modules, n, 'package.json')))
  if (0 < missing.length) {
    return fail(`apidef's dependencies are not installed (missing ${missing.join(', ')}); ` +
      `run: (cd ${tsdir} && npm ci)`)
  }
  log(`   apidef's dependencies: ${new Set(wanted).size} of ${new Set(wanted).size} installed in ts/node_modules`)

  const candidate = resolveCommit(dir, opts.ref ?? 'HEAD')
  if (null == candidate) return fail(`apidef has no commit ${opts.ref ?? 'HEAD'}`)
  for (const patch of opts.patch) if (!Fs.existsSync(patch)) return fail(`no patch at ${patch}`)
  const base = null == opts.base ? candidate : resolveCommit(dir, opts.base)
  if (null == base) return fail(`apidef has no commit ${opts.base}`)
  const manifest = manifestAt(dir, base)
  if (null == manifest) return fail(`apidef at ${base.slice(0, 7)} has no ts/package.json that reads`)
  const range = declaredSelf(manifest)
  const installed = installedSelf(modules)
  report.installed = installed
  report.mode = {
    patch: 0 < opts.patch.length ? opts.patch.map(shown).join(', then ') : null,
    candidate: {
      ref: opts.ref ?? 'HEAD',
      commit: candidate,
      openapi: { from: 'this checkout', dir: Fs.realpathSync(TS), version: own.version },
    },
    base: {
      ref: opts.base ?? (0 < opts.patch.length ? '(the candidate\'s commit, unpatched)' : '(the candidate\'s commit)'),
      commit: base,
      declares: range,
      openapi: null,
    },
  }
  log(`   candidate: apidef at ${candidate.slice(0, 7)}${0 < opts.patch.length ? ', patched' : ''}, ` +
    `with ${SELF} ${own.version} from this checkout's ts/`)
  log(`   ${SELF} in apidef's node_modules: ${shownInstalled(installed)}`)
  if (null == range) {
    log(`   base: apidef at ${base.slice(0, 7)}, whose ts/package.json does not name ${SELF}: it predates ` +
      'apidef\'s import of it, so it runs apidef\'s own resolver, and needs no release')
  } else {
    const unfit = notRelease(installed, range)
    if (unfit) {
      return fail(`${unfit}. The base, apidef at ${base.slice(0, 7)}, names ${SELF} ${range} and runs the release ` +
        `apidef has installed: install it with (cd ${tsdir} && npm ci) at a commit that declares it`)
    }
    report.mode.base.openapi = {
      from: 'installed', dir: Fs.realpathSync(installed.path), version: installed.version, resolved: installed.resolved,
    }
    log(`   base: apidef at ${base.slice(0, 7)}, which names ${SELF} ${range}, with the ${installed.version} it installed`)
    if (null === satisfies(installed.version, range)) {
      log(`   note: this gate cannot read the range ${range}, so ${installed.version} is not checked against it`)
    }
  }
  if (base !== candidate || 0 < opts.patch.length) {
    log('   note: the two sides run different apidef code, so a difference may be apidef\'s as well as this checkout\'s')
  }
  return true
}

function manifestAt(dir, commit) {
  const text = tryGit(dir, 'show', `${commit}:ts/package.json`)
  try {
    return null == text ? null : JSON.parse(text)
  } catch {
    return null
  }
}

// The range a manifest names this package with, or null where it does not.
function declaredSelf(pkg) {
  for (const table of ['peerDependencies', 'dependencies', 'optionalDependencies', 'devDependencies']) {
    const range = pkg?.[table]?.[SELF]
    if ('string' === typeof range) return range
  }
  return null
}

// What apidef's own node_modules holds for this package: nothing, a link,
// or an installed copy, with npm's record of where it came from and at
// which version (`node_modules/.package-lock.json`). It is only read.
function installedSelf(modules) {
  const at = Path.join(modules, ...SELF.split('/'))
  let st
  try {
    st = Fs.lstatSync(at)
  } catch {
    return { path: at, kind: 'none' }
  }
  if (st.isSymbolicLink()) return { path: at, kind: 'link', target: Fs.readlinkSync(at) }
  const read = (file) => {
    try {
      return JSON.parse(Fs.readFileSync(file, 'utf8'))
    } catch {
      return null
    }
  }
  const pkg = read(Path.join(at, 'package.json'))
  const entry = read(Path.join(modules, '.package-lock.json'))?.packages?.['node_modules/' + SELF]
  return {
    path: at,
    kind: 'copy',
    version: SELF === pkg?.name ? pkg.version ?? null : null,
    resolved: entry?.resolved ?? null,
    recorded: entry?.version ?? null,
  }
}

function shownInstalled(it) {
  return 'none' === it.kind ? 'none'
    : 'link' === it.kind ? `a link to ${it.target}`
      : null == it.version ? `a folder with no package.json for ${SELF}`
        : `${it.version}, installed ` + (it.resolved ? `from ${it.resolved}` : 'with no record of where from') +
          (it.resolved && it.recorded !== it.version ? `, where npm's record says ${it.recorded ?? 'no version'}` : '')
}

// Why what apidef has installed is no release for the base to run, or null.
// A link may lead to a checkout, this one among them, and so may a copy
// that npm's record does not show it fetched from a registry at its version.
function notRelease(it, range) {
  if ('none' === it.kind) return `apidef has no ${SELF} installed: nothing is at ${it.path}`
  if ('link' === it.kind) return `apidef's ${SELF} is a link to ${it.target}, not an installed release`
  if (null == it.version) return `apidef's ${SELF} at ${it.path} has no package.json for it, so it is no installed release`
  if (null == it.resolved) {
    return `npm's record, node_modules/.package-lock.json, does not say where apidef's ${SELF} ${it.version} ` +
      'came from, so nothing shows that it is a release'
  }
  if (!/^https?:\/\//.test(it.resolved)) {
    return `apidef's ${SELF} ${it.version} was installed from ${it.resolved}, not from a registry`
  }
  if (it.recorded !== it.version) {
    return `apidef's ${SELF} is ${it.version}, where npm's record says it installed ${it.recorded ?? 'no version'}, ` +
      'so the copy is not the one npm installed'
  }
  if (false === satisfies(it.version, range)) return `apidef has ${SELF} ${it.version} installed, outside the range ${range}`
  return null
}

// The node_modules of one worktree: a link to each entry of apidef's own,
// but for this package, which is a link to `self`, or absent where `self`
// is null. apidef's node_modules is only read.
function makeModules(source, dest, self) {
  const [scope, name] = SELF.split('/')
  const link = (from, to) => {
    let type = 'file'
    try {
      if (Fs.statSync(from).isDirectory()) type = 'dir'
    } catch {
      // A link that names nothing is linked as it is.
    }
    Fs.symlinkSync(from, to, type)
  }
  Fs.mkdirSync(Path.join(dest, scope), { recursive: true })
  for (const entry of Fs.readdirSync(source)) {
    if (scope !== entry) link(Path.join(source, entry), Path.join(dest, entry))
  }
  const within = Path.join(source, scope)
  if (Fs.existsSync(within)) {
    for (const entry of Fs.readdirSync(within)) {
      if (name !== entry) link(Path.join(within, entry), Path.join(dest, scope, entry))
    }
  }
  if (null != self) link(self, Path.join(dest, scope, name))
}

// Takes away each link makeModules made, by itself, so that nothing that
// removes the folders afterwards can reach through one into apidef's
// node_modules.
function removeModules(dest) {
  for (const dir of [Path.join(dest, SELF.split('/')[0]), dest]) {
    let entries = []
    try {
      entries = Fs.readdirSync(dir)
    } catch {
      continue
    }
    for (const entry of entries) {
      const at = Path.join(dir, entry)
      if (Fs.lstatSync(at).isSymbolicLink()) Fs.unlinkSync(at)
    }
  }
}

// ---- step 2: build this checkout ----

function newest(dir) {
  let t = 0
  if (!Fs.existsSync(dir)) return t
  for (const e of Fs.readdirSync(dir, { withFileTypes: true })) {
    const p = Path.join(dir, e.name)
    t = Math.max(t, e.isDirectory() ? newest(p) : Fs.statSync(p).mtimeMs)
  }
  return t
}

async function buildOwn(opts, report) {
  log('2. this checkout\'s build')
  if (opts.build) {
    log(`   npm run build in ${TS}`)
    const t0 = Date.now()
    status = () => `building this checkout, ${secs(Date.now() - t0)}, percentage unknown`
    const r = await run('npm', ['run', 'build'], { cwd: TS, env: childEnv(), echo: true })
    report.build = { ran: true, ok: 0 === r.code, ms: Date.now() - t0 }
    if (0 !== r.code) {
      report.reasons.push(`npm run build in ${TS} failed`)
      log(`   FAIL: npm run build failed (exit ${r.code ?? r.signal})`)
      return false
    }
    log(`   built in ${secs(Date.now() - t0)}`)
  } else {
    report.build = { ran: false }
    log('   --no-build: testing ts/dist as it stands')
  }
  if (!Fs.existsSync(Path.join(TS, 'dist', 'openapi.js'))) {
    report.reasons.push('ts/dist/openapi.js is missing; build this checkout')
    log('   FAIL: ts/dist/openapi.js is missing; build this checkout (npm run build in ts/)')
    return false
  }
  const src = newest(Path.join(TS, 'src'))
  const dist = newest(Path.join(TS, 'dist'))
  if (src > dist) {
    report.build.stale = true
    log('   note: a file in ts/src is newer than everything in ts/dist; the gate tests ts/dist, not ts/src')
  }
  return true
}

// ---- step 3: worktrees ----

const worktrees = []
let workDir = null
let workMade = false

function resolveCommit(dir, ref) {
  return tryGit(dir, 'rev-parse', '--verify', '--quiet', ref + '^{commit}')
}

async function addWorktree(opts, name, commit) {
  const dir = Path.join(workDir, name)
  const t0 = Date.now()
  status = () => `adding the ${name} worktree, ${secs(Date.now() - t0)}, percentage unknown`
  const r = await run('git', ['-C', opts.apidef, 'worktree', 'add', '--detach', dir, commit])
  if (0 !== r.code) throw new Error(`git worktree add for the ${name} failed: ${r.err.trim()}`)
  worktrees.push(dir)
  Fs.symlinkSync(Path.join(workDir, 'modules', name), Path.join(dir, 'ts', 'node_modules'), 'dir')
  return dir
}

// apidef's own TypeScript, run as its `npm run build` does.
async function buildApidef(name, dir) {
  const t0 = Date.now()
  const r = await run('npm', ['run', 'build'], { cwd: Path.join(dir, 'ts'), env: childEnv() })
  const ok = 0 === r.code
  log(`   ${name}: apidef's build ${ok ? 'done' : 'FAILED'} in ${secs(Date.now() - t0)}`)
  if (!ok) for (const line of (r.out + r.err).trim().split('\n').slice(-20)) log('     ' + line)
  return ok
}

async function prepare(opts, report) {
  log('3. worktrees')
  const { candidate, base } = report.mode

  if (opts.work) {
    if (Fs.existsSync(opts.work) && 0 < Fs.readdirSync(opts.work).length) {
      throw new GroundError(`--work ${opts.work} is not empty`)
    }
    workMade = !Fs.existsSync(opts.work)
    Fs.mkdirSync(opts.work, { recursive: true })
    workDir = Fs.realpathSync(opts.work)
  } else {
    workDir = Fs.mkdtempSync(Path.join(Fs.realpathSync(Os.tmpdir()), 'apidef-gate-'))
    workMade = true
  }
  log(`   work folder: ${workDir}`)
  for (const [name, side] of [['candidate', candidate], ['base', base]]) {
    const dest = Path.join(workDir, 'modules', name)
    makeModules(Path.join(opts.apidef, 'ts', 'node_modules'), dest, side.openapi?.dir ?? null)
    log(`   node_modules for the ${name}: ${dest}, a link to each package apidef has installed, and ${SELF} ` +
      (side.openapi ? `a link to ${side.openapi.dir}` : 'none'))
  }

  const cand = await addWorktree(opts, 'candidate', candidate.commit)
  log(`   candidate: ${cand}, apidef at ${candidate.commit.slice(0, 7)}`)
  for (const patch of opts.patch) {
    const check = await run('git', ['-C', cand, 'apply', '--check', patch])
    if (0 !== check.code) {
      throw new GroundError(`${shown(patch)} does not apply at ${candidate.commit.slice(0, 7)}` +
        `${patch === opts.patch[0] ? '' : ', after the patches before it'}: ${check.err.trim()}`)
    }
    const applied = await run('git', ['-C', cand, 'apply', patch])
    if (0 !== applied.code) throw new GroundError(`git apply failed: ${applied.err.trim()}`)
    const files = gitSync(cand, 'diff', '--stat').split('\n')
    log(`   patched with ${shown(patch)}; in all: ${files[files.length - 1].trim()}`)
  }
  const baseDir = await addWorktree(opts, 'base', base.commit)
  log(`   base: ${baseDir}, apidef at ${base.commit.slice(0, 7)} ${base.ref}, unpatched`)

  const t0 = Date.now()
  status = () => `building apidef in the two worktrees, ${secs(Date.now() - t0)}, percentage unknown`
  const built = await Promise.all([buildApidef('candidate', cand), buildApidef('base', baseDir)])
  if (!built[0]) report.reasons.push('apidef\'s build failed in the candidate')
  if (!built[1]) report.reasons.push('apidef\'s build failed in the base')
  return built[0] && built[1] ? { cand, base: baseDir } : null
}

class GroundError extends Error {}

// ---- step 4: which copies ----

async function probe(dir, def) {
  const r = await run(process.execPath, [Path.join(HELPERS, 'probe.cjs'), Path.join(dir, 'ts'), def],
    { cwd: Path.join(dir, 'ts'), env: childEnv(), timeoutMs: 120000 })
  try {
    return JSON.parse(r.out.trim().split('\n').pop())
  } catch {
    return { probeError: (r.err.trim().split('\n').pop() ?? '') || `exit ${r.code ?? r.signal}` }
  }
}

const selfCopies = (probed) => (probed.loaded ?? []).filter((p) => SELF === p.name)

// Why one side's probe shows other than the copy it ought to run, which is
// `expected`, a real path, or null for none.
function wrongCopy(side, probed, expected) {
  if (probed.probeError) return [`the probe of the ${side} failed: ${probed.probeError}`]
  const out = []
  if (probed.resolved !== expected) {
    out.push(`the ${side} resolves ${SELF} to ${probed.resolved ?? 'nothing'}, ` +
      (null == expected ? 'where it ought to find none' : `not to ${expected}`))
  }
  for (const c of selfCopies(probed)) {
    if (c.dir !== expected) {
      out.push(`the ${side} loaded ${SELF} ${c.version} from ${c.dir}, ` +
        (null == expected ? 'where it ought to load none' : `not from ${expected}`))
    }
  }
  return out
}

async function copies(opts, wt, report) {
  log('4. which copies are tested')
  const def = Path.join(ROOT, 'test', 'petstore', 'petstore.json')
  status = () => 'probing which copies apidef loads, percentage unknown'
  const [candidate, base] = await Promise.all([probe(wt.cand, def), probe(wt.base, def)])
  const probes = { candidate, base }
  report.copies = probes
  const own = Fs.realpathSync(TS)
  const realModules = Fs.realpathSync(Path.join(opts.apidef, 'ts', 'node_modules'))
  const where = (d) =>
    d === own ? 'this checkout'
      : d.startsWith(own + Path.sep) ? 'this checkout: ' + Path.relative(own, d)
        : d.startsWith(realModules + Path.sep) ? 'apidef: ' + Path.relative(Path.dirname(realModules), d)
          : d
  let ok = true
  for (const side of ['candidate', 'base']) {
    const p = probes[side]
    const expected = report.mode[side].openapi?.dir ?? null
    if (!p.probeError) {
      p.importsOpenapi = selfCopies(p).some((c) => c.dir === expected)
      log(`   ${side}: ${SELF} resolves to ${null == p.resolved ? '(nothing: ' + p.resolveError + ')' : where(p.resolved)}; ` +
        'apidef\'s parse of test/petstore/petstore.json ' +
        (p.parseError ? 'threw ' + p.parseError : `gave ${p.parsed.paths} paths`))
      log(`   @tabnas packages the ${side} loaded:`)
      for (const c of p.loaded) log(`     ${c.name} ${c.version}  (${where(c.dir)})`)
    }
    for (const msg of wrongCopy(side, p, expected)) {
      ok = false
      report.reasons.push(msg)
      log('   FAIL: ' + msg)
    }
  }
  if (!candidate.probeError && !candidate.importsOpenapi) {
    log(`   NOTE: apidef at the candidate's commit does not import ${SELF}: no file of this checkout was loaded.`)
    log('         The suite and the comparison below prove nothing about this package.')
  }
  const b = report.mode.base.openapi
  if (b && !base.probeError && !base.importsOpenapi) {
    log(`   note: apidef at the base's commit names ${SELF} and loaded no copy of it`)
  }
  log(`   ${SELF} ${report.mode.candidate.openapi.version} in the candidate, from this checkout; ` +
    (b ? `${b.version} in the base, the release apidef installed` : 'none in the base, which predates apidef\'s import of it'))
  return ok
}

// ---- step 5: apidef's suite ----

function countFiles(dir) {
  let n = 0
  if (!Fs.existsSync(dir)) return n
  for (const e of Fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) n += countFiles(Path.join(dir, e.name))
    else if (e.name.endsWith('.test.js')) n++
  }
  return n
}

async function suite(opts, wt, report) {
  log('5. apidef\'s suite, in the candidate')
  const tsdir = Path.join(wt.cand, 'ts')
  const script = JSON.parse(Fs.readFileSync(Path.join(tsdir, 'package.json'), 'utf8')).scripts?.test ?? ''
  const parts = script.split('&&').map((s) => s.trim()).filter(Boolean)
  const others = parts.filter((p) => p !== SUITE_SCRIPT)
  if (!parts.includes(SUITE_SCRIPT)) {
    log(`   note: apidef's npm test no longer reads ${SUITE_SCRIPT}; running that all the same`)
  }
  if (0 < others.length) log(`   left out of apidef's npm test, as housekeeping: ${others.join('; ')}`)
  report.suite = { leftOut: others }

  const files = countFiles(Path.join(tsdir, 'dist-test'))
  const seen = new Set()
  const stack = new Map()
  const failures = []
  let done = 0
  let summary = null
  const t0 = Date.now()
  status = () => `suite: ${done} tests finished, ${seen.size} of ${files} files started (${pct(seen.size, files)})`
  const tick = setInterval(() => log('   ' + status() + `, ${secs(Date.now() - t0)}`), 10000)
  const r = await run(process.execPath, [
    '--enable-source-maps', '--test',
    '--test-reporter=' + Path.join(HELPERS, 'reporter.cjs'), '--test-reporter-destination=stdout',
    SUITE_GLOB,
  ], {
    cwd: tsdir,
    env: childEnv(),
    timeoutMs: 30 * 60 * 1000,
    onLine: (line) => {
      let e
      try {
        e = JSON.parse(line)
      } catch {
        return
      }
      if (e.file) seen.add(e.file)
      const key = e.file ?? ''
      if ('start' === e.event) {
        const names = (stack.get(key) ?? []).slice(0, e.nesting)
        names[e.nesting] = e.name
        stack.set(key, names)
      } else if ('pass' === e.event || 'fail' === e.event) {
        if ('suite' !== e.type) done++
        if ('fail' === e.event && 'suite' !== e.type) {
          const path = [...(stack.get(key) ?? []).slice(0, e.nesting), e.name].join(' > ')
          const at = e.file ? `${Path.relative(tsdir, e.file)}:${e.line}` : '(no file)'
          failures.push({ name: path, at, error: e.error })
          log(`   failed: ${path}  (${at})`)
        }
      } else if ('summary' === e.event) {
        summary = e.counts
      }
    },
  })
  clearInterval(tick)
  if (null == summary) {
    const msg = `apidef's suite gave no summary (exit ${r.code ?? r.signal}${r.timedOut ? ', timed out' : ''})`
    report.reasons.push(msg)
    log('   FAIL: ' + msg)
    for (const line of r.err.trim().split('\n').slice(-20)) log('     ' + line)
    report.suite.ran = false
    return false
  }
  const s = {
    ran: true,
    tests: summary.tests,
    suites: summary.suites,
    passed: summary.passed,
    failed: summary.failed,
    cancelled: summary.cancelled,
    skipped: summary.skipped,
    todo: summary.todo,
    ms: Date.now() - t0,
    failures,
  }
  Object.assign(report.suite, s)
  log(`   ${s.tests} tests in ${s.suites} suites: ${s.passed} pass, ${s.failed} fail, ` +
    `${s.cancelled} cancelled, ${s.skipped} skipped, ${s.todo} todo, in ${secs(s.ms)}`)
  for (const f of failures) {
    log(`   failing: ${f.name}`)
    log(`     at ${f.at}`)
    for (const line of String(f.error ?? '').split('\n')) log('     ' + line)
  }
  const bad = s.failed + s.cancelled
  if (bad > opts.allowFailures) {
    const msg = `${bad} ${1 === bad ? 'test' : 'tests'} failed or cancelled in apidef's suite, past --allow-failures ${opts.allowFailures}`
    report.reasons.push(msg)
    log('   FAIL: ' + msg)
    return false
  }
  if (bad < opts.allowFailures) {
    log(`   note: ${bad} failed where ${opts.allowFailures} are allowed; lower --allow-failures`)
  }
  return true
}

// ---- step 6: apidef's output, candidate against base ----

// An OpenAPI or Swagger description, by its root's version member, read
// without this package so that the choice does not depend on what is tested.
function isDescription(file) {
  const text = Fs.readFileSync(file, 'utf8')
  if (/\.json$/i.test(file)) {
    try {
      const root = JSON.parse(text)
      return null != root && 'object' === typeof root && ('openapi' in root || 'swagger' in root)
    } catch {
      return false
    }
  }
  if (/\.ya?ml$/i.test(file)) return /^["']?(openapi|swagger)["']?\s*:/m.test(text)
  return false
}

function definitions(opts, wt) {
  const defDir = Path.join(wt.cand, 'ts', 'test', 'def')
  const list = []
  for (const name of Fs.readdirSync(defDir).sort()) {
    const file = Path.join(defDir, name)
    if (name.endsWith('.full.json') || !Fs.statSync(file).isFile()) continue
    if (isDescription(file)) list.push({ label: 'apidef ts/test/def/' + name, file })
  }
  for (const name of ['petstore.json', 'petstore.yaml']) {
    list.push({ label: 'test/petstore/' + name, file: Path.join(ROOT, 'test', 'petstore', name) })
  }
  for (const file of opts.extra) {
    if (!Fs.existsSync(file)) throw new GroundError(`no --extra file at ${file}`)
    list.push({ label: 'extra ' + file, file })
  }
  return list
}

// The guide carries copies of the definition under keys ending in `$`.
// They are apidef's input, not its output. What the value shares, the
// result shares.
function core(value) {
  const done = new Map()
  const without = (v) => {
    if (null == v || 'object' !== typeof v) return v
    if (!done.has(v)) {
      done.set(v, Array.isArray(v)
        ? v.map((x) => without(x))
        : Object.fromEntries(Object.entries(v).filter(([k]) => !k.endsWith('$')).map(([k, x]) => [k, without(x)])))
    }
    return done.get(v)
  }
  return without(value)
}

const pointer = (path) => '/' + path.map((p) => String(p).replace(/~/g, '~0').replace(/\//g, '~1')).join('/')

// The first 100 characters of a value's JSON. Each value in it takes one at
// least, so a value after the hundredth is not among them, and is not read.
function show(value) {
  if (undefined === value) return '(absent)'
  let values = 0
  return JSON.stringify(value, (_key, v) => (values++ < 100 ? v : undefined)).slice(0, 100)
}

// Where two outputs first part, as a JSON pointer, in key order. `equal` has
// the pairs found equal so far: a pair that more paths lead to is walked once.
function firstDifference(a, b, path = [], equal = new Map()) {
  if (a === b) return null
  if (null == a || null == b || 'object' !== typeof a || 'object' !== typeof b || Array.isArray(a) !== Array.isArray(b)) {
    return { at: pointer(path), candidate: show(a), base: show(b) }
  }
  if (equal.get(a)?.has(b)) return null
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  for (const k of new Set([...ka, ...kb])) {
    const d = firstDifference(a[k], b[k], [...path, k], equal)
    if (d) return d
  }
  if (ka.join('\0') !== kb.join('\0')) {
    return { at: pointer(path), candidate: 'keys ' + ka.join(','), base: 'keys ' + kb.join(',') }
  }
  if (!equal.has(a)) equal.set(a, new Set())
  equal.get(a).add(b)
  return null
}

// The two texts are what values.cjs writes, so they are the same exactly
// where the outputs' plain JSON is.
function compareOne(item, candText, baseText) {
  const res = {
    label: item.label,
    bytes: { candidate: Buffer.byteLength(candText), base: Buffer.byteLength(baseText) },
  }
  res.byteIdentical = candText === baseText
  let ja
  let jb
  try {
    ja = read(candText)
    jb = read(baseText)
  } catch (err) {
    res.outputIdentical = false
    res.first = { at: '(not JSON)', candidate: String(err.message) }
    return res
  }
  if (ja.error || jb.error) res.errors = { candidate: ja.error ?? null, base: jb.error ?? null }
  res.ok = { candidate: ja.ok ?? null, base: jb.ok ?? null }
  if (res.byteIdentical) {
    res.outputIdentical = true
    return res
  }
  let offset = 0
  while (offset < candText.length && candText[offset] === baseText[offset]) offset++
  res.offset = offset
  const first = firstDifference({ ...ja, guide: core(ja.guide) }, { ...jb, guide: core(jb.guide) })
  res.outputIdentical = null === first
  res.first = first ?? firstDifference(ja, jb)
  return res
}

async function compare(opts, wt, report) {
  log('6. apidef\'s guide and model, candidate against base')
  const list = definitions(opts, wt)
  const outDir = Path.join(workDir, 'models')
  const logDir = Path.join(workDir, 'logs')
  Fs.mkdirSync(outDir)
  Fs.mkdirSync(logDir)
  const fromDef = list.filter((d) => d.label.startsWith('apidef ')).length
  log(`   ${list.length} definitions: ${fromDef} OpenAPI descriptions in apidef's ts/test/def/, ` +
    `2 from test/petstore/, ${opts.extra.length} --extra; ${opts.jobs} runs at a time, ${opts.timeout}s each`)

  const jobs = []
  list.forEach((item, i) => {
    for (const side of ['candidate', 'base']) jobs.push({ item, i, side })
  })
  const results = new Map()
  let finished = 0
  const t0 = Date.now()
  status = () => `models: ${finished} of ${jobs.length} runs (${pct(finished, jobs.length)})`
  const tick = setInterval(() => log('   ' + status() + `, ${secs(Date.now() - t0)}`), 10000)

  const one = async ({ item, i, side }) => {
    const tag = `${String(i).padStart(3, '0')}-${side}`
    const out = Path.join(outDir, tag + '.json')
    const scratch = Path.join(workDir, 'scratch', tag)
    Fs.mkdirSync(scratch, { recursive: true })
    const tsdir = Path.join('candidate' === side ? wt.cand : wt.base, 'ts')
    const r = await run(process.execPath,
      ['--max-old-space-size=4096', Path.join(HELPERS, 'model.cjs'), tsdir, item.file, out, scratch],
      { cwd: scratch, env: childEnv(), timeoutMs: opts.timeout * 1000 })
    Fs.writeFileSync(Path.join(logDir, tag + '.log'), r.out + r.err)
    Fs.rmSync(scratch, { recursive: true, force: true })
    let text = null
    try {
      text = Fs.readFileSync(out, 'utf8')
    } catch {
      // No output: reported below.
    }
    const why = r.timedOut ? `timed out after ${opts.timeout}s`
      : null == text ? `no output (exit ${r.code ?? r.signal}): ${r.err.trim().split('\n').pop() ?? ''}` : null
    results.set(tag, { text, why })
    finished++
  }
  const queue = jobs.slice()
  await Promise.all(Array.from({ length: opts.jobs }, async () => {
    while (0 < queue.length) await one(queue.shift())
  }))
  clearInterval(tick)
  log(`   ${jobs.length} runs in ${secs(Date.now() - t0)}`)

  const rows = []
  list.forEach((item, i) => {
    const c = results.get(`${String(i).padStart(3, '0')}-candidate`)
    const b = results.get(`${String(i).padStart(3, '0')}-base`)
    if (c.why || b.why) {
      rows.push({ label: item.label, compared: false, candidate: c.why, base: b.why })
      return
    }
    rows.push({ compared: true, ...compareOne(item, c.text, b.text) })
  })

  const compared = rows.filter((r) => r.compared)
  const identical = compared.filter((r) => r.byteIdentical)
  const coreOnly = compared.filter((r) => !r.byteIdentical && r.outputIdentical)
  const differ = compared.filter((r) => !r.outputIdentical)
  const notCompared = rows.filter((r) => !r.compared)
  const bothFailed = identical.filter((r) => r.errors)
  report.compare = {
    definitions: rows.length,
    compared: compared.length,
    byteIdentical: identical.length,
    differOnlyInInputCopies: coreOnly.length,
    differ: differ.length,
    notCompared: notCompared.length,
    ms: Date.now() - t0,
    rows: rows.map((r) => ({ ...r })),
  }
  log(`   ${compared.length} of ${rows.length} compared: ${identical.length} byte-identical, ` +
    `${coreOnly.length} differ only in the guide's copies of the input, ${differ.length} differ in apidef's output, ` +
    `${notCompared.length} not compared`)
  for (const r of bothFailed) log(`   note: identical, but both sides failed in apidef: ${r.label}: ${r.errors.base}`)
  const notOk = identical.filter((r) => !r.errors && true !== r.ok?.base)
  for (const r of notOk) log(`   note: identical, but apidef reported ok ${r.ok?.base} on both sides: ${r.label}`)
  for (const r of coreOnly) {
    log(`   differs only in the guide's copies of the input: ${r.label}`)
    log(`     first at ${r.first?.at} (character ${r.offset}): candidate ${r.first?.candidate}, base ${r.first?.base}`)
  }
  for (const r of differ) {
    log(`   DIFFERS: ${r.label}`)
    log(`     first at ${r.first?.at} (character ${r.offset}): candidate ${r.first?.candidate}`)
    log(`                                   base      ${r.first?.base}`)
  }
  for (const r of notCompared) {
    log(`   NOT COMPARED: ${r.label}: ` + [r.candidate && 'candidate ' + r.candidate, r.base && 'base ' + r.base].filter(Boolean).join('; '))
  }
  if (0 < differ.length + coreOnly.length + notCompared.length) {
    report.reasons.push(`${rows.length - identical.length} of ${rows.length} definitions are not byte-identical in apidef's output`)
    return false
  }
  return true
}

// ---- cleanup ----

let cleaned = false

function cleanup(opts) {
  if (cleaned) return
  cleaned = true
  for (const c of children) c.kill('SIGKILL')
  if (opts.keep) {
    if (workDir) {
      log(`kept: ${workDir}`)
      for (const dir of worktrees) log(`  remove with: git -C ${opts.apidef} worktree remove --force ${dir}`)
    }
    return
  }
  for (const dir of worktrees) {
    // The link first, so that nothing removing the worktree can reach
    // through it into apidef's node_modules.
    const link = Path.join(dir, 'ts', 'node_modules')
    try {
      if (Fs.lstatSync(link).isSymbolicLink()) Fs.unlinkSync(link)
    } catch {
      // Not made.
    }
    try {
      gitSync(opts.apidef, 'worktree', 'remove', '--force', dir)
    } catch (err) {
      log(`warning: git worktree remove ${dir} failed: ${String(err.stderr ?? err.message).trim()}`)
    }
  }
  tryGit(opts.apidef, 'worktree', 'prune')
  if (workDir) {
    for (const name of ['candidate', 'base']) removeModules(Path.join(workDir, 'modules', name))
    for (const sub of ['models', 'logs', 'scratch', 'candidate', 'base', 'modules']) {
      Fs.rmSync(Path.join(workDir, sub), { recursive: true, force: true })
    }
    if (workMade) Fs.rmSync(workDir, { recursive: true, force: true })
  }
}

// ---- main ----

async function main() {
  const opts = readArgs(process.argv.slice(2))
  const report = { gate: 'apidef', started: new Date(started).toISOString(), reasons: [] }
  const onSignal = (sig) => {
    log(`\napidef-gate: ${sig}, cleaning up`)
    cleanup(opts)
    process.exit(130)
  }
  process.on('SIGINT', onSignal)
  process.on('SIGTERM', onSignal)

  log(`apidef gate: apidef at ${opts.apidef} against this checkout's ts/ (${TS})`)
  let code
  let imports = false
  try {
    if (!ground(opts, report)) code = 2
    else if (!(await buildOwn(opts, report))) code = 1
    else {
      const wt = await prepare(opts, report)
      if (null == wt) code = 1
      else {
        const linked = await copies(opts, wt, report)
        imports = true === report.copies?.candidate?.importsOpenapi
        if (!linked) code = 1
        else {
          const tested = await suite(opts, wt, report)
          const same = await compare(opts, wt, report)
          code = tested && same ? (imports ? 0 : 3) : 1
        }
      }
    }
  } catch (err) {
    const unready = err instanceof GroundError
    report.reasons.push(String(err.message))
    log(`FAIL: ${err.message}`)
    if (!unready) log(String(err.stack))
    code = unready ? 2 : 1
  } finally {
    cleanup(opts)
  }

  if (3 === code) {
    report.reasons.push(`apidef at ${report.mode.candidate.commit.slice(0, 7)} does not import @tabnas/openapi, so the run proves nothing about this package`)
  }
  report.result = { 0: 'pass', 1: 'fail', 2: 'could not run', 3: 'inconclusive' }[code]
  report.exit = code
  report.ms = Date.now() - started
  const s = report.suite
  const c = report.compare
  log('')
  log('apidef gate summary')
  if (report.mode) {
    const { candidate, base } = report.mode
    log(`  apidef ${candidate.commit.slice(0, 7)}` +
      (report.mode.patch ? ` with ${report.mode.patch}` : '') +
      `, against ${base.commit.slice(0, 7)} ${base.ref}`)
    if (base.openapi || null == base.declares) {
      log(`  ${SELF}: candidate ${candidate.openapi.version}, this checkout's ts/; base ` +
        (base.openapi
          ? `${base.openapi.version}, installed in apidef` + (base.openapi.resolved ? ` from ${base.openapi.resolved}` : '')
          : 'none: apidef at its commit predates the import, and runs its own resolver'))
    }
  }
  if (s?.ran) {
    log(`  suite: ${s.tests} tests, ${s.passed} pass, ${s.failed} fail, ${s.skipped} skipped` +
      (s.cancelled ? `, ${s.cancelled} cancelled` : '') +
      ` (${opts.allowFailures} ${1 === opts.allowFailures ? 'failure' : 'failures'} allowed)`)
    for (const f of s.failures.slice(0, 10)) log(`    failing: ${f.name}`)
    if (10 < s.failures.length) log(`    and ${s.failures.length - 10} more, named above`)
  }
  if (c) {
    log(`  output: ${c.byteIdentical} of ${c.definitions} definitions byte-identical` +
      (c.definitions === c.byteIdentical ? '' : `; ${c.differ} differ, ${c.differOnlyInInputCopies} differ only in the guide's input copies, ${c.notCompared} not compared`))
  }
  if (report.copies?.candidate && !report.copies.candidate.probeError && !imports) {
    log(`  ${SELF} is NOT imported by apidef at the candidate's commit: this run proves nothing about this package`)
  }
  for (const r of report.reasons) log(`  - ${r}`)
  log(`  result: ${report.result}, exit ${code}, ${secs(report.ms)}`)
  if (opts.report) {
    Fs.writeFileSync(opts.report, JSON.stringify(report, null, 2) + '\n')
    log(`  report: ${opts.report}`)
  }
  clearInterval(heartbeat)
  return code
}

// The code that decides, for ts/test/apidef-gate.test.ts: what a
// description is and whether two outputs differ, since a comparison that
// stopped seeing a difference would report a regression as identical;
// which copy of this package each side runs, since a base that fell back
// to this checkout would compare it with itself; and the worktrees'
// node_modules, which must not write in apidef's.
module.exports = {
  readArgs, isDescription, core, firstDifference, compareOne,
  declaredSelf, installedSelf, notRelease, selfCopies, wrongCopy, makeModules, removeModules,
}

if (require.main === module) {
  main().then((code) => process.exit(code))
}
