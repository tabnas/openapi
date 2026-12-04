# Handover

Written on 4 December 2026 by the session at
https://claude.ai/code/session_01MCLq6PEWtD1wyGSAedxJPG, so that a new
session can continue the work. It describes `main` at 841959e.

Read [`AGENTS.md`](../../AGENTS.md) first. It is the guide to this
repository, and it loads by itself as `CLAUDE.md`. This page says only
where the work stands, what is open and in what order, and what the
guide does not say. A session that hands over rewrites this page.

## Where the work stands

- **The TypeScript package is built, but for its release.** T0 to T6 of
  [`typescript-plan.md`](typescript-plan.md) are done, all but T6's
  items 4 and 5: the release, and apidef's merge after it. T6's items
  1, 2, 3 and 6 merged as tabnas/openapi#14 on 27 November 2026. The
  plan holds the record of every phase and every decision the
  maintainer has taken.
- **The restamp that the release needs merged on 2 December 2026**, as
  tabnas/openapi#15 and tabnas/admin#171. The C library is stamped as
  `libtabnasopenapi`, `tabnas.plugin.json` is generated, and admin
  names this repository in its templates, its tables and its release
  order.
- **Seven workflow files are staged in `ci/workflows/`, and are not
  live.** The session that wrote them could not push
  `.github/workflows/`: its token had no `workflow` scope. The live
  `release.yml` is still the one of the template this repository was
  made from, and asks npm about `@tabnas/zon`, so it must not be
  dispatched. [`ci/README.md`](../../ci/README.md) lists the seven.
- **Nothing is published.** npm has no `@tabnas/openapi`, this
  repository has no tag, and its version sites say 0.1.0.
- **Porting is deferred** until the TypeScript version is finished, by
  the maintainer's direction. [`porting-brief.md`](porting-brief.md) is
  what a port is held to, with the default each option should have when
  porting starts.

## What is open, in order

### 1. apidef's branch is in conflict with apidef's `main`

voxgig/apidef#230 is apidef's side of the swap:
[`apidef-swap/`](apidef-swap/README.md) describes it. It is not to
merge until after this package's first release, and its six build jobs
fail by design until then, on `TS2307: Cannot find module
'@tabnas/openapi'`. A comment on the pull request says so, so a new
failure of that kind needs no second comment.

The branch, `claude/jolly-maxwell-jhjgus`, was level with apidef's
`main` at c9ff187 on 27 November. apidef's `main` has since moved 22
commits, to 3edaf0d, which is 8.38.0, and GitHub reports the pull
request in conflict. A trial merge conflicts in one file, a source map
that the build writes, `ts/dist-test/tsv.test.js.map`, as each of the
twelve merges before it did. The merge also brings a change to apidef's
`ts/package.json` and its lockfile, so its `node_modules` has to be
installed again.

A pull request's events go to one session at a time, so this session
unsubscribed from it, for the next one to subscribe. The unsubscribe
warned that this session may still hold the events under another name
for the repository. If the next session is told that another session
holds them, ending this one frees them.
The pull request's head is the branch above. A session whose own
instructions name another branch needs the maintainer's word to push to
this one.

Then, with apidef cloned beside this repository, this repository built
(`npm run build` in `ts/`), and Node 24:

```bash
cd ../apidef
git checkout claude/jolly-maxwell-jhjgus && git fetch origin main
git merge --no-ff --no-commit origin/main     # never a rebase: the branch is shared
git diff --name-only --diff-filter=U          # expect the one source map, and nothing else
(cd ts && npm ci)
ln -s ../../../../openapi/ts ts/node_modules/@tabnas/openapi   # npm ci removes the link
(cd ts && npx tsc --build src test --force)   # the map is the rebuild's own
git add ts/dist-test/tsv.test.js.map
git commit -m "Merge main (8.38.0, at 3edaf0d) into the switch to @tabnas/openapi"
(cd ts && npm run build) && git status --short   # a plain rebuild leaves nothing to commit
make check-model && make comments && make deps && make all
```

Stop if anything but a file under `ts/dist/` or `ts/dist-test/`
conflicts: that is a change to the parse stage, which the gate's
comparison has to see. Then run the apidef gate from here (below), push
the branch, and bring the pull request's description up to date: its
count of commits and merges, a paragraph for the merges of this month,
and the figures of the new run. The apidef bullet of T6's record in
[`typescript-plan.md`](typescript-plan.md) follows, in a pull request
here.

### 2. The staged workflows are promoted

That is the maintainer's: it needs a token with the `workflow` scope,
which no session has had. From admin it is one command:

```bash
rollout/apply-ci-folders.sh --apply openapi
```

It copies each file to `.github/workflows/` and deletes the staged copy.
When it has run, take the staging out of the pages, in one pull
request: the section "Staged, waiting for promotion" of
`ci/README.md`, the paragraph of `AGENTS.md` that says seven workflows
are staged, in "Releasing", and the one in "CI", and the phrase in T6's
record of the plan. Check that the live `release.yml` no longer names
`@tabnas/zon`, and that admin's `tasks/adopt-clib.sh` finds this
repository current.

### 3. The first publish

Also the maintainer's. The first publish of a new package is by hand,
and its trusted publisher follows (admin ADR-5). The crate needs a
first publish of its own (admin `docs/crates-maintainer-steps.md`).
After both, a release is a dispatch of `release.yml`, and its `go` input
decides what it releases: "Releasing" in `AGENTS.md` has the steps and
the check that fails when a tag names the wrong commit.

Admin's `publish.sh` lists this repository in its release order, and the
comment above the list says why a release wave must not reach it before
the first publish and the promotion: it would take 0.1.0 for the top
version and release 0.1.1. Until then, a wave names its repositories.

### 4. apidef's merge, after the publish

apidef's CI installs published packages, so voxgig/apidef#230 merges
after the first release. Before it can, apidef's `ts/package.json` has
to declare `@tabnas/openapi`, and what becomes of its `@tabnas/jsonic`
and `@tabnas/yaml` entries has to be decided: the branch no longer
imports either. Both are dependency changes, and wait for the
maintainer's instruction. `docs/reference/pipeline.md` in apidef changes
with the manifest.

The branch names `reading: 'base'` where the parse stage calls the
reader, so the change of default the plan has for when porting starts
(Decision 21) cannot move apidef's output.

### 5. Decisions the maintainer has not taken

- **A heartbeat in the C library's build script.** `build.sh` prints
  nothing while a target compiles. An automated review of
  tabnas/openapi#15 found it, and its thread is answered and left open.
  The script is admin's stamp, the same bytes in every component, so a
  heartbeat belongs in `tasks/clib-template/build.sh.tmpl` with a new
  template version and a restamp of every component.
- **Decision 37:** a bundle of documents of more than one version does
  not keep its meaning, where the two object models read a place
  differently. The plan and [the reference](../../ts/doc/reference.md)
  say what is not kept.
- **W14:** under the base reading, a flow collection after a `/*`
  comment that runs over a line break is misread. It is the yaml
  grammar's, recorded and not repaired.
- **A gap in admin's verification:** `check_ci_promotion` in admin's
  `scripts/verify.sh` reads `ci/*.yml` only, so files staged in
  `ci/workflows/`, as this repository's are, go unreported by it. Its
  WORKFLOWS and CLIB checks report them all the same. Noted in
  tabnas/admin#171 and left alone.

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
| The suite, `npm test` in `ts/` | 27 November, on the tree `main` has now | 1,736 tests and the 11 of the prose gate, all passing |
| The apidef gate | 27 November, apidef 61f7cda against c9ff187 | 2,854 of 2,855 tests, one skipped as on apidef's `main`; 122 of 122 definitions byte-identical |
| The preset comparison | 26 November, on T6's build | no difference: 167 shapes, 6,000 generated documents, 8,964 corpus documents with 13 that `parse` refuses, the 53 fixture rows, and the nine documents over 10 MB |
| Both corpus sweeps and the documents run | 26 November, on T6's build | as [`docs/conformance.md`](../conformance.md) states, from the records in `test/corpus/` |
| The bundle generators | 26 November, on T6's build | 500,000 sets, none failing: "Bundling" in `AGENTS.md` names the seeds |

Nothing in `ts/src/` has changed since the T6 build but where the error
messages are declared, and an instance holds the same messages and
hints as before, byte for byte. So no gate but the suite and the apidef
gate was run again for the restamp.

## Working with the maintainer

What the maintainer has asked for, that `AGENTS.md` does not say:

- Pull requests open ready for review, never as drafts. A merge, a
  release dispatch and a first publish wait on the maintainer's own
  word.
- Porting is deferred, and until it starts a reply does not raise the
  other two implementations.
- aless is set aside for now.

## The container this session ran in

Facts about one machine, not about the repository. Check yours.

- `node` was version 22, and Node 24, which `engines` asks for, was at
  `/opt/node24/bin`. The suite and the gates ran under Node 24.
- A push to a branch worked. A push of a tag failed with HTTP 403, and
  a push that changed `.github/workflows/` was refused for the missing
  `workflow` scope.
- The GitHub tools of the session were retired while it ran, and
  `gh api` then served GitHub's REST API. GitHub's GraphQL API was
  refused, so `gh pr` and its kind did not work.
- admin, apidef, expr, parser, yaml and json were cloned beside this
  repository, as the gates and admin's scripts expect.
- admin's `tasks/adopt-clib.sh --root DIR` refuses to run unless the
  repositories in `DIR` marked `COMPONENT` are the rows of
  `tasks/clib-rollout.tsv`. With only some checked out, a folder with a
  directory for each other row, each holding a `.tabnas-kind` that
  reads `COMPONENT`, and a link named `openapi` to this checkout, stood
  in for the fleet.
- admin's `make test` runs the suite of every repository in the folder
  around it, and rewrote a lockfile of one of them in the minute it ran
  here: it is not admin's own test. admin's own tools are tested by
  `port-deps.yml`: `node --test
  tasks/port-deps-template/port-deps.selftest.cjs tasks/port-deps.test.js
  tasks/adopt-port-deps.test.js tasks/ts-peers.test.js`, 212 tests on 27
  November.
