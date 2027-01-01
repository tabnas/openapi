# Handover

Written on 17 December 2026 by the session at
https://claude.ai/code/session_01U5hnDoZ2CRhGiY9rk6rRYF, so that a new
session can take the work over. The same session wrote the revision this
one replaces, for tabnas/openapi#17 on 4 December 2026, and brought it up
to date as the work went: for the restamp of the C library, the repair
of Decision 37, apidef's merges, the first publish, and the maintainer's
rule that every port depends on published releases. The session before
it, at https://claude.ai/code/session_01MCLq6PEWtD1wyGSAedxJPG, wrote the
page before that.

This revision was committed to `main` directly, on the maintainer's word
of 17 December 2026, and tabnas/openapi#22 carried the same text, so
that the pull request stayed mergeable. It described `main` at 0bd03b8,
from which npm's 0.1.1 was published, and three pieces of work that were
not on it: tabnas/openapi#22, then open; a change to the apidef gate,
held until the release; and the pull requests that bring the rest of the
fleet to published releases. The same session has brought it up to date
three times since. tabnas/openapi#23 did so once 0.1.2 was released:
what "Where the work stands" says of the release, of apidef and of the
apidef gate, items 1 and 2, what item 4 says of W14, and the rows of the
suite and the apidef gate under "The gates, and their last runs". The
move to `@tabnas/yaml` 0.5.35 did so on 1 January 2027, once
tabnas/openapi#23 had merged: the release of apidef and the apidef gate
under "Where the work stands", items 1 to 3, what item 4 says of W14,
and the table of the gates. The release of 0.1.3 did so later the same
day: what this page says of a release, and of W14. The rest is as it was
on 17 December.

Read [`AGENTS.md`](../../AGENTS.md) first. It is the guide to this
repository, and it loads by itself as `CLAUDE.md`. Since
tabnas/openapi#22 it states the third core principle, that every port
depends on published releases, and describes the crate taking its
tabnas crates from crates.io, and since tabnas/openapi#23 it describes
the apidef gate as item 2 does. Where the guide on `main` and this page
disagree, this page is the newer. It says only where the work stands,
what is open and in what order, and what the guide does not say. A
session that hands over rewrites it.

## Where the work stands

- **The TypeScript package is built, and 0.1.3 is released everywhere.**
  T0 to T6 of [`typescript-plan.md`](typescript-plan.md) are done: npm
  has 0.1.1, 0.1.2 and 0.1.3, crates.io has the crate's 0.1.2 and 0.1.3,
  the Go module proxy serves the module's v0.1.2 and v0.1.3, and the C
  library's GitHub Releases `go/v0.1.2` and `go/v0.1.3` are published,
  with the Linux, Windows and darwin libraries and `manifest.json` on
  each. The first was a draft from 28 to 30 December 2026, for want of a
  macOS runner for its darwin build, as item 1 below records. Item 5,
  apidef's merge after the release, is done: voxgig/apidef#230 merged on
  12 December 2026. The plan holds the record of every phase and every
  decision the maintainer has taken, the release and apidef's merge
  included.
- **The workflows the release needs are live.** The restamp merged on
  2 December 2026, as tabnas/openapi#15 and tabnas/admin#171, and its
  seven staged workflow files were promoted on 4 December 2026, as
  tabnas/openapi#17. Each is admin's text for this repository, and
  `release.yml` asks npm about `@tabnas/openapi`.
  [`ci/README.md`](../../ci/README.md) has the record.
- **The C library is at admin's template v7**, by tabnas/openapi#18,
  which merged on 4 December 2026. The dry run of admin's
  `tasks/adopt-clib.sh` at e75adb0 of admin found this repository
  current, and nothing that script reads has changed in admin since.
- **0.1.2 is on npm, crates.io and the Go module proxy.** The maintainer
  published `@tabnas/openapi` 0.1.1 by hand on 10 December 2026, from
  0bd03b8, which `ts/v0.1.1` names; npm also holds a `0.0.0-stage` from
  the same hour. `release.yml` published 0.1.2 on 28 December 2026, over
  npm's trusted publishing, from 524c385, which `ts/v0.1.2` names. The
  maintainer published the crate, `tabnas-openapi` 0.1.2, by hand the
  same day, its first publish: crates.io has it since 14:13 UTC.
  `release.yml` had run four times by then: on the push of `ts/v0.1.1`,
  a run that met no trusted publisher; dispatched on 26 December 2026, a
  run whose two attempts met a trust record that did not match; and
  dispatched twice on 28 December 2026, once with `go` false, the run
  that published 0.1.2 to npm, and once with `go` true, the run that
  wrote `go/v0.1.2` at 524c385 and made the C library's GitHub Release,
  which its third attempt published on 30 December 2026. The first two
  published nothing and wrote no tag.
- **0.1.3 followed on 1 January 2027, from one dispatch**, on the
  maintainer's word. It is the release that gives Go and the C library
  the repaired yaml, and it changes the code of no implementation.
  tabnas/openapi#25 moved the version in the seven files that state it,
  and nothing else, and merged as b15822c. Once `main` was green on it,
  `release.yml` was dispatched there with `go` true, run 53212499280, at
  22:55 UTC. npm has 0.1.3 since 22:56 UTC, over its trusted publishing,
  and crates.io since 22:56 UTC, over the crate's own, which the run was
  the first to use. The Go proxy serves v0.1.3, and the C library's
  GitHub Release `go/v0.1.3` was published at 23:01 UTC, its darwin
  library included, in one attempt. Both tags, npm, the Go proxy and
  crates.io name that commit.
- **`main`'s CI is green since tabnas/openapi#22 merged.** At 0bd03b8
  only the two TypeScript version sites said 0.1.1, and the Go and Rust
  sites said 0.1.0, so the tests that hold those sites to
  `ts/package.json` failed: `TestVersionMatchesPackageJSON` in Go, and
  `version_matches_package_json` in Rust. The `ci` run's Go job failed
  at its tests on Linux, and its macOS job was cancelled, on every push
  to `main` until tabnas/openapi#22 merged, the push of this page's
  revision of 17 December included. The `Rust` run starts only on a
  change to a path it lists, and failed at 0bd03b8. On the push of the
  merge, 524c385, every run passed, 11 check runs in all: `ci` on Linux,
  macOS and Windows, `Rust`, `deps-gate`, `Docs`, `scorecard` and the
  code-quality runs. A `go/v0.1.1` tag at 0bd03b8 would have released a
  Go module whose `VERSION` says 0.1.0, which the Go proxy keeps for
  good, so 0.1.1 is npm's alone, and Go and the crate were first
  released with 0.1.2.
- **tabnas/openapi#22 merged on 25 December 2026**, squashed as
  524c385, which was step 1 of item 1. It moved every version site to
  0.1.2. It took every crate from crates.io at its latest release, where
  `rs/Cargo.toml` took them by path from sibling checkouts:
  `ci/rust/run.sh` runs every cargo command `--locked` and reads no
  sibling, `rust.yml` clones nothing, and `ci.yml` passes the shared
  workflow no `deps`, so that the TypeScript and Go jobs install from
  npm and the module proxy. It restamped `crates-release.yml` from
  admin's template, which publishes the manifest as committed. It added
  the third core principle to the guide, and brought the pages that
  described the sibling layout up to date. And it let the apidef gate
  run on a clone that has the published package installed. Its head
  before the copy of this page, a10d981, passed 11 of 11 check runs.
- **Every port depends on published releases.** The maintainer's
  instruction of 10 December 2026 reads: "for all ports, ts,go,rs, each
  repo MUST use public published versions of deps". admin's ADR-34
  records it, and merged on 17 December 2026 as tabnas/admin#175
  (32c9fb6), with a last commit of the maintainer's own that confirms
  the reading of its decision 5: a downstream check, and a suite that
  reads another repository's fixtures, stand outside the rule, so long
  as neither links a clone in place of a dependency. ADR-34 supersedes
  ADR-21's "Committed manifests stay path-only". tabnas/openapi#22
  brought this repository to the rule, and item 3 has the rest of the
  fleet.
- **apidef imports this package.** voxgig/apidef#230, apidef's side of
  the swap, merged on 12 December 2026, as 1976d5e. Its first parent is
  ae09717, apidef's `main` just before it, at version 10.0.0: the merge
  of voxgig/apidef#280, which put the rule above into apidef's guide.
  apidef 10.1.0, published from 3fc5d70 the same day, is the first
  release of apidef that imports `@tabnas/openapi`: its
  `ts/package.json` names the peer `"@tabnas/openapi": ">=0.1.1"`, and
  its lock installs 0.1.1 from the registry. apidef's `main` has moved
  on since: on 1 January 2027 its head was 0aed72f, at version 11.10.0.
  Its lock still installs this package's 0.1.1.
- **The apidef gate compares with the release that apidef installs**,
  since tabnas/openapi#23 merged on 1 January 2027, squashed as dbda9bd.
  From apidef's merge until then it compared nothing. Item 2 says why,
  and what it does now.
- **The three repairs are merged.** The maintainer ruled for each on
  4 December 2026: Decision 37 here, W14 in tabnas/yaml, and two changes
  in admin. Item 4 says what each left to follow.
- **Porting is deferred** until the TypeScript version is finished, by
  the maintainer's direction. [`porting-brief.md`](porting-brief.md) is
  what a port is held to, with the default each option should have when
  porting starts.

## What is open, in order

### 1. The release of 0.1.2

It is done, and stays here as the record of how a first release went.
It was the maintainer's: a release dispatch and a crate's first publish
waited on the maintainer's word. The maintainer chose this course on
10 December 2026: 0.1.2 everywhere, with 0.1.1 left npm's alone. The
steps were in this order, each on the one before, and all six were taken
by 28 December 2026, but for the GitHub Release `go/v0.1.2`, which
step 5 left a draft until 30 December 2026.

1. **tabnas/openapi#22 merged**, on 25 December 2026, squashed as
   524c385. It moved every version site to 0.1.2, so the version tests
   pass on `main` again. Nothing else merged between this step and
   step 3, which tagged the head of `main`: the change of item 2 waited
   for step 3.
2. **npm's trusted publisher**, from admin, with npm 11.15.0 or later
   and a login with two-factor authentication:
   `rollout/setup-npm-trusted-publishing.sh --apply openapi`. Without
   it the publish step of `release.yml` has no publisher to exchange
   its token with, as the run that the push of `ts/v0.1.1` started
   found. The first runs for 0.1.2 met a trust record that did not
   match: `release.yml` dispatched on `main` on 26 December 2026, run
   51954924403, and npm refused both of its attempts with E404 at the
   publish step, so they published nothing and wrote no tag. The
   maintainer then set the trust record up again.
3. **`release.yml` dispatched on `main` with `go` false**, run
   52310140559 on 28 December 2026. It published 0.1.2 to npm over
   OIDC, at 2026-12-28T14:01:56.742Z by npm's record, which names
   "GitHub Actions" as the publisher and holds a SLSA v1 provenance
   attestation, and wrote `ts/v0.1.2` at the head of `main`. npm's
   `gitHead` for 0.1.2, `ts/v0.1.2` and the release commit recorded
   before the dispatch agree: 524c3855b5b1abcb3a6075672b85ed6a84ff1e71,
   which is 524c385.
4. **The crate, by hand, from admin**, with Podman or Docker and a
   crates.io token:
   `tasks/crates/publish-first.sh openapi tabnas-openapi ts/v0.1.2`
   is a dry run, and the same with `--publish` publishes. It builds the
   crate from that tag. Its manifest names only crates.io versions, so
   the rewrite it takes from `crates-release.yml` finds nothing to
   change, and the verification build runs `--locked` on the committed
   lock. The maintainer published `tabnas-openapi` 0.1.2 by hand on
   28 December 2026, and crates.io has it since 14:13 UTC, published by
   a user, not by trusted publishing. Then the crate's two
   trusted-publisher entries, for `release.yml` and
   `crates-release.yml`, which need the crate to exist. Admin's
   `tasks/crates/tp-create.sh rest` stopped at its first request: it
   runs under zsh, which reads the unbraced expansions on its lines 26
   and 27, `$r:release.yml` and `$r:crates-release.yml`, as the `:r` and
   `:c` modifiers, so it asked crates.io for the crate
   `tabnas-csselease.yml`, was refused, and created nothing. It never
   worked in that form. tabnas/admin#177 gave it the braces, and merged
   on 1 January 2027 as a5eff51 of admin. The maintainer made the two
   entries directly, on 28 December. crates.io shows a crate's trusted
   publishers only to its
   owners, so this page has the maintainer's word for them. Every other
   crate in the script's lists has its entries already: the latest
   version of each was published by its release workflow over trusted
   publishing. Step 5 did not need the two: `crates-release.yml` asked
   crates.io first, found 0.1.2, and skipped the token exchange. The
   release of 0.1.3 was the first to use them.
5. **`release.yml` dispatched on `main` with `go` true**, run
   52315391288 on 28 December 2026, at 14:28 UTC, with `main` still at
   524c385. npm had 0.1.2, so the run published nothing there. It wrote
   `go/v0.1.2` at the commit of `ts/v0.1.2`, and the Go module proxy
   serves v0.1.2 from it. Its `crates` job found 0.1.2 on crates.io and
   published nothing. Its C library job made the GitHub Release
   `go/v0.1.2` as a draft and attached the Linux and Windows libraries
   and `manifest.json` to it. GitHub found no macOS runner for the
   darwin build in 15 minutes and cancelled it, and again on a re-run of
   the run's failed jobs, from 14:47 UTC. The darwin build is
   best-effort: a failure there does not stop the release, but a
   cancellation does, since the job that publishes the Release then does
   not run. So the Release was a draft until a second re-run of the
   failed jobs, on the maintainer's word, on 30 December 2026: it found
   a runner, attached the darwin library, and published the Release at
   12:18 UTC. That library is for arm64. `manifest.json` marks
   `darwin/amd64` absent, as the latest Release of each of the other
   tabnas C libraries does, since no job builds it (admin
   `docs/clib-maintainer-steps.md`). Where a later release finds no
   runner, the same re-run finishes it once one is free. Or the
   maintainer publishes the draft as it stands, without darwin, which
   `manifest.json` records, and a dispatch of `clib-release.yml` with
   `darwin_only` true attaches the darwin library later.
6. **The check** in the last step of "Releasing" in `AGENTS.md` passed:
   npm's `gitHead` for 0.1.2, `ts/v0.1.2`, `go/v0.1.2` and the release
   commit recorded before the dispatches all name 524c385.

From then on a release is the org's standard one, as "Releasing" in
`AGENTS.md` has it, and 0.1.3 was the first of that kind. Admin's
`publish.sh` lists this repository in its release order, and the comment
above the list said why a release wave must not reach it before the
first publish. tabnas/admin#177 brought that comment, and admin's page
of crates steps, up to date.

### 2. The apidef gate, against the release

It is done, and stays here as the record of what the gate does and why.
On 16 December 2026 the maintainer chose to compare apidef on this
checkout with apidef on the release it installs. The change that does it
merged on 1 January 2027 as tabnas/openapi#23, squashed as dbda9bd, and
brought this page, `AGENTS.md` and the plan up to date with the release
of 0.1.2.

It changes `tools/apidef-gate.cjs`, the helpers in `tools/apidef-gate/`
and `ts/test/apidef-gate.test.ts`. It was first made as one commit,
cb47b56, before tabnas/openapi#22 merged, and the branch
`claude/apidef-gate-release` holds that commit still. Its pull request
took it onto 524c385 once step 3 of item 1 had tagged `main`, and added
two repairs: how it reads the range that apidef gives for this package,
and how it writes an output down, below. One of its checks had not run
when it merged, on the maintainer's word: the Go suite on macOS, for
which GitHub twice found no runner. That suite had passed there at
69c2a0f, and no commit after that one changes a file that it reads. On
`main` at dbda9bd it ran and passed, as every other check there did.

**Why it was needed.** apidef's merge left the gate comparing nothing.
Before tabnas/openapi#22 the gate made its link in the clone's own
`node_modules`, only where nothing was there, and refused an installed
copy, so on a clone of apidef's `main`, where `npm ci` installs this
package, it stopped before it compared. tabnas/openapi#22 gave its
worktrees a `node_modules` of the gate's own, with `@tabnas/openapi` a
link to this checkout, so it ran again; but both its sides then ran
apidef with this checkout, and once apidef's `main` imported the
package, the candidate and the base ran the same code.

**What it does.** The base runs apidef with the copy of
`@tabnas/openapi` that apidef's clone installed from the registry, 0.1.1
today, and the candidate runs apidef with this checkout's build. Both
are at one commit of apidef's `main`, the clone's `HEAD` unless `--ref`
names another, so the two differ by the copy of this package alone.
Each worktree has a `node_modules` of its own, with a link to each
package the clone has installed, and `@tabnas/openapi` a link to this
checkout's `ts/` in the candidate's and to the clone's installed copy in
the base's. Step 4 holds each side to its copy and names the version
each loaded, which `--report` records too. Where the clone has no copy
installed, or a link in its place, or a copy that npm's record does not
show it fetched from a registry at that version, the gate stops with 2:
the base never falls back to this checkout. It does not check the copy's
files against the registry. `--base` still names another commit for the
base, and one from before apidef's import of this package, such as
ae09717, the merge's first parent, has no copy of it and runs apidef's
own resolver: that is the comparison the gate made while the swap was a
branch.

**How it writes an output down**, since 30 December 2026. That day
apidef's `main` gained a definition, `deep-share-def.json`, in which
each of 26 schemas names the next one twice. apidef and this package
both build it in well under a second, since a schema that two references
name is one object. The gate could not compare it: it wrote each output
as plain JSON, which copies a schema out for each path to it, and comes
to 55 GB there. So at 42ba689 the gate ended with 1, with 151 of 152
definitions byte-identical and that one timed out on both sides. Now an
output is written with each distinct value in it once, by
`tools/apidef-gate/values.cjs`. Two outputs are written the same exactly
where their plain JSON is the same: for every other definition of that
run, the new text reads back as the JSON that the old one was. Where two
differ, the values of both are numbered in one table, in which equal
values have one number, and only the way to the first difference is
walked. None of it is recursive, so how deep an output nests is no
limit. An output that cannot be written down now fails the gate. It used
to be recorded as a failure of apidef's, and two sides that fail alike
compare as equal.

**What it was run on.** On 16 December 2026, on apidef 3fc5d70, which
is apidef 10.1.0: 3,609 of 3,610 of apidef's tests passing, one skipped
as on apidef's `main`; 124 of 124 definitions byte-identical, and 128 of
128 with the four of `apidef-swap/definitions/`. With the base at
ae09717: the same. The suite passed, 1,884 tests and the 11 of the prose
gate, with the 33 of `ts/test/apidef-gate.test.ts` among them. The gate
failed, as it should, on a change made to fail it, and stopped with 2
on a scratch clone with no copy, a link, a copy npm has no record of,
and a copy put over npm's. Those runs were at the commit of the
release, not at the head of apidef's `main`, which was 42206a4 by then.

On 28 December 2026, from the branch of tabnas/openapi#23, it ran at the
head of apidef's `main`, 528d29d, which is apidef 11.3.0, with `npm ci`
run in its `ts/`: this checkout's 0.1.2 in the candidate, and in the
base the 0.1.1 that the clone installed from the registry. It passed,
with 0, in 127 seconds. Of apidef's tests 3,904 of 3,905 passed, none
failed, and one was skipped as on apidef's `main`: `full-solar`, which
apidef's source skips. All 149 definitions were byte-identical: the 131
OpenAPI descriptions of apidef's `ts/test/def/`, the two of
`test/petstore/`, the twelve of G2 and the four of
`apidef-swap/definitions/`. apidef refuses one of them alike on both
sides, the 3.1 webhook example, which has `webhooks` and no `paths`:
"definition has no paths". The candidate loaded this checkout's
`@tabnas/parser` 0.12.22, `@tabnas/json` 0.5.21 and `@tabnas/yaml`
0.5.35, and the base apidef's 0.12.20, 0.5.20 and 0.5.34; both loaded
`@tabnas/jsonic` 0.7.12 and `@tabnas/expr` 0.6.4. On the same branch
the suite passed, 1,884 tests and the 11 of the prose gate, with the 33
of `ts/test/apidef-gate.test.ts` among them.

On 30 December 2026, with the change to how it writes an output down, it
was run again from the same branch, at the head of apidef's `main` by
then, 588b2e5, with the same copies of this package on the two sides:
apidef's manifest and lock had changed since 528d29d in its own version
alone. It passed, with 0, in 84 seconds. Of apidef's tests 4,021 of
4,022 passed, none failed, and `full-solar` was skipped. All 152
definitions were byte-identical: 134 from `ts/test/def/`, where apidef
had added three, and the 18 others of the run before. It still fails as
it should: on a copy of this checkout in which `resolve` drops the first
row of its `ignored` report, it ended with 1, with six of apidef's tests
failing and three definitions that differ, the three of
`apidef-swap/definitions/` that have a header apidef ignores. The suite
passed, 1,901 tests and the 11 of the prose gate, with the 50 of
`ts/test/apidef-gate.test.ts` among them.

**When it is run**: after a change here to `parse` or `resolve`, or to a
dependency of theirs, and whenever apidef's `main` moves, with the clone
at its `main` and `npm ci` run in its `ts/`. It was run for the move to
yaml 0.5.35, on 30 December 2026 and, apidef's `main` having moved, on
1 January 2027: the table below has the figures. A difference may be
this checkout's or a dependency's, since the base loads apidef's own
`@tabnas` packages and the candidate this checkout's: step 4 lists both.

### 3. The fleet, onto published releases

Besides tabnas/openapi#22 and tabnas/admin#175, this session opened 41
pull requests that bring the fleet to ADR-34, each in the repository it
changes and from the branch `claude/brave-hopper-589iyq` there: 40 on
10 December 2026, and tabnas/measure#14 on 16 December 2026, which put
every port of measure on parser 0.12.22. Each changes what its
repository needed: manifests and lockfiles, the Rust gate, the
workflows, the stamped `crates-release.yml`, the guide. Seven have
merged: tabnas/render#35, tabnas/alchemy#132 and tabnas/dmog#103 on
15 December, tabnas/measure#14 on 16 December, and tabnas/support#54,
tabnas/parser#349 and tabnas/lsp#45 on 22 December.

The other 34 are open, ready for review, and wait for the maintainer's
merge: tabnas/abnf#137, tabnas/bnf#126, tabnas/c#86, tabnas/chess#79,
tabnas/css#84, tabnas/csv#116, tabnas/debug#83, tabnas/directive#76,
tabnas/ebnf#84, tabnas/expr#124, tabnas/feed#97, tabnas/gbnf#83,
tabnas/hoover#74, tabnas/ini#120, tabnas/json5#113, tabnas/json#122,
tabnas/jsonc#101, tabnas/jsonic-cli#56, tabnas/jsonic#126,
tabnas/jsonl#62, tabnas/markdown#104, tabnas/mcp#37,
tabnas/multisource#92, tabnas/path#74, tabnas/proto#91,
tabnas/railroad#69, tabnas/semver#47, tabnas/skills#17,
tabnas/status#19, tabnas/toml#127, tabnas/web#61, tabnas/xml#106,
tabnas/yaml#158 and tabnas/zon#112. On 1 January 2027, 33 of them were
green and mergeable, all but bnf#126, and no review thread was open on
any. Each description says what its pull request changes, what was run,
and what it waits on.

- **abnf#137, ebnf#84 and gbnf#83 merge before bnf#126.** bnf's
  downstream check builds each of those front-ends against bnf's own
  tree, and their `main` still takes the engine and bnf by path, so the
  Rust jobs of bnf#126's Downstream fail until the three merge. Its
  Downstream is run again after they do.
- **directive#76 and path#74 add `@tabnas/json` as a devDependency.**
  The examples in their pages load it, and CI used to supply it through
  the `deps` clone. The maintainer approved that on 16 December 2026.

Some things outside those pull requests follow from ADR-34, and each
waits on the maintainer:

- **`tabnas/.github`.** `deps-gate.yml` there reads npm manifests and
  lockfiles only, and ADR-34 says that its extension to a Cargo `path`
  and a Go `replace` that leave a repository, and to a committed
  `go.work`, is owed there. Once no caller passes `deps`, the machinery
  of `polyglot-ci.yml` that clones and links siblings has no caller.
  This session had no access to `tabnas/.github`.
- **tabnas/transduce**, which ADR-34 moves too, was outside this
  session's access, and is the maintainer's.
- **The comment in admin's `release.yml` template**, stamped into the
  fleet's copies, says that the suites load siblings by path, which is
  no longer so. Whether to restamp it is the maintainer's call; bnf#126
  lists it among what it leaves as it is.
- **voxgig/sdkgen's guide.** apidef's guide states the rule since
  voxgig/apidef#280, and sdkgen's `main` does not. sdkgen's change is
  one commit, 695ddbd1, on its branch `claude/brave-hopper-589iyq`, with
  no pull request, since sdkgen's guide asks that none be opened unless
  asked. sdkgen's `main` has moved far on since, so a pull request from
  it would merge `main` first.

### 4. The three repairs

The maintainer ruled on each on 4 December 2026, and each merged as a
pull request of its own: tabnas/yaml#157 and tabnas/admin#173 that day,
in that order, for this repository's CI, which then built against the
yaml repository's `main`; and Decision 37 on 9 December 2026, as
tabnas/openapi#19.

- **Decision 37, here.** Before the repair, a bundle of documents of
  more than one version did not keep its meaning where the two
  versions' object models read a place differently. The ruling: treat
  such a place as `bundle` treats a part that a reference typed, held to
  the generators and to the documents run. Of the package's source the
  repair changes `ts/src/bundle.ts` alone. A fourth generator writes
  such sets, and a fifth is from an independent review. Four
  independent reviews read the repair as it grew, the last with a
  second pass over its answers. The plan's section 11, in its blocks on
  Decision 37, says what each found and what holds it. What a new
  session needs of it:
  - **A part that the two versions read differently is listed in
    `left` as `type`**, and is not compared. A quarter to a third of
    the generated sets with a document of another version list one.
  - **A set of one version is bundled as before the repair, but for one
    thing**: a reference in a schema resource of the description that
    names the description by its URI stands as written, where the build
    before the repair copied its target into the resource's definitions.
    About one in a hundred sets of the two adversarial generators moves
    by it, each to the same rows or fewer, and none of the first
    generator's.
  - **The check holds more than it did**: that a reference left as
    written names what it named, that what is beside it is what was
    beside it, and that a row for a reference or a locator, and a row
    of `dialects`, is at its place. The other rows are taken at their
    word, which matters most for a bundle that another implementation
    writes. `tools/corpus/bundle-mutate.cjs` measures what the check
    sees of a bundle, and what it does not.
  - **What stands is the tail.** On the final build, under seeds no
    build had had, 100,000 sets each way of each generator, 9 of
    1,000,000 fail. All are the fifth generator's, about one set in
    22,000 of its own, and the build before the repair, 0b80b81, fails
    each of them too, on its own check. An earlier run of as many, under
    other seeds, found one set of the third generator more, for a member
    beside a reference in data that the bundle does not have: that build
    writes the same bundle, and only the tightened check sees it. Two
    sets of the second review are not repaired either. The plan's
    section 11 lists each by kind, in its newest blocks. Before a set
    that fails is read as a change's own, it is held to `main` as the
    change found it.
  - **What it costs against the build before it.** Where the bundle
    would read a target of another version otherwise than its document
    did, the repair leaves the reference `outside`, where that build
    brought the target. On 100,116 generated sets with a document of
    another version, the repair leaves more references `outside` than
    that build in 9,106, and that build's bundle passes the repair's
    check in 6,976 of those. Item 5 puts the choice to the maintainer.
- **W14, in tabnas/yaml.** Under the base reading a flow collection
  after a `/* */` comment was misread, and so was one with a bracket in
  a comment inside it. Its repair is tabnas/yaml#157, in every
  implementation there, merged on 4 December 2026 as 6db88af of that
  repository, and `@tabnas/yaml` 0.5.35, published on 25 December 2026,
  is the first release to have it. The Go module and the crate name that
  release now, the npm peer's floor is at it, and rows of `raw-json.tsv`
  hold both shapes in every implementation: the plan's section 11 has
  what was measured. 0.1.3 released the move from here, on 1 January
  2027. A new npm install took yaml 0.5.35 before it, and so did a new
  Cargo resolution, but a Go build takes the version that the module's
  `go.mod` names. So Go's v0.1.2, and the C library built from it,
  misread both shapes still, and v0.1.3 reads them. Three other
  repositories of the fleet, dmog, lsp and render, name yaml 0.5.34 on
  their `main`: dmog and render for Go and Rust, and lsp for Rust.
  voxgig/apidef's Go port names 0.5.32. Its published v0.48.0 misreads
  both shapes, where its TypeScript port reads them on a new install,
  which takes 0.1.3 from here: on such a text its two ports part. With
  yaml 0.5.35 the Go port reads both. The move of these four to 0.5.35
  is offered to the maintainer, and not begun.
- **Two changes in admin**, as tabnas/admin#173, merged on 4 December
  2026 as e75adb0 of admin. `check_ci_promotion` in admin's
  `scripts/verify.sh` reads `ci/workflows/` as well as `ci/*.yml`. And
  the C library's build script, from
  `tasks/clib-template/build.sh.tmpl` at template v7, prints a status
  line when it starts and at least every 20 seconds after. That means a
  restamp of `go/clib/` in each of the 31 components that have one. This
  repository's is tabnas/openapi#18, which merged, and the other thirty
  are the maintainer's rollout.

### 5. Decisions the maintainer has not taken

The review of the yaml repair found two, and the repair of Decision 37
four. None of the six blocks the release. Each was put to the
maintainer, the first two on 4 December, the next two on 5 December,
and the last two in the pull request of the repair, and none is taken.

- **Which engine moves, for a comment on a line of its own in JSON.**
  It is W15 of the plan: TypeScript and Rust read such a comment as
  text and refuse nothing, and Go passes it over. The engine's own
  record of divergences has the cause, deferred for a ruling, with two
  courses. Go may choose its matchers by the first character as
  TypeScript does, which is the fleet's default direction, and by
  Rust's example gives Go the misreading as well. Or TypeScript asks
  its table again once a matcher has moved the cursor, and Rust
  follows, which gives all three Go's reading. The repair is the
  engine's either way. [`DIVERGENCE.md`](../../DIVERGENCE.md) has what
  it does to a description, and the rows that pin it here fail when
  either course is taken.
- **Whether the published pages say where a comment is read.** They
  say that the base reading takes `//` and `/* */` for comments. They
  do not say that it takes one in fewer places than JSON with comments
  has one, which the table of W15 in the plan's section 2.3 lists. No
  page was changed for it.
- **Whether a second comparison is built.** It was put as a question
  for before the first release, which has passed without it. The check
  compares what a bundle resolves to with what its documents resolve
  to. Content that the bundle brings and the comparison does not come
  to is not compared: what only a mapping value or another locator
  names, and what is reached only through a part listed as `type`. Of
  the changes to a bundle that the check passes, about a third are
  there. Comparing brought content with its source would close it, and
  is not begun. The plan's section 11 has the figures, for this build
  and for the one before Decision 37, whose check sees less.
- **Whether a reference in a schema resource of the description that
  names the description by its URI stands as written.** The repair has
  it so. The build before it copied its target into the resource's
  definitions where it could, and where it could not, its bundle was
  not its own bundle. Kept as written, the reference is read only under
  the description's URI, as it was in the documents. The repair keeps
  it until the maintainer rules otherwise.
- **Whether a target that the bundle would read otherwise is left
  `outside`, or brought and listed.** Where a reference names a target
  in a document of another version, and the bundle would read the
  target otherwise than its own document did, the repair leaves the
  reference `outside`, naming the target in its own document, so the
  bundle is not whole. The build before it brought every such target
  and listed nothing. Bringing it and listing what is read otherwise
  as `type` would keep the bundle whole and say what it does not keep.
  Where the repair leaves more references `outside` than that build,
  that build's bundle passes the repair's check in 6,976 of 9,106
  generated sets, and there bringing the target loses nothing that the
  check sees. The plan's section 11 has the figures, in its newest
  block. The repair leaves such a reference `outside` until the
  maintainer rules otherwise.
- **Which text a locator has in a bundle of 2.0.** A Link's
  `operationRef`, or a discriminator's mapping value, in a document of
  3.0 or later that a description of 2.0 names: 2.0 has neither object,
  so the repair lists the object as `type`, and its text stands as
  written, where in the bundle it may name another place. The build
  before it wrote it to name what it named, in its own document, with
  an `outside` row. The check passes both, since it holds no text
  inside a part listed as `type`.
  `test/bundle/locator-in-an-object-its-version-has-not.json` pins the
  repair's text, which it keeps until the maintainer rules otherwise.

## The gates, and their last runs

"Verify your work" in `AGENTS.md` has the commands. The apidef gate's
`--extra` descriptions are the plan's G2 and the four definitions of
[`apidef-swap/definitions/`](apidef-swap/definitions/); the corpus fetch
leaves the G2 files under `.corpus/src/`:

```bash
node tools/apidef-gate.cjs ../apidef \
  --extra .corpus/src/oai-learn/examples/v2.0/yaml/{petstore-expanded,petstore,uber}.yaml \
    .corpus/src/oai-learn/examples/v3.0/{api-with-examples,callback-example,link-example,petstore-expanded,petstore,uspto}.yaml \
    .corpus/src/oai-learn/examples/v3.1/{non-oauth-scopes,webhook-example}.yaml \
    .corpus/src/github-json/descriptions/api.github.com/api.github.com.json \
    docs/design/apidef-swap/definitions/*.json
```

| Gate | Last run | Result |
|---|---|---|
| The suite, `npm test` in `ts/` | 1 January 2027 and 30 December, on the move to yaml 0.5.35; 30 December, on the branch of tabnas/openapi#23, with the change to how the apidef gate writes an output down; 28 December, on that branch, the change of item 2 on 524c385; 16 December, on the tree of tabnas/openapi#22 with the held change of item 2; 10 December, on that tree alone | on the move to yaml 0.5.35, 1,909 tests and the 11 of the prose gate, both times; on the branch of tabnas/openapi#23, 1,901 and 11 on 30 December and 1,884 and 11 on 28 December; all passing, on an install from the registry, which has `@tabnas/parser` 0.12.22, `@tabnas/json` 0.5.21 and `@tabnas/yaml` 0.5.35. On 16 December, 1,884 tests and the 11 of the prose gate with the held change, and 1,872 and 11 without it, all passing, on an install from the registry, which had `@tabnas/parser` 0.12.22, `@tabnas/json` 0.5.21 and `@tabnas/yaml` 0.5.34. On the move to yaml 0.5.35 Vale 3.22.0, built from source, finds no error in the gated pages, and every count `.vale.ini` records is what it reports |
| The Go module, in `go/` | 1 January 2027 and 30 December, on the move to yaml 0.5.35 | `go vet`, `go test ./...` and `gofmt -l` pass with the requirements from the module proxy, `parser/go` v0.12.22, `json/go` v0.5.21, `jsonic/go` v0.7.12, `yaml/go` v0.5.35 and `support/go` v0.3.9, the C library's contract tests among them. The race detector, the library's build for the host and admin's probe of its C ABI last ran on 4 December, on the tree of tabnas/openapi#18; `clib.yml` runs the first two on a pull request that changes `go/` |
| The Rust gate, `ci/rust/run.sh` | 1 January 2027 and 30 December, on the move to yaml 0.5.35 | on Rust 1.85, the crate's `rust-version`, with every crate from crates.io and every command `--locked`: the format check, the build, 41 tests, 12 doctests and clippy pass. No checkout beside this one is read |
| The crate as it would be published | 30 December, on the move to yaml 0.5.35 | `cargo publish --dry-run --locked` on Rust 1.85, on the manifest as committed, which `crates-release.yml` publishes as it is: seven files, `LICENSE` and `Cargo.lock` among them, verified by a build against the releases on crates.io |
| The apidef gate | 1 January 2027, on the move to yaml 0.5.35, at apidef 0aed72f, at version 11.10.0; 30 December, on the same, at apidef 36e4394, which is 11.8.0; the same day, on the branch of tabnas/openapi#23, at apidef 588b2e5, two commits past 11.7.0; 28 December, on that branch, at apidef 528d29d, which is 11.3.0; 16 December, with the held change of item 2, at apidef 3fc5d70, which is 10.1.0; 10 December, on the tree of tabnas/openapi#22 | on the move to yaml 0.5.35, this checkout's 0.1.2, with that yaml, against the 0.1.1 that apidef installs, with 0.5.34: on 1 January, 4,476 of 4,477 tests, one skipped as on apidef's `main`, and 156 of 156 definitions byte-identical; on 30 December, 4,088 of 4,089 and 155 of 155; the G2 descriptions and the four of `apidef-swap/definitions/` among them both times. On the branch of tabnas/openapi#23, on 30 December, with the same copies of this package: 4,021 of 4,022 tests, one skipped; 152 of 152 definitions byte-identical. On 28 December, this checkout's 0.1.2 in the candidate, and in the base the 0.1.1 that apidef's clone installed from the registry: 3,904 of 3,905 tests, one skipped as on apidef's `main`; 149 of 149 definitions byte-identical, the G2 descriptions and the four of `apidef-swap/definitions/` among them; apidef refuses one of them, the 3.1 webhook example, alike on both sides. On 16 December, this checkout's 0.1.2 in the candidate, and in the base the 0.1.1 that apidef's clone installed from the registry: 3,609 of 3,610 tests, one skipped as on apidef's `main`; 124 of 124 definitions byte-identical, and 128 of 128 with the four of `apidef-swap/definitions/`. With the base at ae09717, from before the import, and apidef's own resolver there: the same. The G2 descriptions were not given, since the worktree these runs were made from had no corpus. On 10 December, before apidef's merge, with apidef's branch at ad57958, which took the published package, against its merge base bf7b753: 3,418 of 3,419 tests, and 140 of 140 definitions byte-identical, the G2 descriptions and the four among them |
| The preset comparison | 30 December, on the move to yaml 0.5.35 | no difference: 167 shapes, 6,000 generated documents, 8,964 corpus documents with 13 that `parse` refuses, the 53 fixture rows, and the nine documents over 10 MB |
| Both corpus sweeps | 30 December, on the move to yaml 0.5.35 | no row of either ledger and no figure of either baseline moved: as [`docs/conformance.md`](../conformance.md) states, from the records in `test/corpus/` |
| The documents run | 30 December, on the move to yaml 0.5.35 | every figure as `test/corpus/documents.json` records it: 925 descriptions of four sources, each resolved from its own file with nothing left unresolved, and each bundle agreeing with its documents |
| The bundle generators | 5 December, on the tree of tabnas/openapi#19 | 1,000,000 sets: 100,000 each way of each of the five generators under seeds no build had had. Nine fail, all of the fifth generator, and the build before the repair, 0b80b81, fails each of them too. 200,000 more held the same bundles to the check before its last two repairs and to the final one, which fails none that the earlier one passes. The plan's section 11 has the tables, in its newest block |
| What the check sees | 5 December, on the tree of tabnas/openapi#19 | `tools/corpus/bundle-mutate.cjs` on 15,000 sets: the check fails 11,197 of 11,917 single changes to a bundle that passes, and the plan's section 11 says what the 720 are |

Between the T6 build and the repair of Decision 37, nothing in
`ts/src/` changed but where the error messages are declared, and an
instance holds the same messages and hints as before, byte for byte.
So no gate but the suite and the apidef gate was run again for the
restamp of 2 December, or for the promotion. The restamp at template v7
changes `go/clib/` and the two workflows of the C library, and nothing
that apidef loads: the suite and the Go checks ran for it.

The repair of Decision 37 changes `ts/src/bundle.ts`, and nothing else
of the package's source. The suite, the generators, the measure of the
check and the documents run ran for it. Neither sweep ran, nor the
apidef gate, nor the preset comparison: each reads `parse` and
`resolve`, which the repair does not touch, and apidef does not call
`bundle`. The Go and Rust implementations have no `bundle`, and nothing
of theirs changed.

The refresh of 9 December, tabnas/openapi#20, changes the source of no
implementation: the Go requirements, the Rust lockfile, the crate's
manifest and licence, and pages. The suite, the Go checks, the Rust gate
and the crate's dry run ran for it. Neither sweep ran, nor the apidef
gate, nor the preset comparison, nor the generators: nothing they read
changed. tabnas/openapi#21 changes one test, which the suite ran.

The change of 10 December, tabnas/openapi#22, moves every version site
to 0.1.2 and takes the crate's dependencies from crates.io, and changes
the source of no implementation but its `VERSION`. It touches the
crate's manifest and lockfile, the Rust gate, `ci.yml` and `rust.yml`,
and pages. The suite, the prose gate, the Go checks, the Rust gate and
the crate's dry run ran for it, and the apidef gate, on apidef's branch
once that took the published package. Neither sweep ran, nor the preset
comparison, nor the generators: nothing they read changed.

The apidef gate itself changed that day. It made its link in the
clone's own `node_modules`, only where nothing was there, and refused an
installed copy; once apidef's branch declared the package, `npm ci`
installed one, and the gate could not run. Its worktrees came to share a
`node_modules` of the gate's own, and the clone's was only read.
`ts/test/apidef-gate.test.ts` holds that, and its run that day was the
gate's first on a clone with the published package installed.

The change of item 2 changes the apidef gate alone:
`tools/apidef-gate.cjs`, its probe and its test, and pages. The suite
ran for it, and the gate, as the table has it, once on a change made to
fail it, and on a scratch clone with no copy, a link, a copy npm has no
record of and a copy put over npm's, each of which ends it with 2.
Nothing the package's source holds changed, so neither sweep ran, nor
the preset comparison, nor the generators, nor the Go and Rust checks.

The move to yaml 0.5.35 changes what `parse` reads, through the grammar
it is built on, and no code of the three implementations: in
`go/openapi.go` a comment alone. So every check of the table ran for it
but the last two, the bundle generators and what the check sees, which
work on trees that are already read. The two sweeps ran on a checkout
with the same package source, before the last commit of
tabnas/openapi#23 was under it. That commit changes the apidef gate and
pages alone.

This page is outside the prose gate. `ts/test/doc-examples.test.ts`
reads every page under `docs/`, and runs only a `js` block with a
`// =>` line in it, which this page has none of.

## Working with the maintainer

What the maintainer has asked for, that `AGENTS.md` does not say:

- Pull requests open ready for review, never as drafts. A merge, a
  release dispatch and a first publish wait on the maintainer's own
  word.
- Porting is deferred, and until it starts a reply does not raise the
  other two implementations.
- aless is set aside for now.
- A question that is the maintainer's to answer is put to the
  maintainer, and the work that does not wait on it goes on meanwhile.
  The four rulings of 4 December 2026 were answers to questions put
  that way, and so were the maintainer's choices of 10 and 16 December.

## The container this session ran in

Facts about one machine, not about the repository. Check yours:
`node --version`, `go version`, `rustup toolchain list`,
`command -v gh`.

- `node` was version 22, and a Node 24, which `engines` asks for, was
  installed beside it. The suite and the gates ran under Node 24.
- Rust 1.85, the crate's `rust-version`, was installed beside the
  stable toolchain, so `ci/rust/run.sh` ran on it. crates.io's API
  answered, which the crate's dry run needs.
- The machine had four cores and 15 GB. A run of 100,000 generated sets
  through `tools/corpus/bundle-sets.cjs` took five to eleven minutes,
  with three running at a time. The bundle suites,
  `dist-test/bundle.test.js` and `dist-test/bundle-spec.test.js`, took
  about 20 seconds, and `tools/corpus/bundle-mutate.cjs` 10 to 20
  seconds for 1,500 sets.
- A push to a branch worked, and so did one that changed
  `.github/workflows/`, which the two sessions before this one were
  refused. A push of a tag was not tried: it has failed with HTTP 403
  in every session so far.
- `gh api` served GitHub's REST API. GitHub's GraphQL API was refused,
  so `gh pr` and its kind did not work. A repository the session had
  not been given answered 403 until it was added to the session.
- This session watched the pull requests it opened. A pull request's
  events reach one session at a time, so a session that takes one over
  subscribes to it, and has its events once this session has stopped.
- admin, apidef, yaml, parser, jsonic, json, support and debug were
  cloned beside this repository, and the other repositories of the
  fleet's pull requests in a folder of their own. The apidef gate reads
  apidef's clone, and admin's scripts read admin's. Since
  tabnas/openapi#22 the Rust build reads none of them.
- The corpus was not fetched whole: only the sources of the documents
  run, and the two that the apidef gate needs, the OpenAPI Initiative's
  examples and GitHub's description, each fetched by itself.
- admin's `tasks/adopt-clib.sh --root DIR` refuses to run unless the
  repositories in `DIR` marked `COMPONENT` are the rows of
  `tasks/clib-rollout.tsv`. With only some checked out, a folder with a
  directory for each other row, each holding a `.tabnas-kind` that
  reads `COMPONENT`, and a link named `openapi` to this checkout, stood
  in for the fleet. admin's `tasks/clib-smoke.sh` takes the same
  `--root`, and with `--no-build` probes the C ABI of a library that
  `go/clib/build.sh` has already built.
- admin's `make test` runs the suite of every repository in the folder
  around it, and rewrote a lockfile of one of them in the minute it ran
  in an earlier session: it is not admin's own test. admin's own tools
  are tested by `port-deps.yml`: `node --test
  tasks/port-deps-template/port-deps.selftest.cjs tasks/port-deps.test.js
  tasks/adopt-port-deps.test.js tasks/ts-peers.test.js`.
- No release binary of Vale was to be had: apidef's install script was
  refused its download. `go install
  github.com/vale-cli/vale/v3/cmd/vale@v3.22.0` built this repository's
  version from source, as "Verify your work" in `AGENTS.md` says, and
  the same command with apidef's version builds apidef's. apidef's
  `Makefile` looks for Vale in `ts/node_modules/.bin`, so its prose gate
  was given the build: `make scan-prose VALE=<path>`.
