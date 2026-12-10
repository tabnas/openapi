# Handover

Written on 4 December 2026 by the session at
https://claude.ai/code/session_01U5hnDoZ2CRhGiY9rk6rRYF, so that a new
session can continue the work, and brought up to date on 5 December
for the repair of Decision 37, twice on 9 December: for apidef's
fifteenth merge, and for the repair's merge and what the first publish
needs, and on 10 December for the first publish and the maintainer's
rule that every port depends on published releases. It describes the
tree on `main` at 0bd03b8, from which 0.1.1 was published, with the
pull request that carries this revision of the page on it. It was written for tabnas/openapi#17, and
brought up to date the same day for the restamp of the C library,
tabnas/openapi#18, which merged. The session before it, at
https://claude.ai/code/session_01MCLq6PEWtD1wyGSAedxJPG, wrote the page
this one replaces.

Read [`AGENTS.md`](../../AGENTS.md) first. It is the guide to this
repository, and it loads by itself as `CLAUDE.md`. This page says only
where the work stands, what is open and in what order, and what the
guide does not say. A session that hands over rewrites this page.

## Where the work stands

- **The TypeScript package is built, but for its release.** T0 to T6 of
  [`typescript-plan.md`](typescript-plan.md) are done, all but T6's
  items 4 and 5: the release, and apidef's merge after it. The plan
  holds the record of every phase and every decision the maintainer
  has taken.
- **The restamp that the release needs is merged, and its workflows are
  live.** The restamp merged on 2 December 2026, as tabnas/openapi#15
  and tabnas/admin#171. Seven of its workflow files were staged in
  `ci/workflows/`, since the session that wrote them could not push
  `.github/workflows/`. This session's push of them was accepted, and
  they were promoted on 4 December 2026, as tabnas/openapi#17. Each is
  admin's text for this repository, byte for byte, and the live
  `release.yml` asks npm about `@tabnas/openapi`.
  [`ci/README.md`](../../ci/README.md) has the record.
- **The C library is at admin's template v7**, by tabnas/openapi#18,
  which merged on 4 December 2026. Its build script says what it is building
  when it starts, and how long it has been at it while a target
  compiles. The dry run of admin's `tasks/adopt-clib.sh`, at admin's
  `main` (e75adb0), finds this repository current.
- **npm has 0.1.1, and nothing else is published.** The maintainer
  published `@tabnas/openapi` 0.1.1 by hand on 10 December 2026, from
  0bd03b8, which `ts/v0.1.1` names; npm also holds a `0.0.0-stage`
  from the same hour. At that commit only the two TypeScript version
  sites said 0.1.1, so `go/v0.1.1` would have released a Go module
  whose `VERSION` says 0.1.0, which the Go proxy would keep for good.
  So 0.1.1 is npm's alone, and the pull request that carries this page
  moves every version site to 0.1.2, with which Go and the crate are
  first released. crates.io has no `tabnas-openapi`, and the push of
  `ts/v0.1.1` started a `release.yml` run that met no trusted
  publisher and published nothing. Item 1 below has the steps, in
  order.
- **Every port depends on published releases**, by the maintainer's
  instruction of 10 December 2026: "for all ports, ts,go,rs, each repo
  MUST use public published versions of deps". It is the third core
  principle of [`AGENTS.md`](../../AGENTS.md), and admin ADR-34 records
  it. The pull request that carries this page brings the crate to it:
  `rs/Cargo.toml` takes every tabnas crate from crates.io at its latest
  release, where it took them by path from sibling checkouts;
  `ci/rust/run.sh` runs `--locked` and reads no sibling; `rust.yml`
  clones nothing; and `ci.yml` passes the shared workflow no `deps`, so
  the TypeScript and Go jobs install from npm and the module proxy. The
  crate's suite and its doctests pass against the releases, on the
  MSRV. The rest of the fleet is brought to the rule in pull requests
  of its own.
- **apidef's branch is level with apidef 9.0.0**, at bf7b753, since
  10 December 2026, and takes the published package: its
  `ts/package.json` declares the peer `"@tabnas/openapi": ">=0.1.1"`,
  and its lock installs 0.1.1 from the registry. The pull request's
  seven checks pass for the first time, its four build jobs on Ubuntu
  and Windows among them (apidef runs its macOS jobs only nightly),
  and the apidef gate passes there. Of the two commits apidef's `main`
  gained since 519dead, voxgig/apidef#277, which describes each
  security scheme, and the release of 9.0.0, neither touches the parse
  stage, and the merge conflicted in the one source map. 8.40.0
  refuses a definition with no `paths`, so the OpenAPI Initiative's
  webhook example, which has none, is refused on both sides alike, and
  the gate compares it as the same refusal.
- **The three repairs are merged.** The maintainer ruled for each on 4
  December 2026: Decision 37 here, W14 in tabnas/yaml, and two changes
  in admin. The last two merged that day, and the repair of Decision 37
  on 9 December 2026, as tabnas/openapi#19, each on the maintainer's
  word. Item 3 below says what each left to follow.
- **Porting is deferred** until the TypeScript version is finished, by
  the maintainer's direction. [`porting-brief.md`](porting-brief.md) is
  what a port is held to, with the default each option should have when
  porting starts.

## What is open, in order

### 1. The release of 0.1.2

It is the maintainer's: a release dispatch and a crate's first publish
wait on the maintainer's word. The maintainer chose this course on
10 December 2026: 0.1.2 everywhere, with 0.1.1 left npm's alone. The
steps are in this order, each on the one before:

1. **The pull request that carries this page merges.** It moves every
   version site to 0.1.2, so the version tests pass on `main` again:
   `ts/v0.1.1` moved the TypeScript sites alone. Nothing else merges
   between this step and step 3, which tags the head of `main`.
2. **npm's trusted publisher**, from admin, with npm 11.15.0 or later
   and a login with two-factor authentication:
   `rollout/setup-npm-trusted-publishing.sh --apply openapi`. Without
   it the publish step of `release.yml` has no publisher to exchange
   its token with, as the run that the push of `ts/v0.1.1` started
   found.
3. **`release.yml` dispatched on `main` with `go` false.** It publishes
   0.1.2 to npm over OIDC and writes `ts/v0.1.2` at the head of `main`,
   which is the commit npm records as the package's `gitHead`.
4. **The crate, by hand, from admin**, with Podman or Docker and a
   crates.io token:
   `tasks/crates/publish-first.sh openapi tabnas-openapi ts/v0.1.2`
   is a dry run, and the same with `--publish` publishes. It builds the
   crate from that tag. Its manifest names only crates.io versions, so
   the rewrite it takes from `crates-release.yml` finds nothing to
   change, and the verification build runs `--locked` on the committed
   lock. Then the crate's trusted-publisher entries, which need the
   crate to exist: `tasks/crates/tp-create.sh rest` makes its two, for
   `release.yml` and `crates-release.yml`, and reports the other
   crates' entries as already there.
5. **`release.yml` dispatched on `main` with `go` true.** npm has 0.1.2,
   so the run publishes nothing there. It writes `go/v0.1.2` at the
   commit of `ts/v0.1.2`, whatever has merged since, attaches the C
   library to a GitHub Release, and its `crates` job finds 0.1.2 on
   crates.io and publishes nothing.
6. **The check** in the last step of "Releasing" in `AGENTS.md`: npm's
   `gitHead` and both tags name the one commit.

From then on a release is the org's standard one, as "Releasing" in
`AGENTS.md` has it. Admin's `publish.sh` lists this repository in its
release order, and the comment above the list says why a release wave
must not reach it before the first publish. Until step 5 is done, a
wave names its repositories.

apidef's merge, item 2, waits on none of these steps: npm's 0.1.1 is
what its branch needs.

### 2. apidef's merge, after the publish

voxgig/apidef#230 is apidef's side of the swap:
[`apidef-swap/`](apidef-swap/README.md) describes it. apidef's CI
installs published packages, and until 10 December 2026 its build jobs
failed by design, on `TS2307: Cannot find module '@tabnas/openapi'`,
since apidef's `ts/package.json` did not declare the package.

The maintainer instructed the manifest change that day, now that npm
has 0.1.1, and the branch carries it: apidef's `ts/package.json`
declares the peer `"@tabnas/openapi": ">=0.1.1"`, and drops its
`@tabnas/jsonic` and `@tabnas/yaml` peers, which the branch no longer
imports. The lock and `docs/reference/pipeline.md` in apidef changed
with it. The build jobs install the published package like any other,
and pass. The pull request can merge on the maintainer's word; a
release of apidef follows it, and that is the maintainer's too.

The branch names `reading: 'base'` where the parse stage calls the
reader, so the change of default the plan has for when porting starts
(Decision 21) cannot move apidef's output.

**Until then the branch is kept level with apidef's `main`**, which
moves most days. The branch is `claude/jolly-maxwell-jhjgus`, and it is
the pull request's head. A session whose own instructions name another
branch needs the maintainer's word to push to it. The maintainer gave
that word to this session on 4 December 2026, with the instruction to
merge `main` into the branch again whenever the pull request is in
conflict.

There have been fifteen merges so far. One that conflicts has done so
in one file each time but once: a source map that the build writes,
`ts/dist-test/tsv.test.js.map`. The once was on 25 November, in
`ts/src/parse.ts`, when apidef's `main` gained a step of its parse
stage. With apidef cloned beside this repository, this repository
built (`npm run build` in `ts/`), and Node 24:

```bash
cd ../apidef
git checkout claude/jolly-maxwell-jhjgus && git fetch origin main
git merge --no-ff --no-commit origin/main     # never a rebase: the branch is shared
git diff --name-only --diff-filter=U          # expect the one source map, and nothing else
(cd ts && npm ci)                             # when the merge changes the manifest or the lockfile
(cd ts && npx tsc --build src test --force)   # the map is the rebuild's own
git add ts/dist-test/tsv.test.js.map
git commit -m "Merge main (<version>, at <commit>) into the switch to @tabnas/openapi"
(cd ts && npm run build) && git status --short   # a plain rebuild leaves nothing to commit
make check-model && make comments && make deps && make all
```

Stop if anything but a file under `ts/dist/` or `ts/dist-test/`
conflicts: that is a change to the parse stage, which the gate's
comparison has to see. Then run the apidef gate from here (below), push
the branch, and bring the pull request's description up to date: its
count of commits and merges, a paragraph for the merges of the month,
and the figures of the new run. A bullet of T6's record in
[`typescript-plan.md`](typescript-plan.md) follows, in a pull request
here. apidef's commits carry no trailer that names a tool.

A pull request's events go to one session at a time. This session's
call to subscribe to voxgig/apidef#230 was refused each time it was
made, before its push and after, so it read the pull request's checks
by hand.

### 3. The three repairs

The maintainer ruled on each on 4 December 2026, and this session began
all three. Each is a pull request of its own. Two merged that day, on
the maintainer's word, after tabnas/openapi#17 and in this order:
tabnas/yaml#157, then tabnas/admin#173. The order was for this
repository's CI, which builds against the yaml repository's `main`.
Decision 37 merged on 9 December 2026, as tabnas/openapi#19.

- **Decision 37, here.** Before the repair, a bundle of documents of
  more than one version did not keep its meaning where the two
  versions' object models read a place differently. The ruling: repair
  it now, by treating such a place as `bundle` treats a part that a
  reference typed, held to the generators and to the documents run.
  The repair is merged, and of the package's source it changes
  `ts/src/bundle.ts` alone. A fourth generator writes such sets, and a
  fifth is from an independent review. Four independent reviews read
  the repair as it grew, the last with a second pass over its answers.
  The plan's section 11, in its blocks on Decision 37, says what each
  found and what holds it.
  What a new session needs of it:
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
    beside it, and that a row for a reference or a locator, and a
    row of `dialects`, is at its place. The other rows are taken at
    their word, which matters most for a bundle that another
    implementation writes.
    `tools/corpus/bundle-mutate.cjs` measures what the check sees of
    a bundle, and what it does not.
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
    check in 6,976 of those. Item 4 puts the choice to the maintainer.
- **W14, in tabnas/yaml.** Under the base reading a flow collection
  after a `/* */` comment is misread. The ruling: repair it in the yaml
  repository, in every implementation there, with shared fixtures, as a
  pull request there. That is tabnas/yaml#157, which merged on
  4 December 2026, as 6db88af of that repository. No release has it: a
  release of `@tabnas/yaml` waits on the maintainer's word. One thing
  was done here ahead of the merge, in tabnas/openapi#17:
  `ts/test/hostile.test.ts` held a size that followed the misreading,
  and holds a bound that both readings meet. After a release, three
  things follow here: cases 9 and 10 of `test/long/parse.json`, and
  that test, can hold what they count; the gotcha in `AGENTS.md` and
  the paragraphs of the plan's section 2.3 are rewritten; and the peer
  floor moves to that release if a test here comes to need the
  repaired reading, which `tools/peer-floors.cjs` measures.
- **Two changes in admin**, in one pull request there, tabnas/admin#173,
  which merged on 4 December 2026, as e75adb0 of admin.
  `check_ci_promotion` in admin's `scripts/verify.sh` read `ci/*.yml`
  only, so the seven files this repository staged in `ci/workflows/`
  went unreported by it: it reads both now. And the C library's build
  script printed nothing while a target compiled: from
  `tasks/clib-template/build.sh.tmpl` at template v7 it prints a status
  line when it starts and at least every 20 seconds after. That means a
  restamp of `go/clib/` in each of the 31 components that have one.
  This repository's is tabnas/openapi#18, which merged, and the other
  thirty are the maintainer's rollout. The review thread on
  tabnas/openapi#15 that asked for the status output is answered, and
  was resolved on 4 December 2026.

### 4. Decisions the maintainer has not taken

The four the page before this one listed were taken on 4 December
2026, and are the repairs above. The review of the yaml repair found
two more, and the repair of Decision 37 four. None of the six blocks
the release. Each was put to the maintainer, the first two on
4 December, the next two on 5 December, and the last two in the pull
request of the repair, and none is taken.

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
- **Whether a second comparison is built before the first release.** The
  check compares what a bundle resolves to with what its documents
  resolve to. Content that the bundle brings and the comparison does not
  come to is not compared: what only a mapping value or another locator
  names, and what is reached only through a part listed as `type`. Of
  the changes to a bundle that the check passes, about a third are
  there. Comparing brought content with its source would close it, and
  is not begun. The plan's section 11 has the figures, for this build
  and for the one before Decision 37, whose check sees less.
- **Whether a reference in a schema resource of the description that
  names the description by its URI stands as written.** The repair has
  it so. The build before it copied its target into the resource's
  definitions where it could, and where it could not, its bundle was not
  its own bundle. Kept as written, the reference is read only under the
  description's URI, as it was in the documents. The repair keeps it
  until the maintainer rules otherwise.
- **Whether a target that the bundle would read otherwise is left
  `outside`, or brought and listed.** Where a reference names a target
  in a document of another version, and the bundle would read the target
  otherwise than its own document did, the repair leaves the reference
  `outside`, naming the target in its own document, so the bundle is not
  whole. The build before it brought every such target and listed
  nothing. Bringing it and listing what is read otherwise as `type`
  would keep the bundle whole and say what it does not keep. Where the
  repair leaves more references `outside` than that build, that build's
  bundle passes the repair's check in 6,976 of 9,106 generated sets, and
  there bringing the target loses nothing that the check sees. The
  plan's section 11 has the figures, in its newest block. The repair
  leaves such a reference `outside` until the maintainer rules
  otherwise.
- **Which text a locator has in a bundle of 2.0.** A Link's
  `operationRef`, or a discriminator's mapping value, in a document of
  3.0 or later that a description of 2.0 names: 2.0 has neither object,
  so the repair lists the object as `type`, and its text stands as
  written, where in the bundle it may name another place. The build
  before it wrote it to name what it named, in its own document, with an
  `outside` row. The check passes both, since it holds no text inside a
  part listed as `type`.
  `test/bundle/locator-in-an-object-its-version-has-not.json` pins the
  repair's text, which it keeps until the maintainer rules otherwise.

## The gates, and their last runs

"Verify your work" in `AGENTS.md` has the commands. The apidef gate's
`--extra` descriptions are the plan's G2 and the four definitions of
[`apidef-swap/definitions/`](apidef-swap/definitions/); the corpus fetch
leaves the G2 files under `.corpus/src/`:

```bash
node tools/apidef-gate.cjs ../apidef --base "$(git -C ../apidef merge-base HEAD origin/main)" \
  --extra .corpus/src/oai-learn/examples/v2.0/yaml/{petstore-expanded,petstore,uber}.yaml \
    .corpus/src/oai-learn/examples/v3.0/{api-with-examples,callback-example,link-example,petstore-expanded,petstore,uspto}.yaml \
    .corpus/src/oai-learn/examples/v3.1/{non-oauth-scopes,webhook-example}.yaml \
    .corpus/src/github-json/descriptions/api.github.com/api.github.com.json \
    docs/design/apidef-swap/definitions/*.json
```

| Gate | Last run | Result |
|---|---|---|
| The suite, `npm test` in `ts/` | 10 December, on this pull request's tree | 1,868 tests and the 11 of the prose gate, all passing, on an install from the registry, which has `@tabnas/parser` 0.12.22, `@tabnas/json` 0.5.21 and `@tabnas/yaml` 0.5.34. Vale 3.22.0, built from source, finds no error in the gated pages, and every count `.vale.ini` records is what it reports |
| The Go module, in `go/` | 10 December, on this pull request's tree | `go vet`, `go test ./...` and `gofmt -l` pass with the requirements from the module proxy, `parser/go` v0.12.22, `json/go` v0.5.21, `jsonic/go` v0.7.12, `yaml/go` v0.5.34 and `support/go` v0.3.9, the C library's contract tests among them. The race detector, the library's build for the host and admin's probe of its C ABI last ran on 4 December, on the tree of tabnas/openapi#18; `clib.yml` runs the first two on a pull request that changes `go/` |
| The Rust gate, `ci/rust/run.sh` | 10 December, on this pull request's tree | on Rust 1.85, the crate's `rust-version`, with every crate from crates.io and every command `--locked`: the format check, the build, 41 tests, 12 doctests and clippy pass. No checkout beside this one is read |
| The crate as it would be published | 10 December, on this pull request's tree | `cargo publish --dry-run --locked` on Rust 1.85, on the manifest as committed, which `crates-release.yml` publishes as it is: seven files, `LICENSE` and `Cargo.lock` among them, verified by a build against the releases on crates.io |
| The apidef gate | 10 December, apidef ad57958 against bf7b753, on this pull request's tree, with the published 0.1.1 installed in apidef's clone | 3,418 of 3,419 tests, one skipped as on apidef's `main`; 140 of 140 definitions byte-identical, the webhook example among them as the same refusal on both sides; apidef loads this checkout, and its clone is left as it was |
| The preset comparison | 26 November, on T6's build | no difference: 167 shapes, 6,000 generated documents, 8,964 corpus documents with 13 that `parse` refuses, the 53 fixture rows, and the nine documents over 10 MB |
| Both corpus sweeps | 26 November, on T6's build | as [`docs/conformance.md`](../conformance.md) states, from the records in `test/corpus/` |
| The documents run | 5 December, on the tree of tabnas/openapi#19 | every figure as `test/corpus/documents.json` records it: 925 descriptions of four sources, each resolved from its own file with nothing left unresolved, and each bundle agreeing with its documents |
| The bundle generators | 5 December, on the tree of tabnas/openapi#19 | 1,000,000 sets: 100,000 each way of each of the five generators under seeds no build had had. Nine fail, all of the fifth generator, and the build before the repair, 0b80b81, fails each of them too. 200,000 more held the same bundles to the check before its last two repairs and to the final one, which fails none that the earlier one passes. The plan's section 11 has the tables, in its newest block |
| What the check sees | 5 December, on the tree of tabnas/openapi#19 | `tools/corpus/bundle-mutate.cjs` on 15,000 sets: the check fails 11,197 of 11,917 single changes to a bundle that passes, and the plan's section 11 says what the 720 are |

Between the T6 build and the repair of Decision 37, nothing in
`ts/src/` changed but where the error messages are declared, and an
instance holds the same messages and hints as before, byte for byte.
So no gate but the suite and the apidef gate was run again for the
restamp of 2 December, or for the promotion.
The restamp at template v7 changes `go/clib/` and the two workflows of
the C library, and nothing that apidef loads: the suite and the Go
checks ran for it.

The repair of Decision 37 changes `ts/src/bundle.ts`, and nothing else
of the package's source. The suite, the generators, the measure of the
check and the documents run ran for it. Neither sweep ran, nor the
apidef gate, nor the preset comparison: each reads `parse` and
`resolve`, which the repair does not touch, and apidef does not call
`bundle`. The Go and Rust implementations have no `bundle`, and
nothing of theirs changed.

The refresh of 9 December changes the source of no implementation:
the Go requirements, the Rust lockfile, the crate's manifest and
licence, and pages. The suite, the Go checks, the Rust gate and the
crate's dry run ran for it. Neither sweep ran, nor the apidef gate,
nor the preset comparison, nor the generators: nothing they read
changed.

The change of 10 December moves every version site to 0.1.2 and
takes the crate's dependencies from crates.io, and changes the source
of no implementation but its `VERSION`. It touches the crate's
manifest and lockfile, the Rust gate, `ci.yml` and `rust.yml`, and
pages. The suite, the prose gate, the Go checks, the Rust gate and the
crate's dry run ran for it, and the apidef gate, on apidef's branch
once that took the published package. Neither sweep ran, nor the
preset comparison, nor the generators: nothing they read changed.

The apidef gate itself changed that day. It made its link in the
clone's own `node_modules`, only where nothing was there, and refused
an installed copy; once apidef's branch declared the package, `npm ci`
installed one, and the gate could not run. Its worktrees now share a
`node_modules` of the gate's own, and the clone's is only read.
`ts/test/apidef-gate.test.ts` holds that, and the run in the table is
the gate's first on a clone with the published package installed.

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
  that way, and T6's record in the plan has them.

## The container this session ran in

Facts about one machine, not about the repository. Check yours.

- `node` was version 22, and Node 24, which `engines` asks for, was at
  `/opt/node24/bin`. The suite and the gates ran under Node 24.
- Rust 1.85, the crate's `rust-version`, was installed beside the
  stable toolchain, so `ci/rust/run.sh` ran on it. crates.io's API
  answered, which the crate's dry run needs.
- The machine had four cores and 15 GB. A run of 100,000 generated
  sets through `tools/corpus/bundle-sets.cjs` took five to eleven
  minutes, with three running at a time. The bundle suites,
  `dist-test/bundle.test.js` and `dist-test/bundle-spec.test.js`, took
  about 20 seconds, and `tools/corpus/bundle-mutate.cjs` 10 to 20
  seconds for 1,500 sets.
- A push to a branch worked, and so did one that changed
  `.github/workflows/`, which the two sessions before this one were
  refused. A push of a tag was not tried: it has failed with HTTP 403
  in every session so far.
- `gh api` served GitHub's REST API. GitHub's GraphQL API was refused,
  so `gh pr` and its kind did not work.
- admin, apidef, yaml, parser, jsonic, json, support and debug were
  cloned beside this repository. The apidef gate reads apidef's clone,
  and admin's scripts read admin's. Since 10 December the Rust build
  reads none of them: it takes every crate from crates.io.
- The corpus was not fetched whole. The apidef gate needs only two of
  its sources, the OpenAPI Initiative's examples and GitHub's
  description, which were fetched by themselves.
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
  `Makefile` looks for Vale in `ts/node_modules/.bin`, so its prose
  gate was given the build: `make scan-prose VALE=<path>`.
