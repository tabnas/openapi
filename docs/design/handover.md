# Handover

Written on 4 December 2026 by the session at
https://claude.ai/code/session_01U5hnDoZ2CRhGiY9rk6rRYF, so that a new
session can continue the work. It describes the tree of the pull
request that carries it, on `main` at 0b92869. The session before it,
at https://claude.ai/code/session_01MCLq6PEWtD1wyGSAedxJPG, wrote the
page this one replaces.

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
  `.github/workflows/`. This session's push of them was accepted, so
  the pull request that carries this page promotes them. Each is
  admin's text for this repository, byte for byte, the live
  `release.yml` asks npm about `@tabnas/openapi`, and the dry run of
  admin's `tasks/adopt-clib.sh` finds this repository current.
  [`ci/README.md`](../../ci/README.md) has the record.
- **Nothing is published.** npm has no `@tabnas/openapi`, this
  repository has no tag, and its version sites say 0.1.0.
- **apidef's branch is level with apidef's `main`** at 3edaf0d, which
  is apidef 8.38.0, since 4 December 2026. The apidef gate passes
  there, and voxgig/apidef#230 is not in conflict.
- **Three repairs are in hand**, each by a ruling of the maintainer of
  4 December 2026: Decision 37 here, W14 in tabnas/yaml, and two
  changes in admin. Item 3 below says where each stands.
- **Porting is deferred** until the TypeScript version is finished, by
  the maintainer's direction. [`porting-brief.md`](porting-brief.md) is
  what a port is held to, with the default each option should have when
  porting starts.

## What is open, in order

### 1. The first publish

It is the maintainer's. The first publish of a new package is by hand,
and its trusted publisher follows (admin ADR-5). The crate needs a
first publish of its own (admin `docs/crates-maintainer-steps.md`).
After both, a release is a dispatch of `release.yml`, and its `go` input
decides what it releases: "Releasing" in `AGENTS.md` has the steps and
the check that fails when a tag names the wrong commit.

Admin's `publish.sh` lists this repository in its release order, and the
comment above the list says why a release wave must not reach it before
the first publish: it would take 0.1.0 for the top version and release
0.1.1. Until then, a wave names its repositories.

### 2. apidef's merge, after the publish

voxgig/apidef#230 is apidef's side of the swap:
[`apidef-swap/`](apidef-swap/README.md) describes it. apidef's CI
installs published packages, so it merges after the first release, and
its six build jobs fail by design until then, on `TS2307: Cannot find
module '@tabnas/openapi'`. A comment on the pull request says so, so a
new failure of that kind needs no second comment.

Before it can merge, apidef's `ts/package.json` has to declare
`@tabnas/openapi`, and what becomes of its `@tabnas/jsonic` and
`@tabnas/yaml` entries has to be decided: the branch no longer imports
either. Both are dependency changes, and wait for the maintainer's
instruction. `docs/reference/pipeline.md` in apidef changes with the
manifest.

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

There have been thirteen merges so far. One that conflicts has done so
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
ln -s ../../../../openapi/ts ts/node_modules/@tabnas/openapi   # npm ci removes the link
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

### 3. The repairs in hand

The maintainer ruled on each on 4 December 2026, and this session began
all three. Each is a pull request of its own. Where one of them is not
open when this page is read, its work was not pushed, and it starts
again from the ruling.

- **Decision 37, here.** A bundle of documents of more than one version
  does not keep its meaning where the two versions' object models read
  a place differently. The ruling: repair it now, by treating such a
  place as `bundle` treats a part that a reference typed, held to the
  generators and to the documents run. The plan's row and "Bundling"
  in `AGENTS.md` say what the gap is. A generator that writes such sets
  comes first, since no generator writes one today.
- **W14, in tabnas/yaml.** Under the base reading a flow collection
  after a `/* */` comment is misread. The ruling: repair it in the yaml
  repository, in every implementation there, with shared fixtures, as a
  pull request there. That is tabnas/yaml#157, which is open. A release
  of `@tabnas/yaml` waits on the maintainer's word. One thing was done
  here ahead of the merge, since this repository's CI builds against
  the yaml repository's `main`: `ts/test/hostile.test.ts` held a size
  that followed the misreading, and holds a bound that both readings
  meet. After a release, three things follow here: cases 9 and 10 of
  `test/long/parse.json`, and that test, can hold what they count; the
  gotcha in `AGENTS.md` and the paragraphs of the plan's section 2.3
  are rewritten; and the peer floor moves to that release if a test
  here comes to need the repaired reading, which
  `tools/peer-floors.cjs` measures.
- **Two changes in admin**, in one pull request there.
  `check_ci_promotion` in admin's `scripts/verify.sh` read `ci/*.yml`
  only, so the seven files this repository staged in `ci/workflows/`
  went unreported by it: it is to read both. And the C library's build
  script prints nothing while a target compiles, so it is to print a
  heartbeat, from `tasks/clib-template/build.sh.tmpl` at a new template
  version. That means a restamp of `go/clib/` here, in a pull request
  of its own once admin's has merged, and of every other component,
  which is the maintainer's rollout. It is tabnas/admin#173, which is
  open. The review thread on tabnas/openapi#15 that asked for the
  heartbeat is answered and left open, and is resolved by the restamp.

### 4. Decisions the maintainer has not taken

The four the page before this one listed were taken on 4 December
2026, and are the repairs above. The review of the yaml repair found
two more, and neither blocks the release.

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
| The suite, `npm test` in `ts/` | 4 December, on this pull request's tree | 1,741 tests and the 11 of the prose gate, all passing, with `@tabnas/yaml` 0.5.34 and with the yaml grammar of tabnas/yaml#157 |
| The apidef gate | 4 December, apidef c4a50f4 against 3edaf0d | 3,076 of 3,077 tests, one skipped as on apidef's `main`; 123 of 123 definitions byte-identical |
| The preset comparison | 26 November, on T6's build | no difference: 167 shapes, 6,000 generated documents, 8,964 corpus documents with 13 that `parse` refuses, the 53 fixture rows, and the nine documents over 10 MB |
| Both corpus sweeps and the documents run | 26 November, on T6's build | as [`docs/conformance.md`](../conformance.md) states, from the records in `test/corpus/` |
| The bundle generators | 26 November, on T6's build | 500,000 sets, none failing: "Bundling" in `AGENTS.md` names the seeds |

Nothing in `ts/src/` has changed since the T6 build but where the error
messages are declared, and an instance holds the same messages and
hints as before, byte for byte. So no gate but the suite and the apidef
gate was run again for the restamp, or for the promotion. The repair of
Decision 37 changes `bundle`, and runs the generators and the documents
run again.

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
- A push to a branch worked, and so did one that changed
  `.github/workflows/`, which the two sessions before this one were
  refused. A push of a tag was not tried: it has failed with HTTP 403
  in every session so far.
- `gh api` served GitHub's REST API. GitHub's GraphQL API was refused,
  so `gh pr` and its kind did not work.
- admin, apidef, yaml, parser, jsonic, json, support and debug were
  cloned beside this repository, as the gates, the Rust builds and
  admin's scripts expect.
- The corpus was not fetched whole. The apidef gate needs only two of
  its sources, the OpenAPI Initiative's examples and GitHub's
  description, which were fetched by themselves.
- admin's `tasks/adopt-clib.sh --root DIR` refuses to run unless the
  repositories in `DIR` marked `COMPONENT` are the rows of
  `tasks/clib-rollout.tsv`. With only some checked out, a folder with a
  directory for each other row, each holding a `.tabnas-kind` that
  reads `COMPONENT`, and a link named `openapi` to this checkout, stood
  in for the fleet.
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
  the same command with apidef's version builds apidef's.
