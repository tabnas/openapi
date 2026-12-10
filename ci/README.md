# ci/

The script the Rust gate runs, [`rust/run.sh`](rust/run.sh), and notes on
this repository's own CI workflows. `.github/workflows/rust.yml` calls
that script, and you can run it locally too.

The workflows themselves live in `.github/workflows/`. To change CI, edit
them there in a reviewed pull request. Whether a session can push such an
edit depends on its token: admin `DECISIONS.md` ADR-8, as amended on
2026-09-24, allows it, but a token without GitHub's `workflow` scope is
refused, by `git push` and by the API alike. A session refused that way
stages the workflow here, under `workflows/`. A maintainer promotes
what is staged with `rollout/apply-ci-folders.sh --apply openapi` from
admin, which copies each file to `.github/workflows/` and deletes the
staged copy. A later session whose push is accepted does the same two
steps by hand, in a reviewed pull request. Nothing is staged at
present.

## Stamped by admin

Admin has a template for each of `crates-release.yml`, `release.yml`,
`notify-status.yml`, `scorecard.yml`, `deps-gate.yml` and `ci.yml`:
`rollout/workflows/openapi__*.yml` there. `clib.yml` and
`clib-release.yml` are stamped with `go/clib/` by admin's
`tasks/adopt-clib.sh`, from `tasks/clib-template/` and this
repository's row in `tasks/clib-rollout.tsv`, as `libtabnasopenapi`.
Each of the eight, as it is in `.github/workflows/`, is admin's text
for it, byte for byte.

Do not edit any of them here alone. Change the template or the row in
admin, and bring the file here in the same reviewed pull request:
admin's `scripts/verify.sh` compares each deployed file with its
template, and fails a stamp edited by hand. `AGENTS.md` says what has to
happen before `release.yml` is dispatched for the first time.

Sessions still cannot push tags. Releases therefore go through
`workflow_dispatch`, and a workflow that runs only on a tag push needs a
maintainer to push that tag.

## Promoted

These were staged here and now run from `.github/workflows/`:

- **`ci.yml`**, the shared polyglot CI. It passes no `deps`, so the
  shared workflow clones no other repository: every dependency comes
  from npm and the Go module proxy, at the versions the manifests name
  (admin ADR-34). Until 10 December 2026 it built `parser`, `support`,
  `debug`, `json`, `jsonic`, `yaml` and `expr` from their `main`.

- **`docs.yml`** — the prose gate: Vale over the reader-facing pages at
  the levels set in `.vale.ini`, on the file list
  `ts/scripts/gated-docs.cjs` produces. See `docs/STYLE-GUIDE.md`.

  It needs no sibling checkouts and no secrets, and pins its own Vale
  version. Errors fail the job; warnings go to the run summary as a
  report. `make prose` runs the identical check locally, and the test
  suite runs the other half of the gate (`ts/test/docs.test.js`).

- **`rust.yml`**, the Rust gate: `ci/rust/run.sh` (formatting,
  build, the shared fixtures, doctests and clippy, each `--locked`) on
  the MSRV pinned in `rs/Cargo.toml`. Every crate comes from crates.io
  at the version `rs/Cargo.lock` records, and no other repository is
  cloned. Until 10 December 2026 it cloned `tabnas/parser`,
  `tabnas/json`, `tabnas/jsonic`, `tabnas/yaml`, `tabnas/support` and
  `tabnas/debug` beside the checkout, for a manifest that took them by
  path. `make test-rs` is the fast local loop; the script is what CI
  runs.

- **The seven of the restamp**, in a pull request of 4 December 2026:
  `release.yml`,
  `crates-release.yml`, `deps-gate.yml`, `notify-status.yml`,
  `scorecard.yml`, `clib-release.yml` and `clib.yml`. The restamp was
  prepared on 27 November 2026 in a session whose token lacked the
  `workflow` scope, so they were staged here until a session that could
  push them did, in a reviewed pull request. Until then the live
  `release.yml` asked npm about `@tabnas/zon`, the package of the
  template this repository was made from, and the live
  `clib-release.yml` built `libtabnaszon`.

  `clib.yml` had been retired with the grammar of that template, whose
  C library it built, and came back with the stamp. It runs the C
  library's contract tests under the race detector and builds the
  library, on a pull request that changes `go/`. The Go job of `ci.yml`
  runs those tests too, without the race detector, since `go/clib/` is
  a package of the module.
