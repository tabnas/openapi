# Plan: finishing `@tabnas/openapi` in TypeScript

A plan to take the TypeScript package from where Phase 2 of the earlier
plan left it to finished, against the two goals the maintainer holds it
to:

1. it fully parses and handles every valid OpenAPI description;
2. it fully replaces the custom parsing in `voxgig/apidef`.

Status: accepted by the maintainer on 12 November 2026, in its third
revision, with Decisions 16 to 19 taken as section 6 records. Section 11
says what each revision changed. Four directions from the maintainer
shape it:

- Porting is deferred until the TypeScript version is finished, and is
  outside this plan.
- The work is in this repository first. Nothing is published until the
  package is finished.
- apidef is the proving ground, and it is validated locally: a clone
  that can be pushed to, linked to this checkout by a symbolic link.
- The aless viewer, a third goal in the earlier revisions, is set aside
  until a port exists.

The plan replaces the order of work in
[`implementation-plan.md`](implementation-plan.md) (its Phases 3 to 7
and its section 9) and two of its decisions (11 and 13). That document
stays the record of the design through Phase 2.

It rests on measurements taken for it, each filed under
[`prototype/`](prototype/) with its scripts and result: a sweep of 8,986
real documents (E7), an audit against the specification texts with
probes (E8), apidef's own suite run against this package (E9), and
apidef's own reader and models on the documents the sweep flagged
(E11). E10, a reading of what aless needs, is kept as a record and not
used here. Every point marked **Decision** is the maintainer's; the plan
names the default it would take. Every dependency change is a decision,
as this repository's `CLAUDE.md` requires, and nothing below is an
instruction to make one.

## In brief

- **Real descriptions mostly read correctly, and where they do not,
  apidef has the same trouble.** Of 5,182 real descriptions, 19 valid
  ones are refused and 39 lose or mangle a value through a defect.
  apidef's own reader refuses and misreads the same documents. In four
  of five that parse, the difference never reaches apidef's output,
  which is why it is not known there; where it does, it is mostly a
  lost server URL or an example value.
- **A further 185 differ from YAML 1.2 only by design.** The base
  grammars read `yes`, `no`, `on` and `off` as booleans and allow `_` in
  numbers, on purpose. Whether OpenAPI should be read that way is a
  decision, not a defect.
- **Much of the reading work is in this repository.** The comment and
  number readings can be switched off from this package's own
  configuration. Only the rest needs `@tabnas/yaml`.
- **Resolving within one document is sound on real documents**, and
  silently wrong in a handful of shapes the specification allows. 789
  descriptions (15%) name other documents, which nothing resolves yet.
- **apidef's resolver can be deleted today**: with this package in its
  place, 2,473 of its 2,475 tests pass and its models are
  byte-identical.

## Terms

| Term | Meaning here |
|---|---|
| site | a map that holds a `$ref` where the description's version reads it as a reference |
| landing | the location, in the document as written, that a reference names |
| cut | a reference left as written because following it would close a cycle |
| the fold | `fold` from `@tabnas/expr`, the walk `resolve` is built on |
| the preset | `resolve(raw, { compat: 'apidef' })`, the options that reproduce apidef's resolver |
| base grammars | `@tabnas/json`, `@tabnas/jsonic` and `@tabnas/yaml`, which this package configures and adds no grammar to |
| fast path | `JSON.parse` for JSON text; the grammar path is the base grammars reading the same text |
| core schema | YAML 1.2's rules for which plain scalars are booleans, numbers and null |
| the ledger | the committed list of corpus documents that fail, each with its class |
| the apidef gate | apidef's own suite and model comparison, run from a clone of apidef: apidef on this checkout's build, against apidef on the release it installs |

## 1. What finished means

| | Goal | Finished, in this plan, when | Measured by |
|---|---|---|---|
| G1 | Every valid description is read and handled | (a) Every valid document in the corpus parses to the tree the reference parsers give, under the reading of Decision 21. (b) Every reference is resolved to what the specification says it names, or reported with a reason. (c) A description in several documents resolves, given its documents or a loader. (d) Input built to exhaust the reader ends in a coded refusal. (e) The reading rules the specification states for an operation are applied, to the scope of Decision 32 | the corpus sweep as a gate; a fixture for each defect of section 2.3; the multi-document corpora |
| G2 | apidef's TypeScript package has no parsing of its own | `ts/src/parse.ts` in apidef holds only apidef's policy; apidef's suite is green against this package; its models are byte-identical on its 43 definitions, the 11 OpenAPI Initiative examples and the GitHub description; the definition it hands to other tools is unchanged | the apidef gate |

In (a), the ledger may keep three kinds of row only: a document where
the reference parser is the one in error, a reading the maintainer has
decided, and the correct refusal of a document that is not a
description. `test/corpus/accepted.tsv` names each such row with its
reason. Every other row is open, and every defect class in section 2.1
reaches zero.

G2 has two limits, both of which follow from the directions above:

- **It stops at apidef's TypeScript package.** apidef has a second
  implementation of its parser, and its own rules hold the two to the
  same fixtures. That one cannot move until this package is ported. So
  every apidef step taken here must leave apidef's output exactly as it
  is.
- **apidef's changes stay on a branch until this package is
  published.** They are proven locally throughout, but apidef's own
  continuous integration installs published packages, so the branch
  merges at the end (Decision 20).

Non-goals, unchanged from the earlier plan: validating an instance
against a schema, validating a description against the OpenAPI schema,
generating code, making HTTP requests, and evaluating `$dynamicRef`
dynamically. One is added: writing a description back as YAML with its
comments, anchors and layout (Decision 32).

## 2. Where it stands

### 2.1 The corpus baseline (E7)

8,986 distinct documents, 924 MB: the whole APIs.guru directory (4,138
descriptions), the OpenAPI Initiative's test and example documents, the
multi-file sources of DigitalOcean (3,636 files) and Redocly's starter,
GitHub's and Stripe's descriptions, and a sample of Azure's (929 files).
5,182 declare a version this package knows; the rest are fragments of
multi-file descriptions and a few drafts. The reference parsers
(`JSON.parse`, and the npm `yaml` package under the core schema) accept
every one. The sweep ran under Node 22 with a 4 GB limit per document.
`engines` names Node 24, and the tool of T0 ran it again there, from a
fresh fetch: every figure below is the same, document by document.

| Measure | Result |
|---|---|
| Descriptions that parse | 5,162 of 5,182 |
| Refused though valid | 19 |
| Out of memory | 1 under the sweep's 4 GB limit; under Node's default limit both Microsoft Graph descriptions (26 MB and 58 MB) |
| JSON documents equal to `JSON.parse` | 907 of 907 |
| YAML documents whose tree differs from the reference | 233 |
| A repeated member name | none in any document |
| `resolve` errors thrown | 0 in 5,162 descriptions |
| Reference sites | 1,190,999: 1,159,428 resolved, 1,972 cut, 29,599 left as written |
| Left as written | 29,595 name another document (789 descriptions, 15%); 4 name nothing, correctly |
| Wrong landings | 0 in a check of 122,423 references across 600 documents |

The 233 documents whose tree differs are of four kinds, and only two
are defects in the reading:

| Kind | Documents | What it is | Where it is repaired |
|---|---|---|---|
| A reading the base grammars make on purpose | 186 with nothing else, 192 in all | `yes`, `no`, `on` and `off` read as booleans (166 documents, nearly all `enum` entries), and `_` allowed in numbers (45: `1_000`, `01009_01`). Both are documented behaviour and differ from the core schema | a decision (21); the numbers here, the words in `@tabnas/yaml` |
| jsonic's comment syntax, left on under YAML | 32 | `//` and `/* */` in a plain scalar start a comment, so `url: //api.example.com` reads as `null` | here: two engine options on this package's own parser |
| Layout defects in `@tabnas/yaml` | 13 | compact nested lists, a list at its key's indent with an empty entry, a scalar on the line after its key, `>+` with a trailing blank line. GitHub's own YAML description is one | `@tabnas/yaml` |
| The reference parser's own error | 2 | not this package's | the ledger |

The 19 refusals are of the same two defect kinds: 12 from the comment
syntax (`path: /*`, a key `//openapi:`), repaired here, and 7 in
`@tabnas/yaml` (an indented root mapping, a digit-led key with colons
and a block value, `.042 mg/L`). Three of the seven are official OpenAPI
Initiative examples.

So among the 5,182 descriptions, 58 meet a real defect: 19 refused and
39 with a lost or mangled value. E11 confirms the repair that is this
repository's. With the engine's `comment.def.slash` and
`comment.def.multi` off and `number.sep` unset on the parser `make`
builds, the flagged documents were swept again: 12 of the 19 refusals
are gone, the trees that differ fall from 233 to 181, no comment or
underscore case is left, and nothing new appears.

Above 100 KB the package parses YAML in about 0.83 of the reference
parser's time, at 85 to 160 bytes of memory per byte of YAML, where the
reference parser needed about 36 on the largest document.

Resolution within one document is sound on real documents. Its limits
are the 789 descriptions that name other documents, and sources such as
DigitalOcean's that put a `$ref` where the specification allows none:
917 of them, which `resolve` reads as references only under its
`slots: 'all'` option.

### 2.2 The same documents through apidef (E11)

apidef reads through the same base grammars, so every reading
difference above should be apidef's too. It is. apidef's own reader, at
the versions apidef installs (`@tabnas/yaml` 0.5.15, `@tabnas/jsonic`
0.7.1), was run over the 254 documents the sweep flagged:

| | This package | apidef's reader |
|---|---|---|
| Valid descriptions refused | 19 | the same 19 |
| Documents whose tree differs from the reference | 233 | the same 233 |
| YAML 1.1 words, underscore numbers | 166, 45 | the same documents |
| A value lost to comment syntax | 32, as `null` | the same documents; at apidef's older versions the member is dropped outright in 21 of them |

Why these are not known defects in apidef:

- **Most never reach apidef's output.** apidef's guide and model were
  built twice from each flagged document up to 1 MB: from the document
  as written, and from the same document re-read by the reference
  parser. Of the 198 that parse, the output is the same in 160.
- **apidef's own tests barely read YAML.** Its `ts/test/def/` holds 43
  OpenAPI definitions: 41 are JSON and 2 are YAML. Every difference
  above is in YAML.
- **The documents are rare.** Each defect kind touches under one
  description in a hundred.
- **Where apidef has met a reading defect, it was found and repaired.**
  Its history has four: Lob's definition, which raised its yaml floor;
  flow collections; an explicit path key; and the alias limit.

They are apidef's defects all the same. In the other 38 documents its
output changes:

| What changes in apidef's output | Documents | Cause |
|---|---|---|
| a server URL: `url: //api.edrv.io` is lost, and the model carries a `{base}` placeholder | 21 | comment syntax |
| an example value | 13 | `_` in a number, or a YAML 1.1 word |
| a field's `required` flag, for a property named `on` or `off` | 2 | a YAML 1.1 word in `required` |
| a logo URL | 1 | comment syntax |
| descriptive text | 1 | the reference parser's own error |

The 19 refusals are the loud ones: apidef fails on each with a syntax
error, and gives no model for any of the 18 compared.

### 2.3 Defects the audit found (E8)

The object model has every fixed field of 2.0, 3.0.4, 3.1.2 and 3.2.0,
the 3.2 additions included. The audit's probes found the defects below.
`prototype/e8-spec-probes/verify.cjs` re-runs W1 to W4 and W8, and the
review re-ran W5 and W6 and added the recursive alias of W9; W7 and the
rest of W9 stand on the audit's probes alone.

| | Defect | Effect |
|---|---|---|
| W1 | A reference whose pointer passes through another reference reads that reference's resolved value, where RFC 6901 reads the document | the wrong member, silently |
| W2 | A schema that references its own `$defs`, the usual shape of a bundled schema | cut as a cycle, with every reference to it |
| W3 | A target is typed by its own position only. A reference into an extension, into `definitions`, `dependencies`, `additionalItems` or array-form `items` in a 3.1 schema, or into a 3.0 component whose name the pattern refuses | the target comes back with the references inside it as written, reported as resolved |
| W4 | A schema that declares draft-07, 2019-09, `…/2020-12/schema#` or a custom dialect | every reference under it is left as written |
| W5 | URIs that differ in the case of scheme or host, a default port, or a percent-encoded letter | a same-document reference read as another document |
| W6 | Nesting and reference hops past 1,000 | raised as `expr`'s `fold_depth`, not one of this package's codes |
| W7 | YAML aliases are copied without limit | 408 bytes take 268 MB; 467 bytes kill the process |
| W8 | Integers past 2^53, such as int64 limits | lose precision, on both paths |
| W9 | CR-only line breaks; JSON text after a blank line on the grammar path; a recursive alias (`a: &x {b: *x}` reads `b` as `null`) | a valid document refused, or read wrongly |

None of W1 to W6 showed in the sweep: they are shapes the
specification allows and real documents rarely use. The sweep cannot
see W1 to W3, and E12 looked for them with the index: W3 is in seven
descriptions of the corpus and the W1 shape in two (section 11). Missing
rather than
wrong: resolution across documents; the implicit discriminator mapping;
a check that a target has the type its reference expects;
`$recursiveRef`; bundling; and the reading rules for an operation
(inherited parameters, servers and security). Two refusals are choices,
not defects, and Decision 25 takes them: a trailing empty YAML document,
and a byte-order mark under `strict`.

One cost is this repository's to remove: `parse` keeps one parser for
every call, and after a grammar parse of the GitHub description that
parser holds about 840 MB until it is dropped. T2 removed it
(section 11).

**Found in T1: W10.** A reference that reaches its own container while
it is being folded is left in the tree as the raw map, and reported as
resolved. In `A: { $ref: '#/…/C/properties/q' }` written before
`C: { properties: { q: { $ref: '#/…/C' } } }`, the fold follows `q` to
`C`, and `C` holds `q`, which is still being folded. `expr`'s fold, as
released, then gives `C` the map as written for it. Nothing is cut and
nothing is listed as unresolved, and the resolved tree shares that map
with the raw tree. With `C` written first, `q` is cut and `A` with it,
which is the right answer for both orders. Unlike W1 to W6, this one
shows in the corpus: under the default options, 180 references in 23
documents, all versions of one Azure description. The repair is merged
in `expr`, as tabnas/expr#117, and released in 0.6.4.
`ts/test/resolve.test.ts` expects the cut in both orders, so it fails
on an `expr` before that. `cycles: 'keep'` no longer meets it
(section 11). The
sweep counts such sites since T3, as `heldAsWritten` in each baseline
(section 11).

**Found in T2: W11 and W12.** Both are the yaml grammar's. Neither
changes a tree the corpus reads: W11 is about where a token is said to
be, and no document of the corpus has the shape of W12.

- W11. A token's row and column are not exact. After each `: ` on a line
  the column is one too far, a line break inside a quoted scalar is not
  counted as a row, and the token after a block scalar has column 0. The
  offset into the text is right. So the line and column of an error, and
  the `row` and `col` of this package's provenance, can be off, while
  the tree is not affected. The `lossy` report of T2 counts its rows and
  columns from the offset for that reason.
- W12. A plain scalar that starts as a number and runs on to the next
  line is not read as one scalar. `a: 12` with `more` indented on the
  next line is the string `12 more` in YAML. In a block it is refused,
  as `unexpected`. In a flow map, `{a: 12` then `more}`, it is read
  silently as two members, `a` and `more`. A scalar that starts as a
  word reads correctly.

**Repaired in T2b**, in tabnas/yaml#151: W9, W11 and W12, with the
layout defects and the refusals of section 2.1. They are repaired in the
yaml grammar, and reached this package with that grammar's release,
`@tabnas/yaml` 0.5.33.

**Repaired in T3, item 2**: W1, W2, W3 and W6, in this repository, by
the site index of section 3. Each has rows in
`test/resolve/landings.tsv`. W4 and W5 are item 3's.

**Repaired in T3, item 3**: W4 and W5, in this repository. A schema of
3.1 or 3.2 is read by the dialect it declares, and URIs are compared in
their normal form. `test/resolve/dialects.tsv` and
`test/resolve/uris.tsv` have the rows.

**Found in T3, item 3: W13.** An `$id` written as a fragment alone, as
in `$id: '#name'`, was read in a 2020-12 schema as naming a resource:
the one it is in, since a fragment is dropped from an identifier. That
schema then stood in the index where the document stood, or the
resource around it, and every reference into that resource was read
from the schema. One such `$id` in a 3.1 description left every
`#/components/…` reference of the document `not-found`. It is how
draft-06 and draft-07 name an anchor, so a schema pasted from either
has it. No description of the corpus does. It is repaired with the
dialects: such an identifier is an anchor where its dialect has that,
and names nothing where it does not. The same holds for any identifier
that is the URI of the resource it is in, such as `id: '#'` at the top
of a schema pasted from draft-04, or the document's own URI: it names
nothing new, and the document stays where it is.

**Added in T3, item 4**: the three reports the audit found missing and
this phase owed, each read from the index and none changing the tree.
The implicit mapping of a discriminator is rows of `connections`; a
reference that lands on a type it does not expect has `conflict` in its
`provenance` row; and the URLs a description gives are a report of
their own, `urls`. `test/resolve/reports.tsv` has the rows.

**Repaired in T3, item 5**: the last of the audit's findings on the
object model, a 3.0 component under a name the specification's pattern
refuses. The repair of W3 reads such a component where a reference
lands on it. One that nothing references kept its own references as
written, counted as data and reported nowhere, which is the audit's
probe 3.7. It is read as any other component now, as 3.1 and 3.2 read
it, which Decision 25 chose.

**Found in T6: W14.** It is the base reading's alone: the yaml
grammar's, where jsonic's `/*` comment runs over a line break. A flow
collection that follows such a comment is not read as one. `l0: /* a`,
then `b */ [x, x, x]` on the next line, gives a list of the one string
`x, x, x]`. Below `components: /*`, a line of `|` and a line of `*/`,
every flow list of the block is read so, and a flow map `{a: 1, b: 2}`
as the map of `a` to a map of one member. The ledger of the base
reading has no row of it, and under `reading: 'spec'` there is no such
comment: the text is refused. It is not repaired. It was found when
two cases of `test/long/` were made to read deeper than a count, and
they read as deep as they did.

**W14, as its repair measured it.** The repair is tabnas/yaml#157,
which the maintainer ruled for on 4 December 2026, which merged that
day, and which `@tabnas/yaml` 0.5.35, published on 25 December 2026,
is the first release to have. The misreading is wider than the
shape above. The comment need not run over a line break:
`a: /* c */ [x, y]` gives a list of the one string `x, y]`. A bracket
or a quote in a comment inside a flow collection is counted, so
`k: [x, /* ] */ y]` gives the items `x` and `y]`. All of it has one
cause, in each implementation of the yaml grammar: its scans did not
know that the engine reads a comment there. Since the move of this
repository to 0.5.35, rows of `test/spec/raw-json.tsv` hold both shapes
in every implementation, and that release is the floor of the yaml peer.

**Found by that repair's review: W15.** Under the base reading a `//`
or `/* */` comment is read in fewer places than JSON with comments has
one. Measured through this package in the three implementations, on
`@tabnas/yaml` 0.5.34 and on the repair, which changes none of it:

| Where the comment is | Read as |
|---|---|
| After a comma, a colon, an opening brace, a quoted string or a collection's end, on that line | a comment, in all three |
| On the first or the last line of a document | a comment, in all three |
| Directly after a number or a literal, on its line or on the next: `"a": 1 // c` | part of a plain scalar, as YAML reads the line, in all three: the string `1 // c` |
| On a line of its own between two block members | refused, as `unexpected`, in all three |
| On a line of its own inside a map or a list of JSON, before a member or an item | text that joins what follows it, in TypeScript and Rust: `{`, `// c`, `"a": 1`, `}` gives the one member `// c "a"`. Go passes it over |
| On a line of its own after a quoted value, before the closing brace | a member of its own with no value, in TypeScript and Rust. Go passes it over |

The last two rows are the engine's, and nothing is refused in either.
After the yaml matcher has stepped over the line break and declined,
the TypeScript engine asks only the matchers it lists for the
character the fetch began on, and the comment matcher is not among
them. The Rust engine does the same on purpose, and Go's tries every
matcher. The engine's own record of divergences has that split,
deferred for a ruling on which implementation moves, and measured
there with a test matcher: these rows are what it does to a document.
[`DIVERGENCE.md`](../../DIVERGENCE.md) has this package's entry, and
`test/spec/raw-json.tsv` its rows, with Go held to its own values. The
other rows are the yaml grammar's reading of a line, and stand.

**Found in T2b.** Four shapes were read, each wrongly, and are refused
by that change. No document of the corpus has one. The first three are
not YAML, and the reference parser refuses them as well. The fourth is
YAML that a tree cannot hold.

- A tab in a line's indentation before a mapping key or a sequence
  entry. The key was read as its parent's sibling: `a:` then a tab and
  `b: 1` gave `{a: null, b: 1}`. It is refused as `yaml_tab_indent`.
- `key: - a`, a block sequence that starts on its key's line. It read as
  `{key: [a]}`.
- A plain scalar continued on a line below a sequence at a lesser
  indent, which was joined to the sequence's last entry.
- An alias inside the node its anchor names, the recursive alias of W9.
  It read as `null`, and is refused as `yaml_recursive_alias`. YAML
  allows it and means a node that holds itself, which the reference
  parser builds. This package copies what an alias names (Decision 23),
  and a copy of a node into itself has no end, so the grammar says so
  where it said `null`.

Five limits of the grammar were met and left, none of them in the
corpus: a tagged plain scalar that runs on to the next line is refused;
a tagged quoted scalar keeps its escapes as written; `!!str x, y` in a
block is refused; a flow collection left open at the end of the text is
read as if closed; and a key written as a number in another base, such
as `0x1`, keeps its text.

### 2.4 What apidef needs (E9)

With apidef's resolver deleted and the preset in its place, 2,473 of
apidef's 2,475 tests pass, one is skipped as before, and one fails: a
path written twice, which apidef's base grammar merges and this package
reads as its last value. apidef's guide and model are byte-identical on
all 54 definitions and on the GitHub description. Stripe's description
fails in apidef before and after, in a later stage, so it measures
nothing here.

Each remaining hand-written step needs something before it can go, and
all but one of those things is in this repository:

| apidef step | Needs | Where |
|---|---|---|
| the repeated-key merge | a `parse` option (Decision 18) | here |
| `validateSource` | `openapi_root` to say `empty` for white space and comments alone, as it does for no text | here |
| `validateAliases` and `yamlalias.ts` | an alias budget; without the guard apidef's suite runs out of memory | here (Decision 23) |
| `wellFormed`, which reads a lone surrogate as U+FFFD | the same as a function (Decision 24) | here |
| `dropIgnoredHeaders` | a report of the header parameters the specification says to ignore | here, in T5 |
| `normalizePathKeys` | a repair: an explicit key with a lone-surrogate escape keeps its quotes | `@tabnas/yaml` |
| its cycle markers | nothing: `cycles: 'cut'` replaces them, but that changes apidef's output, so it waits (section 1) | apidef, later |

apidef's later stages write on the parsed tree and compare objects by
identity, so the per-site copies of `sharing: 'site'` and the `x-ref`
member are a contract. apidef also hands the parsed definition to other
tools, so its shape is a contract beyond apidef's own suite.

**How apidef is validated.** A clone of `voxgig/apidef` that can be
pushed to sits beside this checkout. Its `@tabnas/openapi` is a symbolic
link to this checkout's `ts/`, kept in its ignored `node_modules`, as
apidef's own guide prescribes for unreleased tools; no manifest or
lockfile changes for it. This package's own dependencies are found
through that link, so apidef's older pins are not in the way. A branch
of apidef carries its changes and is pushed for review, not merged.
That held until the release: the branch merged on 12 December 2026, and
since then the apidef gate compares apidef on this checkout's build with
apidef on the release it installs (section 11).

## 3. The design change: a site index

Today `resolve` works out what a reference names while it builds the
resolved tree, inside the fold. Three of the defects above (W1, W2, W3)
come from deciding there, and the loader of T4 must know which other
documents a description names before anything is resolved.

So the plan adds one pass before the fold: an index of the document's
sites. It is internal to `resolve`, and adds no public function. Each
`provenance` row gains what the index knows: the landing, the sites a
pointer passed through to reach it, and for a reference into another
document the resolved URI and fragment.

**What the index owns, and what stays the fold's.** The index owns
everything that is a fact about the document: which maps are sites,
their types and base URIs, the identifier index, and each landing.
`resolve`'s `recognise` and `inherit` callbacks become look-ups in it,
so there is one statement of each fact. The fold keeps what depends on
the shape being built: the values, the sharing, and which edge of a
cycle is cut, which follows the walk. `provenance`, `unresolved` and
`cuts` stay the fold's reports, in walk order as `test/AGENTS.md` pins
them.

**Pointers** (Decision 27). A pointer is read on the document as
written. Where a step is missing at a site, the walk goes on in what
that site names, and the row says which sites it passed through. This
repairs W1 and W2. It is more lenient than RFC 6901, which would find
nothing there, and E8 recommended the strict reading; the lenient one
keeps what resolves today.

**The preset** (Decision 19). apidef reads a pointer differently: it
follows a reference at every step before reading the next member, and
gives up when a reference on the way names nothing. The review found
the shapes below, where that reading and the rule above part; in one
of them the preset already resolves what apidef leaves as written.
Since apidef's output must not move (section 1), the preset takes
apidef's reading exactly. That also ends three things it resolves today
and apidef does not: anchors, a pointer under an `$id`, and a
percent-encoded pointer.

| Shape | apidef | The preset today | Under the rule above |
|---|---|---|---|
| a schema that references its own member: `A: { $ref: '#/…/A/properties/p', properties: { p } }` | as written | as written | resolves |
| a member of a reference whose own target is missing, or in another document | as written | resolves | resolves |
| a bundled schema that references its own `$defs`, and a reference to it | as written | as written | resolves |

`prototype/e9-apidef-swap/preset-shapes.cjs` runs these against apidef's
own resolver. T1 made the preset equal to apidef's resolver on all
three, and on every other shape and document compared (section 11).

**Typing an untyped target** (Decision 28). Appendix G of the
specification leaves it to the implementation what a reference means
when its target sits where no object is defined. The plan chooses:

1. Round 0 finds the sites the object model types by position, in
   document order.
2. Each round takes the landings of its sites, in the order of those
   sites. A landing the model gives no state at all (inside an
   extension, or a member it does not know) takes its site's type. A
   landing the model does type, as data or as another object, keeps it,
   and a mismatch is reported as a conflict. Nothing is typed twice.
3. Newly typed regions are searched for sites and for `$id` and anchor
   declarations, which join the index; those sites form the next round.

The rounds end when one finds nothing new. Across documents the entry
document comes first, then the others in the order they were first
named.

**What changes outside the index.** `expr` gains a way to fold a
location as written, without reading through the sites above it; that
is a small change, and without it W1 and W2 cannot be repaired.
`cycles: 'keep'` and the `connections` report both read through the
resolved tree today and are rebuilt on landings.

## 4. Work, in order

Sizes are relative, as in the earlier plan: S is a day or two of focused
work, M a week, L several weeks. Each phase is one or more pull
requests in this repository, each ready for review. Nothing is
published before T6.

### T0: gates (S to M)

Nothing below can be called done without these.

1. **The corpus sweep as a tool.** `tools/corpus/`, from the E7 scripts:
   sources pinned by repository and commit, one process per document, a
   progress line every 15 seconds, results as resumable JSON lines, the
   comparison with the reference parsers, the analysis. It runs by hand
   under the Node version `engines` names, not in `npm test`: it needs
   the network and about 26 minutes. **Decision 17:** the reference YAML
   parser as a development dependency of that tool.
2. **The ledger.** `test/corpus/ledger.tsv`: one row per document that
   fails, with its class. Today it holds the rows of section 2.1. A
   number that moves is a repair or a regression, and the ledger moves
   in the same commit. `test/corpus/accepted.tsv`, written by hand,
   names the rows that are not this package's defect, each with its
   reason; the sweep counts the rest as open.
3. **The apidef gate.** A script that builds this checkout, makes the
   link of section 2.4 in the apidef clone, and runs apidef's suite and
   the model comparison of E9 there, printing progress as the sweep
   does. Until T1 it applies E9's first diff to apidef at the commit E9
   used (3058271); from T1 it runs the apidef branch as it is.
4. **Fixture homes.** `test/spec/` is read by every suite in the
   repository. Behaviour only the TypeScript package has goes in
   `test/resolve/` and `test/model/`, which exist, and in two folders
   to come: `test/pending/`, for parse rows in the format of
   `test/spec/`, and `test/docs/`, for the cases of several documents
   (T4). Each has a TypeScript runner. Section 5 has the rule and
   `test/AGENTS.md` carries it. A new folder and its runner arrive with
   their first fixture, `test/pending/` in T1, since this repository
   fails a fixture folder with nothing in it.

Acceptance: the sweep reproduces section 2.1 from a clean checkout
under Node 24; the apidef gate reports 2,473 passing.

### T1: apidef's swap, proven locally (S here, M in apidef)

The swap works today, so it comes first and every later phase is held
to it.

1. **Here:** `duplicates: 'last' | 'merge'` on `parse`, so that the one
   failing apidef test passes; the preset takes apidef's pointer reading
   (section 3), pinned by new rows in `test/resolve/apidef-extra.tsv`,
   each checked against apidef's own resolver; the three passages that
   describe the preset say what it does.
2. **In the apidef clone, on a branch:** repair the two faults in its
   error wrapping that E9 found; then swap `parse` and `resolve` in,
   keeping every other step and its cycle markers, so that its output
   does not move. The branch is pushed for review and not merged
   (Decision 20).

Acceptance: the apidef gate fully green with apidef's resolver deleted;
models byte-identical.

Both items are done. apidef's side was the branch
`claude/jolly-maxwell-jhjgus` of apidef, open there as
voxgig/apidef#230 from 21 November 2026, as Decision 20 has it, and it
merged on 12 December 2026, after the first release.
[`apidef-swap/`](apidef-swap/README.md) describes it, and section 11
has what the gate gave on it.

### T2: reading, in this repository (M)

Every valid text gives the right tree, and a hostile one gives a code.
All of it is this package's own configuration and code.

1. **`reading: 'spec'`** (Decision 21), one option that selects the
   specification's reading: comments are YAML's `#` alone; numbers
   follow the core schema; a trailing empty document is accepted. It
   takes in the YAML 1.1 words since `@tabnas/yaml` 0.5.33, whose
   `schema: 'core'` option `make` passes (T2b). It is an option until
   porting starts, since shared fixtures pin today's reading
   (section 5).
2. **The alias budget** (Decision 23): checked on the text before the
   grammar runs, as apidef's `yamlalias.ts` does, default the larger of
   1 MB and ten times the input, raising `openapi_alias_budget`.
3. **For apidef:** `openapi_root` reports `empty` for white space and
   comments alone; `wellFormed(tree)`, a function applied after `parse`,
   since raw mode never rewrites a value the grammar returned
   (Decision 24).
4. **Numbers past 2^53** (Decision 22): the tree stays plain, and a
   `lossy` report lists each such number with its source text.
5. **Bytes as input**, decoded by their byte-order mark, which the
   loader of T4 needs; and the leniencies of Decision 25.
6. **Memory.** Release what the shared parser holds after a parse.
   Until very large YAML parses in Node's default heap, a document past
   a stated size is refused with a code before the process dies, and
   the ledger carries both Microsoft Graph descriptions as a limit, not
   as a pass.

Acceptance: under `reading: 'spec'`, the sweep shows no difference of
the comment or number kinds and 12 fewer refusals; the 467-byte alias
document is refused with a code in under a second; the apidef branch
drops `validateSource`, `validateAliases` and `wellFormed` with the
gate green.

### T2b: reading, in `@tabnas/yaml` (S to M each, as instructed)

What only the grammar can repair. Each is its own instruction
(Decision 26), in that repository, under its rules; none blocks T3 to
T5.

1. An option for the core schema's words, so that `yes`, `no`, `on` and
   `off` can be read as strings (166 documents).
2. The four layout defects (13 documents) and the three refusals (7).
3. An explicit key with a lone-surrogate escape keeps its quotes; then
   apidef drops `normalizePathKeys`.
4. CR-only line breaks; JSON text after a blank first line; a recursive
   alias; tab indentation refused.
5. Memory per byte of YAML, with the engine. The engine's
   `rule.history` option, set on this package's parser, is the first
   thing to measure (section 11, while T2 was built).
6. W11 and W12 of section 2.3, found in T2: a token's row and column,
   and a plain scalar that starts as a number and runs on to the next
   line.

Acceptance: in the sweep, no valid description refused and no tree
difference outside the two kinds section 1 allows.

Built, as one pull request in that repository, tabnas/yaml#151, in every
implementation there, then merged and released as `@tabnas/yaml` 0.5.33,
which this package reads with. Section 11 has the record, measured from
this checkout with that build linked in and then swept on the released
packages. Items 1, 2, 4 and 6 are repaired, and the acceptance holds for
the grammar: under `reading: 'spec'` the only trees that differ are the
two the reference parser reads wrongly, and the only descriptions
refused are the two this package refuses for their size. Item 3 is
repaired in the grammar, and apidef keeps `normalizePathKeys` until both
of its implementations can drop it. Item 5 is measured, and Decision 34
turns the bound on for what the first parser cannot hold: section 11
has its record.

### T3: the site index, and `resolve` on it (L)

1. **Prototype E12 first**, with its recorded result, before any source
   changes. It must show:
   - the index gives the landing today's resolver gives for every site
     of Stripe, GitHub, apidef's 54 definitions and the 600-document
     check set, except in the W1 to W3 shapes, each listed;
   - the typing rounds end, and give one answer when members are
     reordered, on a case where typing reveals a second reference to the
     same target and on an `$id` inside a region typed only by
     reference;
   - the preset matches apidef's own resolver on the shapes of section
     3's table;
   - `cycles: 'keep'` built on landings gives today's graph;
   - the `expr` change alone leaves `expr`'s own fixtures green;
   - how many references in the corpus need the lenient pointer rule,
     which is the evidence for Decision 27.
2. **The index** of section 3, and `resolve` on it. W1 to W6 repaired;
   `fold_depth` surfaced as `openapi_depth`. W10 repaired in `expr`
   (section 7), and the sweep made to count a site that is reported
   resolved and holds its map as written, which it cannot see today.
3. **Dialects** (Decision 29): draft-04, draft-06, draft-07 and 2019-09
   read by their own rules (`id`, `definitions`, `$recursiveRef`),
   identifiers normalised, an unknown dialect read as 2020-12 and
   reported. URIs normalised before comparison. The object model
   follows the texts of Decision 30.
4. **Reports the audit found missing**: the implicit discriminator
   mapping; a target whose type is not the one its reference expects;
   the URL-valued fields (`externalValue`, `externalDocs.url` and the
   like) as absolute URIs, never loaded.
5. **Fixtures**: a row for every probe of E8 and for every new field of
   `provenance`.

Acceptance: every fixture green; the apidef gate and the preset
comparison unchanged; the Stripe and GitHub censuses in `AGENTS.md`
unchanged, or each change explained; in the sweep, no reference
`not-found` whose target exists, and no site reported resolved that
holds its map as written.

Item 1 is done, as
[`prototype/e12-site-index.result.md`](prototype/e12-site-index.result.md),
with no source change. Each of its six points is shown, and section 11
has what it found beside them.

Item 2 is built, but for W4 and W5, which item 3's text also has and
which are left to it. Its three changes in `expr` (section 7) are
merged as tabnas/expr#117, and released in `expr` 0.6.4. Here
the index is `ts/src/site-index.ts`, with `resolve` and the
`connections` report built on it, and section 11 has what it was held
to. With that release `resolve` runs on an install from the registry,
and the corpus baselines are swept on the released packages.

Item 3 is built as Decisions 29 and 30 have it, which the maintainer
took as built on 21 November, and section 11 has its record. The rules of each dialect are in `ts/src/dialect.ts`,
the members that hold schemas in each are in `model/applicators.json`,
and the index reads both. It asks nothing more of `expr`.

Item 4 is built. The three reports are read from the index after it is
built: `implied` in `ts/src/connections.ts` gives the implicit mapping,
`index.conflict` the type a reference did not expect, and the same walk
that finds the names gives `urls`, from the leaves the object model's
overlay marks as URLs. None of them changes the tree.

Item 5 is built: every probe of the audit has a row under its number,
and a test holds the rows to the audit's list. With it the object model
reads a 3.0 component under any name, which was the last leniency of
Decision 25 it owed. Section 11 has the record of both items, and of
the acceptance runs on the build that has all five.

### T4: several documents (L)

1. **Documents given up front, or loaded.** `documents`, a table from
   URI to text, bytes or tree, and an optional `load`. Every document
   provided is parsed and indexed before any reference is judged, as
   the specification requires. One index of `$self`, `$id` and anchors
   spans them, so a reference to an identifier is met by whichever
   document declares it. URIs are normalised, so one document reached
   by two spellings is one document.
2. **The index across documents.** A landing may be in another
   document. Discovery is the index's own output: the documents an
   index names are loaded, indexed, and so on, within the budgets.
   `resolveAll` is the asynchronous form; `resolve` stays synchronous,
   given the table.
3. **Fragment documents.** A file whose root is neither a description
   nor a schema, such as a map of schemas, is typed by the reference
   that reaches into it (section 3). A schema document with no `$schema`
   takes the OpenAPI dialect. A document of another version than the
   entry is read by its own version.
4. **Loaders** (Decision 31). None by default. Offered, each opt-in: a
   file loader confined to a root directory, symbolic links included,
   and an HTTP loader with an allow-list of schemes and hosts that is
   checked again after a redirect, refuses private addresses, and takes
   a byte cap, a timeout, a cancel signal and a cache. Credentials never
   cross an origin. A loaded document's format comes from its media type
   or its name, and its YAML is under the alias budget.
5. **Implicit connections across documents**, as the specification
   recommends: components and tags from the entry document,
   `operationId` from all, security names before URIs.
6. **Fixtures** in `test/docs/<case>/`, each a small set of files with
   an entry and a retrieval URI.

Acceptance: the specification's multi-document examples resolve; the
Azure sample and Redocly's starter resolve from their roots with nothing
left as written that exists on disk, and DigitalOcean's source does
under `slots: 'all'`; a reference outside the allow-list is refused
with `openapi_load`; the walk stops at its budgets.

Built, on the maintainer's word of 23 November 2026, and section 11
has the record. The index is over a set of documents, `resolve` takes
them in a table, `resolveAll` loads what a description names through a
loader the caller gives, the two loaders of Decision 31 are in a
module of their own, the `connections` report covers every document,
and the specification's examples are the first cases of `test/docs/`.
The acceptance holds: the specification's examples resolve; the Azure
sample, Redocly's starter and DigitalOcean's source under
`slots: 'all'` resolve from their roots with nothing left as written,
which `tools/corpus/documents.cjs` measures; a reference outside the
HTTP loader's list is refused with `openapi_load`; and the walk stops
at `maxDocuments`, `maxRounds` and `maxSteps`, and at the limits of one
text for the texts of the set, which is Decision 36. It merged on
24 November 2026, as tabnas/openapi#12.

### T5: beyond references (M each, to the scope of Decision 32)

1. **The operation as the specification reads it.** An opt-in view of
   each operation: its parameters after the Path Item's are inherited
   and overridden by name and location; its servers and security after
   inheritance; for 2.0, its `consumes`, `produces` and `schemes`. With
   it, the `ignored` report: the header parameters named `Accept`,
   `Content-Type` and `Authorization`, which the specification says to
   ignore. The apidef branch then drops `dropIgnoredHeaders`. Path
   templates that differ only in a parameter's name are reported.
2. **The embedded languages**, the earlier plan's Phase 4 unchanged:
   `readExpression`, `readTemplate`, their static checks in
   `connections`, and `evaluateExpression`.
3. **Bundling.** Several documents written as one: outside references
   rewritten to components or `$defs`, names kept apart, `$id`
   resources kept. JSON out.

Begun on the maintainer's word of 24 November 2026, and section 11 has
the record. All three items are built. The view is the option
`operations` of `resolve`, with the `ignored` report beside it, and
since the swap merged apidef drops the headers that report names, in
place of its own search. The readers are
`readExpression`, `readTemplate` and `evaluateExpression`, and their
static checks are six kinds of row in `connections`. Bundling is
`bundle` and `bundleAll`, each held to one check: the bundle resolves
to what its documents resolve to.

### T6: finish, then publish (S to M)

1. The four documentation pages cover everything above, and the prose
   gate is green.
2. The conformance statement: which corpora, how many documents, how
   many agree, and the ledger.
3. The hand-off: every behaviour of T1 to T5 is pinned by a fixture
   that carries no TypeScript in it, and the options of section 5 are
   listed with the default each should become. That list is the brief
   for porting.
4. **The first release**, as the earlier plan's Phase 7 has it: admin
   restamps the release workflows and the descriptor, which still name
   the template this repository was made from; the maintainer makes the
   first publish; the peer ranges state what the package calls
   (Decision 33).
5. **apidef's branch merges** once the package is on the registry and
   apidef's install can take the `@tabnas/expr` this package needs.
   Today aontu's exact pins give apidef 0.5.10, where `fold` first
   shipped in 0.5.20.
6. **A mapping value types what it names, in the index.** T5 found
   that the index types a place by the references that land on it,
   and that a discriminator's mapping value is none. So a schema in a
   document with no version, which only a mapping value names, is
   plain data to `resolve`: the mapping is reported as found, and the
   references in the schema are not read. `bundle` works round it
   with rounds of its own. The repair is in the typing rounds of the
   site index, and it moves what `resolve` reports, so it is swept
   like any change there.

Begun on the maintainer's word of 26 November 2026, and section 11 has
the record. Items 1, 2, 3 and 6 are built, and item 5 is done: apidef's
branch merged on 12 December 2026, and aontu's pins were not in the way
(section 11). Item 4 is done. npm has had 0.1.1 since 10 December 2026,
published by hand, and 0.1.2 since 28 December 2026, published by
`release.yml`; crates.io has had the crate's 0.1.2, its first publish,
since the same day, published by hand; and `release.yml` released the
Go module's v0.1.2 the same day, and the C library's GitHub Release on
30 December 2026, once GitHub had a macOS runner for its darwin build.
0.1.3 was released everywhere on 1 January 2027, by one dispatch.

## 5. Keeping the repository consistent meanwhile

Continuous integration here runs every suite the repository holds, and
`test/spec/` holds what all of them agree on. Three rules keep that
true while the TypeScript package moves ahead. Together they are
Decision 16.

- **New behaviour is an option or a new function**, pinned in the
  TypeScript-only folders of T0. No row is added to `test/spec/`.
- **No default changes where a `test/spec/` row pins it.** The readings
  of `reading: 'spec'` change such rows (a `/*` that is refused as an
  unterminated comment, `1_000` read as a number, the YAML 1.1 words, a
  second empty document refused), so they stay behind that option until
  porting starts. The later change of defaults is then one line here
  and one coordinated change to the shared rows.
- **An upstream repair follows the rule `test/AGENTS.md` already has.**
  A shared row that pins a base-grammar defect turns red when the repair
  arrives. The pull request that answers it here updates the row and
  moves every suite to the release that carries the repair.

The other course is to change the TypeScript defaults now and record
each difference in `DIVERGENCE.md`, which needs each one measured in
every suite and the other suites' tests touched. The plan does not take
it.

## 6. Decisions for the maintainer

Numbered from 16, after the earlier plan's fifteen.

| | Decision | Default the plan takes | Needed by |
|---|---|---|---|
| 16 | The rules of section 5 | as written: options now, defaults when porting starts. **Taken, 12 November 2026** | T0 |
| 17 | A reference YAML parser for the corpus tool | the npm `yaml` package, declared as this repository's other third-party development dependencies are. **Taken, 12 November 2026** | T0 |
| 18 | A repeated member name. No document of the corpus has one; one apidef test does | `duplicates: 'merge'` added and used by apidef; last wins stays the default. This replaces the earlier Decision 11, which put the merge in the preset. **Taken, 12 November 2026** | T1 |
| 19 | The apidef preset | exact: it reads pointers as apidef does and resolves nothing apidef leaves as written. The other course keeps what it resolves today and documents each difference from apidef. **Taken, 12 November 2026: exact** | T1 |
| 20 | Where apidef's changes live until this package is published | on a pushed branch of apidef, proven by the gate, merged after the release. The other course teaches apidef's continuous integration to check out and build this repository, which its guide allows. **Taken, 20 November 2026: a pushed branch of apidef** | T1 |
| 21 | How YAML plain scalars and comments are read. 3.2 recommends YAML 1.2 and names no schema; 3.0 and 3.1 point at YAML's JSON schema for tags | `reading: 'spec'`: comments are `#` alone, numbers and words follow the core schema; an option now, the default when porting starts; merge keys stay. **Taken, 20 November 2026** | T2 |
| 22 | Integers past 2^53 | the tree unchanged and a `lossy` report with the source text; no BigInt in the tree. **Taken, 20 November 2026** | T2 |
| 23 | YAML aliases | copies, as today, since apidef writes on the nodes; a budget of the larger of 1 MB and ten times the input, as apidef has it, settable by the caller, checked on the text in this package. **Taken, 20 November 2026** | T2 |
| 24 | A lone surrogate read as U+FFFD | a function here, `wellFormed(tree)`, which apidef calls; raw mode itself rewrites nothing. **Taken, 20 November 2026** | T2 |
| 25 | Leniency: a trailing empty YAML document, a byte-order mark under `strict`, a 3.0 component name outside the pattern, a version this package does not know read as the latest, the specification's text over its schema where they differ | accept each, and report where a report exists. **Taken, 20 November 2026** | T2, T3 |
| 26 | Which changes to ask of `@tabnas/yaml`, `@tabnas/expr` and the engine, and in what order. Those repositories' own rules govern how each lands | the rows of section 7, in that order, each its own instruction. **Taken, 20 November 2026** | T2b, T3 |
| 27 | A pointer that passes through a reference | lenient: the document first, then through the reference, reported in the row; `strict` raises it. E8 recommended the strict reading. E12 counted: no reference of the corpus needs the lenient step, so the two cost the same there, and six references pass a site at all, each landing on an empty stub beside the `$ref` (section 11). **Taken, 20 November 2026: lenient** | T3 |
| 28 | A target the object model does not type | the rounds of section 3; a conflict reported. E12 ran them: they end, with one answer however the members are ordered, but for two references of one round that give one target different types, which the order of the document decides. Taking the sites of a round in the order of their pointers decides it one way (section 11). **Taken, 20 November 2026: the rounds, with a conflict reported and the reference resolved all the same** | T3 |
| 29 | Schema dialects. This replaces the earlier Decision 13 | draft-04, 06, 07 and 2019-09 read; an unknown dialect read as 2020-12 and reported. **Taken, 21 November 2026** | T3 |
| 30 | The texts the object model follows | 3.1.2 and 3.2.1, the latest published, with the vendored schemas refreshed to match. **Taken, 21 November 2026** | T3 |
| 31 | Loaders | a confined file loader and an allow-listed HTTP loader, both opt-in; nothing loads by default. **Taken, 23 November 2026** | T4 |
| 32 | What "handle" covers beyond references | the operation view, the embedded languages and bundling to JSON are in; writing YAML back with its layout is out. **Taken, 23 November 2026** | T5 |
| 33 | Peer ranges of this package, as a standing rule | each floor at the first release that has what the package calls: `@tabnas/expr` 0.5.20 for `fold`, and so on. **Taken, 23 November 2026: a standing rule, set now and not at the release, and moved whenever the package comes to call something newer** | T6 |
| 34 | The engine's rule history on this package's parser. Bounded at 3 it reads every YAML document of the corpus that is read at all to the same tree, in under half the memory, under a third for the largest, and three times the time (section 11) | bounded for a text past the present limit of 16 MiB, and the limit raised to what the bound then allows, measured as T2 measured the present one; unbounded below it, where nothing changes. That reads both Microsoft Graph descriptions, the last two the sweep refuses. The other courses are a bound for every text, or none. **Taken, 22 November 2026: bounded past 16 MiB, and the limit raised.** Built with the turn on work as well as on size, and the limit at 128 MiB (section 11) | T2b item 5 |
| 35 | The rate of the bound on work. The grammar is given a step for each ten bytes of `maxBytes`, set when descriptions were thought to take one for each eight to eleven. Measured, they take one for each seven to nine, so a description meets the bound on its work at seven to nine tenths of the limit on its size (section 11) | ten, as it is: the limit is a guard, and a caller with a denser description raises `maxBytes`. The other course is seven, which makes the size limit the one a description meets, and gives every `maxBytes` a caller sets 43% more steps. **Taken, 24 November 2026: ten, as it is** | T6 |
| 36 | What a description in several documents may cost with no option given. A description names its documents, so each limit on one text is met once for every document: a floor of 100,000 steps, and of 1,000,000 bytes that aliases copy out. Twenty documents of 50 kB of small values took four seconds to read, and a chain of 800 documents that each name the next took 2.6 seconds to find, the square of its length (section 11) | as built: the texts of a description's other documents are held together to the limits of one text, `parse.maxBytes` in size, its steps in work and one alias budget; `load` is asked for 10,000 documents at most, counting the ones it does not have; and the documents are found in 64 rounds at most, where the corpus's deepest description takes 7. The other courses are the limits of each document alone, which leave a set unbounded, or an index carried from round to round, which would lift the bound on rounds and is the larger work. **Taken, 24 November 2026: as built** | T4 |
| 37 | What `bundle` does with a document of another version than the description's. The bundle is one document, read by one version, and the two versions read some things differently. The hand-off found it (section 11): on 26 November 2026 a set with such a document failed the check of a bundle wherever a reference had members beside it, or a schema used a member that the other version's object model does not read | as built: the members beside a reference are written to keep their meaning, or are listed in `left`; a place that the two object models read differently is not, and the reference says so. The other courses are to treat such a place as a `type` row treats a part that a reference typed, which is the larger work and is wanted before `bundle` is ported; or to refuse a set with a document of another version unless the caller allows it. **Taken, 4 December 2026: such a place is treated as a `type` row treats a part that a reference typed. Content is kept where the bundle reads it as its documents read it, and is listed in `left` where not; refusing such sets was not chosen** (section 11) | porting |

## 7. Work in other repositories

All of T0, T1, T2, T4 and T5 is in this repository. What is not:

| Repository | Change | Needed by | Size |
|---|---|---|---|
| expr | fold a location as written, not through the sites above it. Prototyped in E12 as `site.written`, 11 lines, with `expr`'s suite unchanged. Merged, as tabnas/expr#117, and released in 0.6.4 | T3 | S |
| expr | a step budget, so that a caller can bound or cancel a walk. Merged, in tabnas/expr#117, as the option `budget`: past `steps` the fold fails with `fold_budget`, and `onCheck`, called every `checkEveryN` steps, cancels it with `fold_cancel` | T3 | S |
| expr | W10: a result folded while a site it needs is still being folded is not final. The plan had the fold report a cycle to that site and fold the container again once the site is settled. Merged, in tabnas/expr#117, without the second fold: the site that asks for such a container is told it has met a cycle before the container is started, so nothing is folded twice and each site's resolver is asked once (section 11) | T3; 23 documents | S to M |
| yaml | an option for the core schema's words | T2b; 166 documents | S to M |
| yaml | compact nested lists; a list at its key's indent with an empty entry; a scalar on the line after its key; `>+` with a trailing blank line | T2b; 13 documents | S to M each |
| yaml | an indented root mapping; a digit-led key with colons and a block value; `.5 x` | T2b; 7 documents | S to M each |
| yaml | an explicit key with a lone-surrogate escape keeps its quotes | T2b; apidef's last workaround | S |
| yaml | CR-only line breaks; JSON text after a blank first line; a recursive alias; tab indentation refused | T2b | S each |
| yaml | W11: a token's row and column, counted as its offset is | T2b; every error's place | S |
| yaml | W12: a plain scalar that starts as a number and runs on to the next line | T2b | S |
| yaml, parser | memory per byte of YAML. Measured: the lever is this package's own setting, Decision 34, which is built, and nothing is asked of either repository. The bound's cost in time is the engine's to lower, if it is wanted | T2b | done here |
| apidef | the change of T1, which grew as T2 and T5 landed. It was the branch `claude/jolly-maxwell-jhjgus` of apidef, voxgig/apidef#230, as Decision 20 has it, merged on 12 December 2026, and [`apidef-swap/`](apidef-swap/README.md) describes it | G2 | M |
| aontu | at the release: pins that let `@tabnas/expr` 0.5.20 reach apidef, or apidef overrides them | T6 | S |
| admin | at the release: the workflows and the descriptor restamped | T6 | S |

Each yaml change passes that repository's own suites, its YAML Test
Suite census and its ledger of deviations from the core schema, in every
implementation there. The sizes allow for that.

Every yaml row above but the last is built in tabnas/yaml#151, as one
change, since the repairs share one scan of a plain scalar and one
reading of a line break. Section 11 has what it measured.

## 8. Risks

| Risk | Mitigation |
|---|---|
| The index and the fold disagree about a reference | the fold's callbacks read the index; E12 runs both over Stripe and GitHub before the source changes |
| The rebuilt `resolve` moves apidef's output | the preset is exact and pinned against apidef's own resolver; the apidef gate on every pull request; byte-identical models as the measure |
| The link hides a difference a real install would show | the gate confirms which copy of each `@tabnas` package apidef resolved; since apidef's merge its base runs the published package apidef installs |
| The yaml changes take longer than the rest | nothing in T3 to T5 waits for them; the ledger shows progress row by row |
| A long-lived apidef branch drifts from apidef's `main` | the gate ran it on every phase, and `main` was merged into it as it moved, until it merged on 12 December 2026 |
| Memory on very large YAML cannot be brought under the default heap | a coded refusal before the limit, and the figure in the reference page |
| T5 grows without bound | Decision 32 fixes its scope; each item is opt-in and separate |
| The loader is a file-read or request-forgery vector | nothing loads by default; the offered loaders are confined, allow-listed and budgeted |

## 9. Sequence

```
T0   gates                                S-M   first
T1   apidef's swap, proven locally        S+M   after T0                        -> G2, its first step
T2   reading, here                        M     after T1                        -> G1 (a), (d); G2, three more steps
T3   the site index, resolve on it        L     after T1; alongside T2          -> G1 (b), (d)
T4   several documents                    L     after T3                        -> G1 (c)
T5   beyond references                    M ea. first item after T3, third after T4 -> G1 (e); G2, one more step
T6   finish, then publish                 S-M   last                            -> the release; apidef's branch merges
T2b  reading, in @tabnas/yaml             S-M ea. as instructed, any time       -> G1 (a); G2, the last step
```

## 10. Verification at each step

```sh
(cd ts && npm test)                       # the TypeScript suite, shared and TypeScript-only fixtures
make test                                 # every suite in the repository stays green
node tools/corpus/sweep.cjs               # the corpus, with progress lines; then the ledger diff
node tools/apidef-gate.cjs ../apidef      # apidef's suite and models: this checkout against the release apidef installs
```

A phase is complete when its fixtures are green, its acceptance line
holds, the ledger says what changed, and its documentation page says
what the code does.

## 11. What each revision changed

**On the release of 0.1.3**, on 1 January 2027:

- **One dispatch released every part.** tabnas/openapi#25 moved the
  version in the seven files that state it, and nothing else, and merged
  as b15822c. Once `main` was green on that commit, `release.yml` was
  dispatched on it with `go` true, run 53212499280, at 22:55 UTC. npm
  has 0.1.3 since 22:56 UTC, with a SLSA provenance attestation, and
  crates.io since 22:56 UTC. The Go proxy serves v0.1.3, and the C
  library's GitHub Release `go/v0.1.3` was published at 23:01 UTC, its
  darwin library included, in one attempt. Both tags, npm, the Go proxy
  and crates.io name that commit.
- **Go and the C library read what W14 was.** v0.1.2 took yaml 0.5.34,
  and v0.1.3 takes 0.5.35, as the block below has it. Each released form
  was installed from where its users take it, and given two texts:
  `a: /* c */ [x, y]`, and a list with a bracket in a comment inside it.
  All four read both as they are written. The same check on 0.1.2 has Go
  and the C library misread both, and npm and Rust read them, since an
  install of those takes 0.5.35 already.
- **The crate's trusted publishing works.** It was the first release to
  use the entry that the maintainer made for `release.yml` on
  28 December 2026. crates.io records the crate as published by that
  run, from that commit, and by no user.

**On the move to `@tabnas/yaml` 0.5.35**, on 30 December 2026:

- **The Go module and the crate name yaml 0.5.35**, where they named
  0.5.34. It is the latest release and the first with W14's repair. Only
  the version and its checksums moved in `go/go.mod`, `go/go.sum`,
  `rs/Cargo.toml` and `rs/Cargo.lock`. A new npm install took 0.5.35
  already.
- **Eight rows of `raw-json.tsv` hold what W14 was**, in every
  implementation: a comment before a list or a map, and a bracket in a
  comment inside one. Three are JSON with comments and five are YAML.
  The five are the ones 0.5.34 misread: with it, they fail in TypeScript
  and in Go, and no other row does.
- **The two hidden chains say what is read.** Cases 9 and 10 of
  `test/long/parse.json` give the lists themselves, where they gave how
  many there are. `ts/test/hostile.test.ts` names the size at which each
  chain passes a budget of 500: 505 and 501, which is how `weigh` counts
  the two texts. With 0.5.34 all three fail.
- **The floor of the yaml peer moved with the rows**, by Decision 33,
  to 0.5.35 from 0.5.33. Measured again, with every other peer at its
  latest, 0.5.35 passes, and 0.5.34 and 0.5.33 fail eight tests each.
  The eight of 0.5.34 are the five rows, the two cases and one test of
  `ts/test/hostile.test.ts`. The five peers pass together at their
  floors.
- **One Go parser and several parses at once** were measured again. With
  0.5.34, 3,200 parses by 32 goroutines on one parser ended the process.
  With 0.5.35 each gives its own document, and the race detector reports
  nothing, since the grammar keeps the state of a parse in the parse's
  own context (tabnas/yaml#159). The engine still allows an instance one
  parse at a time. So `Parse` keeps its pool and the pages their advice,
  and both now give the engine as the reason.
- **The corpus does not move.** Swept under both readings on the
  released packages, the 8,986 documents change no ledger row and no
  figure of either baseline. Only the versions the baselines name are
  new: json 0.5.21, parser 0.12.22 and yaml 0.5.35, where they named
  0.5.20, 0.12.21 and 0.5.34, and this package's 0.1.2, where it was
  0.1.0.
- **`parse` takes about as long as it did.** With only the yaml release
  swapped, and four readings with each, 0.5.35 takes 2 to 6% longer over
  three YAML descriptions of 10 to 11 MB, where the readings of one
  release differ by as much. Over the smaller of Microsoft Graph's two,
  26 MB, it takes 29.3 seconds, and 0.5.34 takes 29.2.
- **The other checks** ran on the tree of this change. The suite: 1,909
  tests and the 11 of the prose gate. The documents run: every figure as
  recorded, 925 descriptions with nothing left unresolved and each
  bundle agreeing with its documents. The apidef gate at apidef 36e4394,
  from which apidef 11.8.0 was published, in 105 seconds: 4,088 of 4,089
  tests, one skipped as on apidef's `main`, and 155 of 155 definitions
  byte-identical, with yaml 0.5.35 in the candidate and 0.5.34 in the
  base. The preset comparison: no difference in 167 shapes, 6,000
  generated documents, 8,964 corpus documents with 13 that `parse`
  refuses, the 53 fixture rows and the nine documents over 10 MB.
- **On `main`**, on 1 January 2027, once tabnas/openapi#23 had merged as
  dbda9bd. The change went onto it with no file different. The suite,
  the Go checks and the Rust gate ran again, with the same figures. So
  did the apidef gate, since apidef's `main` had moved: at 0aed72f, at
  version 11.10.0, in 138 seconds, 4,476 of 4,477 tests pass, one
  skipped as on apidef's `main`, and 156 of 156 definitions are
  byte-identical.

**On how the apidef gate writes an output down**, on 30 December 2026:

- **The gate failed at apidef's `main` through a fault of its own.**
  apidef added `deep-share-def.json` that day: 27 schemas, of which each
  but the last names the next one twice. The gate's helper wrote
  apidef's guide and model as plain JSON, which copies a schema out for
  each path to it and comes to 55 GB there. Both sides passed the limit
  of 300 seconds, so that definition could not be compared, and the gate
  ended with 1. The pipeline itself takes well under a second on it,
  with this checkout and with the release.
- **Each distinct value is written once**, by
  `tools/apidef-gate/values.cjs`. Two texts are the same exactly where
  the plain JSON is, whatever either side shares, so the gate holds what
  it held. For every other definition the new text reads back as the
  JSON that the old one was, 58 MB of it in 7. Where two outputs differ,
  the values of both are numbered in one table, in which equal values
  have one number, and only the way to the first difference is walked.
- **An output that cannot be written is a failure of the run.** The
  helper used to record it as apidef's own error, and two sides with the
  same error compare as equal.
- **An independent review of the first form of this found it worse than
  plain JSON in two ways.** It followed the nesting on the stack, and
  stopped at about 230 levels, where plain JSON stops at about 4,400:
  the deepest output of today has 72. And a member named
  `constructor`, `toString` or `valueOf` on one side alone, which every
  object inherits, ended the run with an error that named no definition.
  Nothing in it is recursive now, a member is looked for among the map's
  own, and `ts/test/apidef-gate.test.ts` holds both, with an output
  20,000 levels deep. On 860,000 random pairs of outputs the first form
  gave the verdict of the comparison before it. It passed one kind of
  difference that those pairs did not have, and no output of today has:
  two values whose `toJSON` gives a map with a `toJSON` of its own. The
  repaired form tells them apart. On 210,000 pairs, 140,000 of them
  drawn with such values among the kinds they may hold, it gives the
  earlier comparison's verdict on each.
- **The gate at apidef 588b2e5**, two commits past apidef 11.7.0, passes
  in 84 seconds: 4,021 of 4,022 tests with one skipped as on apidef's
  `main`, and 152 of 152 definitions byte-identical. With `resolve`
  made to drop the first row of its `ignored` report, it ends with 1:
  six of apidef's tests fail, and the three definitions that have a
  header apidef ignores differ.

**On the C library's GitHub Release**, on 30 December 2026:

- **T6's item 4 is done.** On the maintainer's word, the failed jobs of
  `release.yml`'s run 52315391288 were run again, from 12:11 UTC. A
  macOS runner took the darwin build this time, its arm64 library and a
  new `manifest.json` were attached, and the Release `go/v0.1.2` was
  published at 12:18 UTC. Its five libraries match the hashes that
  `manifest.json` gives them, and the Linux amd64 one, downloaded and
  called through its C interface, reads both forms of `test/petstore/`
  to the same tree. The entry below was written while the Release was a
  draft.

**On the release of 0.1.2**, on 28 December 2026:

- **npm.** `release.yml`, dispatched on `main` with `go` false, run
  52310140559, published 0.1.2 over npm's trusted publishing, with a
  SLSA provenance attestation, and wrote `ts/v0.1.2` at 524c385, the
  head of `main` since tabnas/openapi#22 merged. The dispatch of
  26 December 2026, run 51954924403, had met a trust record that did not
  match, and npm refused both of its attempts with E404, so nothing was
  published then. The maintainer set the record up again.
- **The crate.** Its first publish, 0.1.2, was the maintainer's, by
  hand, the same day. Admin's `tasks/crates/tp-create.sh rest`, which
  makes the crate's two trusted-publisher entries, stopped at its first
  request, since zsh read `$r:release.yml` as the `:r` modifier. The
  maintainer made the two entries directly, and the script's repair is
  admin's.
- **Go and the C library.** `release.yml`, dispatched again with `go`
  true, run 52315391288, found 0.1.2 on npm and on crates.io and
  published nothing to either. It wrote `go/v0.1.2` at 524c385, which
  the Go module proxy serves. GitHub found no macOS runner for the C
  library's darwin build in 15 minutes and cancelled it, and again on a
  re-run of the failed jobs, so the job that publishes the GitHub
  Release did not run, and the Release is a draft.
- **The check** of "Releasing" in `AGENTS.md` passed: npm's `gitHead`,
  `ts/v0.1.2`, `go/v0.1.2` and the release commit recorded before the
  dispatches name 524c385. T6's item 4 is done but for the C library's
  GitHub Release.
- **W14's repair is released.** `@tabnas/yaml` 0.5.35, published on
  25 December 2026 from fcb8ff1, two commits after tabnas/yaml#157, is
  the first release with it. Section 2.3 and the guide say so, and what
  else follows from it is open, as the handover's item 4 lists.

**On apidef's merge**, on 16 December 2026:

- **apidef's side of the swap merged**, as voxgig/apidef#230, on
  12 December 2026, at 1976d5e, once npm had had 0.1.1 for two days.
  Its first parent is ae09717, apidef's `main` just before it, at
  version 10.0.0, and its second the branch, level with that, so the
  merge differs from ae09717 by the swap alone: six files of source and
  fixtures, apidef's manifest and lock, and one page of its reference. apidef 10.1.0,
  published from 3fc5d70 the same day, is the first release of apidef
  that imports this package. It names the peer `>=0.1.1`, and its lock
  installs 0.1.1 from the registry. T6's item 5 is done, and no branch
  of apidef is kept level any more.
- **The merge left the apidef gate comparing nothing.** Both of its
  sides ran apidef with this checkout, so on apidef's `main` the
  candidate and the base ran the same code, and every comparison was
  equal by construction. On 16 December 2026 the maintainer chose to
  compare with the release. The base runs apidef with the copy of
  `@tabnas/openapi` that apidef's clone installed, and the candidate
  with this checkout's build, both at the clone's commit by default.
  Step 4 holds each side to its copy, and names
  both versions in the output and in `--report`. Where the clone has no
  copy installed, or a link, or a copy that npm's record does not show
  it fetched from a registry at that version, the gate stops with 2 and
  never falls back to this checkout. A base
  from before apidef's import of the package has no copy, needs none
  installed, and runs apidef's own resolver, which is how the swap
  itself is still compared.
- **The gate's runs**, with Node 24.22.3, apidef's clone at 3fc5d70,
  this checkout's 0.1.2 in the candidate and npm's 0.1.1 in the base:
  3,609 of 3,610 tests pass, none fails, one is skipped as on apidef's
  `main`, and 124 of 124 definitions are byte-identical, in 111
  seconds. With the four of
  [`apidef-swap/definitions/`](apidef-swap/definitions/), 128 of 128,
  in 99 seconds. With the base at ae09717 and apidef's own resolver,
  the same figures, in 101 seconds. With a change made to fail it,
  `resolve` dropping the first row of its `ignored` report, the gate
  ends with 1, in 114 seconds: four of apidef's tests fail, and three
  definitions differ, the three of the four that have a header apidef
  ignores. The change was taken out again. On the final build, with
  the four, 128 of 128 again, in 103 seconds.
- **What the base refuses**, on a scratch clone of apidef at 3fc5d70
  whose `node_modules` was the clone's own but for this package: no
  copy, a link to this checkout, a copy that npm's record does not
  name, and this checkout's `package.json` put over the copy npm
  installed. The gate ends with 2 on each, in under a second, and
  names it. The third was taken for a release until the gate held a
  copy to npm's record.
- **The suite**: 1,884 tests and the 11 of the prose gate, all passing.
  Nothing else ran: the change is to the gate and to pages, and the
  package's source is as it was.

**On the fourth review of Decision 37**, on 5 December 2026:

An independent review read what the fifth round and the last repairs
changed, 648a424 to 2341312. It wrote sets of its own, and ran about
63,000 generated ones under seeds the branch had not had: 1100 to
1105, 1110 to 1113, 1120 to 1123, and the first generator's from
9,000,001. It reported a cost that had become quadratic, a hole in the
check, a gate that a document nothing names could set, two claims of
these notes that were too wide, and limits. A second pass read the
answers, and found one thing more in the check. Six commits answer
them, and none changes what `resolve` does:

- **`forget` took the square of the members left out.** A member
  beside a reference is written before the reference is decided, and
  is left out where the target takes the reference's place, or where
  the description's version does not read it. The rows written for it
  were taken back by a pass over the rows for each such member, and
  no pass was counted. The review's set, a 3.0 description under
  `slots: 'all'` with 20,000 members beside a reference in data, took
  11,144 ms here, where `main` takes 277. bb24824 looks once at what
  the members left out beside one reference recorded, and counts each
  look with the copying: the set takes 343 ms. The review's other
  shape, members that 3.1 reads and 3.0 did not beside a reference of
  a 3.0 document, takes 221 ms at 8,000 members, where `main` takes
  231 and the reviewed head took 4,329. At 30,000 members the two
  shapes take 475 and 780 ms, where `main` takes 409 and 724.
  `forget` also takes back all that was recorded for such a member,
  where it took the rows of `left` and `dialects` alone: the
  `embedded` row of a target written in it, the references and the
  parts recorded there to be looked at once every target has its
  place, and the place a target was given there. That last was wrong
  on `main` too, where a later reference to the target named the
  place in the member, which the bundle does not have:
  `test/bundle/member-left-out-takes-its-place.json` pins it.
  `ts/test/bundle.test.ts` holds the steps to growing by the same
  number for each member, and 30,000 members to eight seconds, where
  they take about half of one.
- **A document that nothing names could set the gate.** The last
  repairs asked Decision 37's questions of content that nothing typed
  wherever the set has a document of another version, and the set was
  every document given. So a 2.0 document given beside a description
  all of one version, and named by nothing, set them: of 4,091 sets of
  one version of `wider` under seed 1120 with `slots: 'all'`, 20
  moved, 13 of them to a reference left `outside` with none of its
  target in the bundle. Each passed the check, and `main` bundles each
  alike with and without the document. b4f7c7c takes the set to be
  the documents that the description leads to: those that a reference
  or a mapping value of it names or lands in, and those that each of
  them leads to in turn, worked out once when first asked.
  `test/bundle/document-nothing-leads-to.json` pins the review's
  smallest set. Against 2341312, on 180,000 sets, 20,000 of each of
  nine runs under the seeds of the last repairs, 19 bundles move, all
  of `fifth` under 1011. Each is now the bundle `main` writes, with
  one `outside` row fewer: the only document of another version in
  each is one that nothing names.
- **The check took any `$id` for an identifier.** Where it reads the
  text of a locator against the base in force, it found that base
  through `resourceAt`, which took any `$id` on the way for a
  resource's. The last repairs had stopped that only where the check
  looks for the members beside a reference written alone. Under
  draft-04 a `$id` is a plain member. On the review's set, a 3.1
  description that names a schema of a 3.2 document, which declares
  draft-04 and has a `$id` and a `defaultMapping`, the check failed
  the right bundle, which `main`'s check passes. And it passed one
  that moved the schema the text names into the `$defs` of the schema
  that holds the text. bf621f0 reads the member that the dialect in
  force reads as an identifier: `id` under draft-04 and `$id` after,
  and neither beside a `$ref` that stands alone.
  `test/bundle-held/locator-under-an-identifier-its-dialect-does-not-read.json`
  holds the set, and `ts/test/bundle.test.ts` the wrong bundle.
- **And it read a dialect by a pattern of its own**, which the second
  pass found. Any `$schema` with `draft-04` in it was draft-04 to the
  check, where the build reads a URI that it does not know as 2020-12.
  So a schema that declares `https://o.example/draft-04/x` beside a
  `$id` starts a resource for the index and none for the check, which
  failed the right bundle and passed a wrong one. f54c84a asks the
  build's own `dialectOf`, with 2020-12 where nothing is declared.
  `test/bundle-held/identifier-under-a-dialect-the-package-does-not-know.json`
  holds the review's set, and the test its wrong bundle. The
  generators write only the four dialect URIs that the build knows,
  so on their sets the two readings agree.
- **The locator rule does not reach a description of 2.0.** The fifth
  round said that a locator only its own version reads is brought,
  and its text written to name what it named. That holds where the
  description's version reads the object that holds the locator, as
  3.1 reads a discriminator of 3.2. A description of 2.0 has no Link
  Object and no map for a discriminator. There the object is listed
  as `type`, and its text stands as it was written. On the review's
  set, a 2.0 description that has its own `/q get`, and a response
  that names one of a 3.0 document whose Link has `operationRef:
  '#/paths/~1q/get'`, the text in the bundle names the description's
  own operation. The build before the fifth round writes the same, so
  the claim was too wide, and not the code. ee15837 pins the case,
  `test/bundle/locator-in-an-object-its-version-has-not.json`, and
  these notes, the reference and the conformance statement say so.
  `main` writes `b.json#/paths/~1q/get`, with an `outside` row. The
  check passes both, since it holds no text inside a part listed as
  `type`, and which text a 2.0 bundle writes there is put to the
  maintainer.
- **Some rows are taken at their word.** The fifth round said that
  every row the bundle reports is held to its place. A row of `left`
  for a reference or a locator is, and a row of `dialects`. The rest
  are not. A `type` row excuses the part at its place, whatever the
  documents have there, so one at the root excuses the whole bundle.
  A `version` row is held by taking its field out of the documents
  and comparing again, so it excuses the member it is put on. An `id`
  or `anchor` row lets a member of that name and value be gone
  wherever it is. And no row of `embedded` is held.
  `tools/corpus/bundle-mutate.cjs` changes no row, so its figures say
  nothing of this. It matters most for a bundle that another
  implementation writes, whose rows the check takes on that
  implementation's word. The guide and the porting brief say so now,
  and the check is as it was.
- **What was known, and is stated.** On sets that have a document of
  another version, the reviewed head left a reference `outside` where
  `main` and the build before the last repairs bring its target: 6 of
  10,000 sets of `fifth` under 1111 and 17 of 6,000 of `wider` under
  1112, both with `slots: 'all'`, and each passing. They are of the
  kind the cost below counts. On sets of one version, 57 of `review`
  and 12 of `wider` moved against `main`, each a gain of 548046a, as
  the fifth round's block says.
- **What `forget` still leaves.** An anchor that content in a member
  left out declared stays declared in its space. A target that a
  reference in such a member brought among the components stays
  there, and nothing in the bundle names it. A reference in a member
  that is kept, to a place in one that is left out, names nothing in
  the bundle, as on `main`. Three things more that the review noted
  are older than the range. `byPlace` writes a reference that names
  nothing in a resource, by the resource's identifier, as an absolute
  reference into the document the resource is in (`BP.json` of the
  review): the bundle is its own bundle, and the reference names a
  document that its text did not. The mutation tool counts a change as
  brought content or as elsewhere by whether it is under an `embedded`
  row. And two of the review's sets list a `type` row for a whole
  schema where only its `$id` or its `$anchor` was left out.
- **Two sets that `main` passes failed for the check alone.** The
  confirmation runs below found two sets of `fifth` under 1037 with
  `slots: 'all'`, 49110 and 84268, that the branch had failed since
  the second review and that `main` passes. Cut down, neither is a
  defect of the bundle. On 84268 the bundle's tree is `main`'s, and
  on 49110 it differs by a `$schema` left out with a `sibling` row,
  which 3.0 does not read. Each lists a `type` row that `main`'s does
  not, and without it the check passed. Where a part is listed, the
  check holds the fields of each reference that reads the part on
  their own, and that holding was the stricter in two places. A
  reference that the bundle leaves, and says so, was held to the
  fields the documents gave it combined with what it names: it now
  stands as any left reference does, with what is beside it held as
  for one. And a `$schema` that a row of `dialects` gives was taken
  for a member the bundle added: it is allowed there as it is
  elsewhere. be877b5 holds the two sets, cut down, as
  `type-row-on-a-reference-the-bundle-leaves.json` and
  `type-row-beside-a-dialect-the-bundle-gives.json`, and the test
  fails a wrong bundle at each place. A `type` row says more of a
  bundle, and is not to make the check stricter.
- **The confirmation runs**, on be877b5, under seeds no build had had:

  | Generator | Seed | Slots | Failed | Refused for a bound | With a `type` row |
  |---|---|---|---|---|---|
  | `fifth` | 1036 | default | 5 | 0 | 28,950 |
  | `fifth` | 1037 | all | 4 | 0 | 25,108 |
  | `versions` | 1038 | default | 0 | 0 | 31,804 |
  | `versions` | 1039 | all | 0 | 0 | 23,955 |
  | `review` | 1040 | default | 0 | 167 | 6,224 |
  | `review` | 1041 | all | 0 | 0 | 15,267 |
  | `wider` | 1042 | default | 0 | 141 | 25,888 |
  | `wider` | 1043 | all | 0 | 0 | 34,320 |
  | `first` | 8,300,001 | default | 0 | 0 | 0 |
  | `first` | 8,400,001 | all | 0 | 0 | 0 |

  Each run is 100,000 sets. The nine that fail are each of `fifth`, and
  `main` fails each of them on its own bundle and its own check. Under
  1036 three are a reference that the documents leave as written and the
  bundle resolves (sets 326, 25142 and 91907), one is the inverse
  (75854), and one an example whose value differs (91233). Under 1037
  with `slots: 'all'` one is a schema whose members differ (51446), two
  are a reference in an extension that named nothing in the documents
  and names something in the bundle (62848 and 88665), and one is a
  reference that the documents resolve to a value, which names nothing
  in the bundle and is not reported (93013). Sets 49110 and 84268 under
  1037 pass, by be877b5. The fifth generator fails about one set in
  22,000 of its own, and the other four fail none.

- **The two checks compared.** On 200,000 more sets, 20,000 each way
  of each generator under seeds 1044 to 1051 and from 8,500,001 and
  8,520,001, the same bundles were held to the check as it was at
  ee15837, before f54c84a and be877b5, and to the final one. They part
  on two sets of `fifth` under 1045 with `slots: 'all'`, each failed
  by the first and passed by the second. On 8521 the bundle gives a
  `$schema` that a row of `dialects` lists, inside a listed part, and
  `main` fails the set on its own check and on the final one. On
  13728 a reference that the bundle leaves is inside a listed part,
  and `main` writes the same tree and passes both. The final check
  fails none of the 200,000 that the earlier one passes.
- **The measure of the check**, on be877b5 and the 15,000 sets of the
  fifth round's table, is what it was on 2341312: of 11,917 changes it
  fails 11,197, and passes 347 that resolving does not see, 134 in a
  `type` part, 219 in brought content the comparison does not come to
  and 20 elsewhere. The documents run on the same tree gives every
  figure that `test/corpus/documents.json` records.
- **What the repair costs against `main`.** Where the bundle would
  read a target of another version otherwise than its document did,
  the repair leaves the reference `outside`, naming the target in its
  own document, and lists a part that it brings and reads otherwise as
  `type`. `main` brings every target and lists neither. On 20,000 sets
  of each of six runs, on be877b5, by the sets that have a document of
  another version:

  | Generator | Seed | Slots | Sets | With a `type` row | `type` rows | `outside` rows | More `outside`: `main` passes, fails |
  |---|---|---|---|---|---|---|---|
  | `versions` | 1013 | default | 20,000 | 13.5% to 31.8% | 3,587 to 11,396 | 7,380 to 9,623 | 910, 1,105 |
  | `versions` | 1014 | all | 20,000 | 6.6% to 24.7% | 1,719 to 8,058 | 7,225 to 8,096 | 773, 93 |
  | `fifth` | 1011 | default | 20,000 | 11.4% to 28.8% | 2,976 to 10,066 | 6,067 to 7,758 | 737, 818 |
  | `fifth` | 1012 | all | 20,000 | 9.6% to 25.6% | 2,561 to 8,360 | 6,111 to 7,398 | 1,126, 114 |
  | `wider` | 1017 | default | 10,081 | 25.8% to 27.0% | 4,203 to 4,458 | 2,281 to 2,220 | 3, 0 |
  | `wider` | 1018 | all | 10,035 | 46.2% to 23.1% | 7,892 to 2,999 | 4,345 to 9,380 | 3,427, 0 |

  Each pair is `main`'s figure, then the repair's. The last column
  counts the sets where the repair leaves more references `outside`
  than `main`, by whether `main`'s bundle passes the repair's check.
  Of those 9,106 sets, `main`'s bundle passes in 6,976: there,
  bringing the target loses nothing that the check sees, and the
  reference left `outside` is what the repair costs. In the other
  2,130 it fails. `main` leaves more `outside` than the repair in 325
  sets. The `sibling` rows rise too, from 530 to 1,227 under 1014,
  from 661 to 2,047 under 1012 and from none to 405 under 1018: a
  member beside a reference that one version reads and the other does
  not is left out, and said. On the sets of one version of `wider`,
  9,919 under 1017 and 9,965 under 1018, the repair lists 4,034 and
  7,414 `type` rows where `main` lists 4,041 and 7,424, and 2,328 and
  4,681 `outside` rows where `main` lists 2,380 and 4,822: the one
  repair that reaches a set of one version takes rows away. The
  figures are those of 2341312 but for `fifth` under 1011, where
  b4f7c7c takes away 19 `outside` rows, in sets where `main`'s bundle
  passes, and adds two `type` rows. Bringing such a target, with
  what is read otherwise listed as `type`, would keep the bundle
  whole, and is the other course. Which of the two a bundle takes is
  put to the maintainer, and so is which text a locator has in a
  bundle of 2.0, above.

**On the last repairs of Decision 37, before its pull request**, on
5 December 2026:

- **The head of the fifth round was run under seeds it had not had.**
  100,000 sets each way of each generator: `fifth` under 1011 and
  1012 with `slots: 'all'`; `versions` under 1013 and 1014; `review`
  under 1015 and 1016; `wider` under 1017 and 1018; `first` from
  8,000,001 and 8,100,001. It failed 15: nine and five of `fifth`, and
  one of `wider` under `slots: 'all'`. `main` fails each of the 14 of
  `fifth` on its own check. The one of `wider` is the rule on the
  members beside a left reference, below.
- **The regression of the earlier rounds is repaired.** `fifth` 622
  set 2840, with `slots: 'all'`: a 3.2 description names a schema of a
  2.0 document, and a member of that schema which 2.0 reads as data
  and 3.2 as a schema names content of a document that declares no
  version. Nothing gave that content a type. The bundle put it among
  the schemas, where a reference in it gave a type to the part it
  lands on, and a reference in data in that part came to an `allOf`
  with the member beside it. The cause was the gate of the second
  review's repair, a30aa3a on this branch, which asked what Decision
  37 asks only of a target whose own document is of another version:
  a document that declares no version is read by the description's.
  `across` asks it too of content that nothing gave a type, wherever
  the set has a document of another version. A set of one version has
  none, so the gate is there what it was.
  `test/bundle-held/untyped-content-given-a-type-across-versions.json`
  holds the set, cut down; `main` passes it. Compared with the head
  before the repair on 18,000 sets under seeds 1022 to 1027, 3,000
  each way of `fifth`, `versions` and `wider`, 25 of the 15,002 sets
  with a document of another version moved, and none of the 2,998 of
  one version. Each of the 25 passes the check on both builds. 22
  leave one reference `outside` more, three of them with a `type` row
  fewer, and three list the same rows or one fewer.
- **The check follows a reference written alone as resolving reads
  it.** Where the bundle writes a left reference alone, naming the
  reference itself put in a place of its own, the check looks for the
  members there. It read the fragment in the schema resource of the
  place, and `resourceAt` takes any `$id` on the way for a
  resource's. One in a schema of draft-04, which reads `id`, or
  inside plain JSON, is none, and the check then looked inside that
  map and said the member was gone. It takes what the text names from
  the bundle's own provenance, where resolving read the reference.
  `fifth` 622 set 86019 and `wider` 628 set 30628, which the fifth
  round's block lists, failed for this alone, on `main`'s bundle as on
  this branch's: `test/bundle-held/reference-alone-under-an-identifier-not-read.json`
  holds both, cut down. `tools/corpus/bundle-mutate.cjs` counts the
  same with the change as without it, on 1,500 sets each way of
  `fifth` and `wider` under seeds 712, 713, 718 and 719.
- **One loss is older than the branch, and is listed.** `wider` 1018
  set 88671, with `slots: 'all'`: a reference in data with a member
  beside it names a reference, which names one that names it back.
  The bundle writes each target in the place of the reference to it,
  and the last stands as `cycle`. The member beside the first is not
  in the bundle, where resolving the documents leaves the first as
  written, with its member. `main` writes the same bundle, and its
  check, which has no rule for the members beside a left reference,
  passes it. A repair says the member with a `sibling` row, where the
  target that took the reference's place is itself a reference that
  stands.
- **A set of one version**, on 2341312, against `main`: 51 of
  4,000 and 32 of 3,000 of `review` (seeds 900, and 902 with
  `slots: 'all'`), 21 of 1,959 and 16 of 1,502 of `wider` (901 and
  903), and none of 4,000 and 3,000 of `first`. They are the figures
  of the fifth round, as they have to be. Each of the 120 lists the
  same rows as `main`'s bundle or fewer.
- **The measure of the check on 2341312**, on the 15,000 sets of the
  fifth round's table: of 11,917 changes it fails 11,197, and
  passes 347 that resolving does not see, 134 in a `type` part, 219 in
  brought content the comparison does not come to, and 20 elsewhere.
- **The final runs**, on 2341312, under the seeds of the first bullet
  and `fifth` 622 again with `slots: 'all'`:

  | Generator | Seed | Slots | Failed | Refused for a bound | With a `type` row |
  |---|---|---|---|---|---|
  | `fifth` | 1011 | default | 9 | 0 | 29,124 |
  | `fifth` | 1012 | all | 5 | 0 | 25,357 |
  | `versions` | 1013 | default | 0 | 1 | 31,526 |
  | `versions` | 1014 | all | 0 | 0 | 24,345 |
  | `review` | 1015 | default | 0 | 171 | 6,309 |
  | `review` | 1016 | all | 0 | 0 | 15,396 |
  | `wider` | 1017 | default | 0 | 138 | 26,199 |
  | `wider` | 1018 | all | 1 | 0 | 34,481 |
  | `first` | 8,000,001 | default | 0 | 0 | 0 |
  | `first` | 8,100,001 | all | 0 | 0 | 0 |
  | `fifth` | 622 | all | 5 | 0 | 25,431 |

  The 15 under the new seeds are the sets the head of the fifth round
  failed under them, each with the message it had there. `main` fails
  each of the 14 of `fifth` on its own bundle and its own check. The
  nine under the default slots are each a reference that the documents
  leave as written and the bundle resolves (sets 15259, 23326, 29817,
  34348, 41727, 47924, 50085, 77840 and 98342). The five under
  `slots: 'all'` are an `allOf` where the documents have none (18028),
  a reference in an extension that named nothing in the documents and
  names something in the bundle (71260), a member more and a member
  fewer than the documents have (75176 and 88603), and a reference
  that the documents resolve and the bundle leaves as written (95323).
  The one of `wider` is the loss above. Under 622 with `slots: 'all'`
  five fail, where the fifth round's run failed eight: the three that
  block lists as the inverse and the two in an extension (39551,
  54299 and 93474; 40397 and 92060). Sets 2840 and 86019 pass, by the
  two repairs above, and 59071 by 6db949b; `main` fails each of the
  five on its own check, and passes those three. Fewer sets list a
  `type` row than on the head in two of the runs, 29,124 where it
  had 29,150 under 1011, and 34,481 where it had 34,495 under
  1018 with `slots: 'all'`. The other counts are the head's. There the
  repair leaves a reference `outside` where the head brought its
  target and listed a part of it.

**On the fifth round of Decision 37**, on 5 December 2026:

- **A row for a reference or a locator, and a row of `dialects`, is
  held to its place.** The fourth review found the first wording of
  this, every row, too wide, and its block above says which rows the
  check takes at their word. A row of
  `left` has a reference or a locator at its place; a member that is
  left out takes its rows along (`forget` in `copy`). A map that the
  bundle adds where targets are put holds only names that an
  `embedded` row is on the way to. A row of `dialects` has its
  `$schema` at its place. `test/bundle-held/` has a set for each, and
  `ts/test/bundle.test.ts` a wrong bundle the check fails.
- **What is beside a reference the bundle leaves is what was beside
  it**, by name, and by value for each member that is no map or list,
  whether the reference is in `left`, is cut as a cycle, or names
  nothing in the bundle. Where the bundle wrote the reference alone,
  naming the reference itself put among the components or a
  resource's definitions, the members are looked for there. The
  bundle leaves out a member beside a reference in data that it writes
  where a type is read, and now says so with a `sibling` row; it had
  left such members out with nothing said. A part listed as `type` is
  not compared.
- **A left reference names where its pointer came to**, as a
  reference that is found is named: the check takes that place as
  what it named, beside the place its text names alone. Inside a part
  listed as `type` the text is not held to the documents, since they
  read it as the part was read.
- **A left reference is read against the right base.** A schema of a
  2.0 or 3.0 document that declares a dialect and an identifier, which
  the bundle's dialect reads, would start a resource in a bundle of
  3.1 or later: the identifier is left out with an `id` row. In a
  bundle of 2.0 or 3.0, a left reference that named its place by a
  resource identifier names the place in its own document, and a left
  text that names what it named is taken for the old text where the
  resolved trees compare it.
- **A locator that only its own version reads is brought.** A mapping
  value, a `defaultMapping` or an `operationRef` that the description's
  version reads as data, in an object that it still reads as that
  object: what it names is brought, its text is written
  as a URI reference that names that, a component's name included and
  from inside a resource, and it is listed with a `version` row. It
  gives what it lands on no type in the bundle. The check holds its
  text, read against the base in force at its place, to naming what
  the documents found. `test/bundle/default-mapping-of-another-version.json`
  pins one; `defaultmapping-31` of the review is
  `locator-only-its-version-reads.json`.
- **`isPointedAt` marks once for each location.** A chain 900 deep by
  `not`, with a reference to every level, took 133 to 201 ms on
  `main`, was refused with `openapi_work` after 281 to 381 ms on the
  build before the round, and takes 110 to 178 ms. The review's set
  took 188 ms on `main` and takes 156.
- **A list stays outside a resource only where its items are read
  otherwise** among the resource's definitions:
  `test/bundle/list-in-resource-definitions.json` is a list that the
  definitions read as data, put there as a set of one version is.
- **The tool says what kind of change the check passes.**
  `tools/corpus/bundle-mutate.cjs` counts a change it passes as not
  seen by resolving (the bundle resolves to the same tree), in a part
  listed as `type`, in brought content the comparison does not come
  to (inside an `embedded` row, where no object the change moves is
  one the check compared), or elsewhere. On 1,500 sets of each
  generator each way, under seeds 712 to 719 and from 7,120,001 and
  7,130,001, 15,000 sets:

  | Build | Changes | Caught | Not seen by resolving | In a `type` part | Brought, not come to | Elsewhere |
  |---|---|---|---|---|---|---|
  | this round | 11,919 | 11,198 | 347 | 135 | 219 | 20 |
  | `main` | 11,448 | 10,312 | 323 | 88 | 306 | 419 |

  The blind area is older than the round, and the check sees more of
  a bundle than `main`'s does: `main` also writes more bundles that
  fail it, which are not counted. What it does not compare, by kind:
  a change resolving does not see; a `type` part; brought content the
  comparison does not come to, which is what only a mapping value or
  another locator names, what is come to only through a listed part
  or a reader of one, and what is beside a left reference where the
  rule above does not reach. The 20 this round passes elsewhere were
  classified by tracing the check, and are of five kinds: a change
  under a part the check allows as loose (`fifth` 712 sets 567, 569
  and 614, `fifth` 713 set 159); a member with a `$ref` in it removed, where the check
  visits the place and no allowance applies (`fifth` 713 sets 230 and
  368, `versions` 714 set 1043, `versions` 715 sets 272 and 1334); a
  change to a leaf of a listed part (`fifth` 713 set 270, `versions`
  715 set 244); a whole map of components removed (`fifth` 713 sets
  773, 779 and 1289, `versions` 714 set 1367, `wider` 719 sets 341 and
  824, `review` 717 set 1313); and an `$anchor` removed (`first`, sets
  257 from 7,120,001 and 1079 from 7,130,001). `main`'s 419 were not
  classified.
- **The review's measure**, 22 of 119 and 335 of 645 passed, is
  brought content that the comparison comes to only through a listed
  part: 22 of 22 and 335 of 335. It is not the allowance for a part's
  own content reaching other places.
- **A set of one version moves only by a repair with a held set.** On
  4,000 sets of `review` under seed 900 and 3,000 under 902 with
  `slots: 'all'`, 51 and 32 sets moved; of `wider`, 21 of 1,959 sets
  of one version under 901 and 16 of 1,502 under 903 with
  `slots: 'all'`; of `first`, none of 4,000 from 7,000,001 and none of
  3,000 from 7,100,001 with `slots: 'all'`. Each of the 120 is 548046a,
  a reference in a schema resource of the description that names the
  description by its URI and stands as written, where `main` copied
  its target into the resource's definitions: the build with that
  branch taken out bundles each of the 120 as `main` does. `main`
  passes the check on each, and each of its bundles is its own
  bundle; on the set 548046a holds,
  `description-named-from-its-own-resource.json`, of a 3.1
  description and a 3.0 document, `main` passes the check and writes a
  bundle that is not its own bundle. The `regioned` hunk of that
  branch, which counts the landing on a part a reference typed, is of
  548046a too, and no held set or case holds it: each passes without
  it, the review's `regioned.json` among them.
- **The tail, by cause.** The final runs below failed 20 sets. Each
  but four fails on `main` too, and `main`'s check passes none of
  those 16.
  - Seven are a reference that the documents leave as written and the
    bundle resolves, in the description's own content in a place its
    dialect reads as data, where a reference or a mapping value of a
    document of another version lands (`fifth` 621 sets 2485, 5078,
    6887, 34003, 40808, 46289 and 51975).
  - Four are the inverse: a reference that the documents resolve and
    the bundle leaves as written (`fifth` 621 set 77383, `fifth` 622
    sets 39551, 54299 and 93474).
  - Two are a reference in an extension that named nothing in the
    documents and names something in the bundle (`fifth` 622 sets
    40397 and 92060).
  - One is an `allOf` that the documents give one item more than the
    bundle (`fifth` 621 set 87424), one a list where the bundle has a
    map (`fifth` 621 set 90229), and one a left reference's text in a
    resource whose identifier a schema of another document has too
    (`fifth` 621 set 12047).
  - One is a regression of the earlier rounds against `main`: `fifth`
    622 set 2840, with `slots: 'all'`, where the documents read a
    reference with a `summary` beside it as no schema and the bundle
    reads it as one, and writes the `allOf` of the sibling rule.
    `main`'s bundle agrees with the documents there; it fails this
    round's check only for a row of `left` with no reference at its
    place. Every build of this round fails it the same way. It is
    repaired since: the block above says how.
  - Two are found by the rule on the members beside a left reference,
    on `main`'s bundle as on this round's, where `main`'s check has no
    such rule (`fifth` 622 set 86019, `wider` 628 set 30628). Both
    bundles have the members, where the reference names: the rule
    misread where that is, and is repaired since, in the block above.
  - One, `fifth` 622 set 59071, was the bundle taking along the rows
    of a target written over a member it left out, a regression of
    a27dd0f. It is repaired, in 6db949b, and held as
    `row-of-a-target-written-over-a-member-left-out.json`.
- **Not repaired, and listed:** `hand2.json` set 7 of the review, a
  string written as a schema component, and `hand1.json` set 6, a
  `type` row more for a 3.2 `mediaTypes` reference.
- **The final runs**, on 2d06c5f, 100,000 sets each way of each
  generator: `fifth` under 621 and 622 with `slots: 'all'`;
  `versions` under 623 and 624; `review` under 625 and 626; `wider`
  under 627 and 628; `first` from 6,200,001 and 6,300,001.

  | Generator | Seed | Slots | Failed | Refused for a bound | With a `type` row |
  |---|---|---|---|---|---|
  | `fifth` | 621 | default | 11 | 1 | 28,922 |
  | `fifth` | 622 | all | 8 | 0 | 25,430 |
  | `versions` | 623 | default | 0 | 0 | 31,819 |
  | `versions` | 624 | all | 0 | 0 | 24,156 |
  | `review` | 625 | default | 0 | 172 | 6,291 |
  | `review` | 626 | all | 0 | 0 | 15,369 |
  | `wider` | 627 | default | 0 | 135 | 26,089 |
  | `wider` | 628 | all | 1 | 0 | 34,540 |
  | `first` | 6,200,001 | default | 0 | 0 | 0 |
  | `first` | 6,300,001 | all | 0 | 0 | 0 |

  A short run on 6db949b under seeds 660 and 661, 20,000 sets each
  way of each generator, failed four sets of `fifth`, three under 660 and one
  under 661 with `slots: 'all'`, and none of the others. `main` fails
  each of the four, and 2d06c5f fails them the same way.

**On the third and fourth rounds of Decision 37**, on 4 December 2026:

- **The check's half of the rule on left references is built.** The
  text of every reference in `left`, whatever its `why`, is read
  against the base of the place it is written in and against its
  schema resource, and has to name what the reference named in its own
  document. A left reference that names another document, another
  place, or the right place against the wrong base fails.
- **The tail was taken down by cause**, each held in
  `test/bundle-held/`: a `version` row read through chains of
  references and other documents; a dialect given before a field; a
  reference in a listed part; a left reference in a resource named by
  its identifier; a fragment read through another document, written by
  where it lands; a member beside a reference that a pointer reads; a
  field beside a data reference of another version; a reference to a
  value, which types nothing; a part of a resource read otherwise; a
  resource that only a reference made by a pointer; a list among a
  resource's definitions; the description named from its own resource
  (the fourth generator's seed 46, set 20809); and a listed part
  reached by more than one way.
- **A locator that only its own version reads was taken back.** A
  check that failed a mapping value or an `operationRef` that the
  documents found and the bundle neither reads nor names, with a
  bundle that wrote one to name what it named as a `version` row, was
  built. The final runs failed about one set in a thousand of the
  fourth and fifth generators on it under seeds 601 to 604, since the
  bundle writes such a value as a component's name or a URI of another
  document, and both changes were taken back. Those seeds were spent,
  and the final runs of the two generators took 605 and 606.
- **`destAt` walks each location once**, memoised from its parent's
  place and counted. On `cost.cjs`'s `many-to-deep-across` under
  `slots: 'all'`, `bundle` took 19.2 seconds at depth 400 and 40,000
  references, and 4.7 at depth 200 and 20,000, where the build before
  the round took 26.7 and 6.3.
- **An `operationRef` read through a site that is left** is left with
  it only where the site is the description's own: one in another
  document is written again by where it lands, which `crosses` asks
  first, so the test on the sites read through matters there alone.
- **What the review's measure finds now.** The review's measure adds
  a field at a place outside every listed part whose resolved object
  the check counts as a part's own, and asks the check again. Before
  the round it passed 119 of 119 such bundles of the fifth generator
  (seed 501, 4,000 sets) and 661 of 663 of the fourth under
  `slots: 'all'` (seed 502). Now it passes 22 of 119 and 335 of 645.
  Each of those is brought content that the comparison comes to only
  through a listed part, 22 of 22 and 335 of 335: what it compares
  there is the part's, which it does not compare, and not an object
  that the allowance reaches at another place.
- **The `type` share did not move.** On 4,000 sets of each generator
  under seed 611, the build before the third round listed a `type`
  row in 1,158 of the fifth's, 1,300 of the fourth's, 1,102 of
  `wider`'s and 213 of `review`'s; this build in 1,157, 1,299, 1,102
  and 212.
- **The final runs**, on the build with every change of the two
  rounds, from a frozen copy, four at a time, 100,000 sets each:
  `fifth` under seeds 607 and 608, `versions` under 607 and 608,
  `review` and `wider` under 603 and 604, and `first` from 6,000,001
  and 6,100,001, `slots: 'all'` on the second of each pair. Seeds 601
  to 606 of `fifth` and `versions` were spent on builds that were
  taken back. Of the 1,000,000 sets 23 failed: 6 and 5 of `fifth` and
  12 of `wider` under `slots: 'all'`; none of `first`, `review` or
  `versions`. `review` refused 166 for a bound and `wider` 139, under
  the default slots. A `type` row is in 29,029 and 25,283 of the
  fifth's sets, 31,682 and 24,203 of the fourth's, 26,106 and 34,096
  of `wider`'s, and 6,232 and 15,333 of `review`'s.
- **The tail, by cause.** Twelve of `wider` and five of `fifth` are a
  reference left as written whose text, read against the base and the
  schema resource of the place it is written in, names another
  document or place than it named: most name another document where
  the reference named a place of the description. Five of `fifth` are a reference in a part listed as
  `type` that the documents leave as written and the bundle resolves,
  or the reverse (seed 607, sets 13930, 38522, 59192 and 60345, and
  seed 608, set 39337); `fail-fifth-507-17084` of the review is of
  this kind, and `fail-fifth-509-15096` resolves to an empty map where
  the documents have content, with no row. One of `fifth` is an
  `operationRef` (seed 608, set 28717). None is held yet.
- **A second review found three holes in the check, and each is
  closed.** The allowance for a `type` row covered the object a
  reference inside the part resolves to, which reaches every place
  that shares it: it is keyed by holder and name now, and an object
  only where it is the part's own. A reader's own fields were excused:
  they are compared now. And a path was counted again from the root
  wherever the bundle's root was met: only where the documents' root
  is what it resolves to.
- **Why the earlier check failed three sets of the fifth generator
  wrongly** (seed 43, sets 28404 and 86458, and seed 44, set 32454): a
  copy of a listed part is the part's content at another place,
  reached at a reference with a `description` laid over it on the way.
  The check compared that copy as though it were the documents' own
  content there, and the field laid over it as a difference.
**On Decision 37**, which the maintainer took on 4 December 2026:

- **The course.** A place that the object models of the description's
  version and a document's read differently is treated as a `type`
  row treats a part that a reference typed. Content is kept where the
  bundle reads it as its documents read it, and is listed in `left`
  where it does not, so the check allows exactly that. Refusing such
  sets was the other course, and was not taken.
- **A generator came first.** `versionSets`, the fourth, in
  `ts/test/bundle-sets.ts` with the other three, writes a description
  and documents of other versions, every ordered pair of 2.0, 3.0,
  3.1 and 3.2, from the object models. A member that the two read
  differently is chosen six times as often as one they read alike, so
  the places come from the models and not from a list. On the build
  before the repair it failed 20,522 of 100,000 sets under seed 1 and
  the default slots, 20.5%, and 4,181 of 100,000 under seed 2 and
  `slots: 'all'`, 4.2%. `tools/corpus/bundle-sets.cjs` runs any of the
  four for a seed and a count.
- **What failed**, cut down into `test/bundle-held/` by cause: a
  `$ref` map that its own version reads as data and the bundle as a
  reference, and the reverse; a target that is itself such a map, put
  among components that may be references; a 2.0 description's
  parameter that is a reference in its 3.0 document; a mapping value
  or an `operationRef` that one version reads and the other does not;
  a `$schema` written beside a `$ref` alone, which 2020-12 reads with
  the reference; and two allowances of the check that were keyed by a
  path, where a reference reads the same map by another.
- **The repair.** A `Dest` carries the bundle's reading beside its
  document's (`b`), and every rule that asks what the bundle reads
  asks it. A part that the two readings resolve differently is a
  `type` row where a member that means more than its value is in it
  (`matters`, counted against `index.allowance`). A target is put
  only where the bundle reads it as its document did (`fits`,
  `fitsWithin`), else it is `outside`. In 2.0 a target that is itself
  a reference is named by where its chain ends (`passOn`). No new kind
  of row: `type` and `outside` say it. A schema that is a `$ref` alone
  is no longer given its dialect as `$schema`, which moved one case,
  `test/bundle/version-boolean.json`.
- **The check gained two allowances for a map the bundle writes in**:
  the `$defs` of a schema resource, and a mapping value where the
  bundle's `connections` and `provenance` say its map is read. As
  first built they were keyed by the map's object in the bundle's
  resolved tree, which an independent review found reaches every place
  that shares the object, as the `version` rows once did: a definition
  the bundle put in a `$defs` that a reference reads as `properties`
  passed. Section 11 records the repair.
- **Runs under seeds not run before** found three more, each repaired
  and held: a field beside a reference that `around` named later, read
  by the description's rule with nothing said; a reference in data
  with a member beside it, which a landing in the bundle may type as a
  Reference Object that reads the member; and, from a first build of
  the repair, a reference in data written alone where its chain ends
  on no map. On that build the fourth generator failed 1 of 100,000
  sets under seed 21 and 6 of 100,000 under seed 22 and
  `slots: 'all'`.
- **The documents run found one more**, of the repair itself: it
  asked content that nothing typed, under `slots: 'all'`, for a
  dialect and a mapping value in every version. Eleven of
  DigitalOcean's operations and responses, in a 3.0 description, were
  listed as `outside` where they had been written in place, ten for a
  mapping value and one for a `$schema` in an example, and the
  record moved. Before 3.1 neither member changes what such content
  resolves to: no dialect is read, and the members beside a reference
  are ignored in a schema as in data. So only an `operationRef` keeps
  it out there (`LOOSE_EARLY`), and the record is as it was.
  `test/bundle/loose-mapping-30.json` and `loose-mapping-31.json`
  hold the two sides.
- **Runs under more seeds found ten more**, each one set in 100,000
  or fewer, each repaired and held in `test/bundle-held/` by cause.
  Seven fail on the build before Decision 37 as well, and three were
  first builds of these repairs:
  - `dangling-in-plain-json-from-a-resource.json`, the third
    generator under seed 28 and `slots: 'all'`: from inside a schema
    resource, a reference that lands in plain JSON on a reference that
    names nothing copied the object above it into the resource's
    `$defs`, and the bundle was not its own bundle. Such a reference
    is left as that one is. A first build of that left a mapping value
    too, which has to land on a map
    (`mapping-to-plain-json-in-a-resource.json`, seed 30).
  - `landing-gives-a-type-beside-a-reference.json`, the fourth under
    seed 30 and `slots: 'all'`: content that nothing typed stayed
    where the bundle reads data, with a `summary` beside its `$ref`,
    and an Example reference gave it a type there that reads the
    `summary`. `fitsWithin` asks such content, from 3.1, for a
    reference with members beside it.
  - `holder-a-reference-lands-on.json`, the fourth under seed 31: a
    schema went among a resource's `$defs`, a map that a reference
    with a `summary` beside it lands on, which then resolved to a
    member more. `holderOf` takes no map that a reference lands on. A
    first build counted the references of documents the bundle never
    has, and its bundle was not its own bundle
    (`landing-from-a-document-not-brought.json`, seed 36). Nor does it
    have every reference of a document it does have: one in a part
    that nothing brings counted all the same
    (`holder-a-reference-not-brought-lands-on.json`, seed 38 and
    `slots: 'all'`). A writing that refused a map only for references
    it did not bring is written again with that map spared, and kept
    where what it then brings lands on none of the maps spared.
  - `plain-json-read-as-a-reference.json`, the fourth under seed 31:
    a reference to plain JSON is named in the object above it, and
    3.1 gives no state to a 2.0 response's `examples`, so the landing
    gave the value one. That branch asks `fitsWithin` too.
  - `data-put-among-definitions.json`, the fourth under seed 33: from
    inside a resource, data that the reference expected a type of,
    which its own version has no state for, went among the resource's
    `$defs` and was read as a schema.
  - `reference-read-by-the-newer-version.json`, the fourth under seed
    35: a part the documents typed as a 3.1 Media Type, where a `$ref`
    is data, was named where the bundle types it as a 3.2 one, where a
    `$ref` is a reference.
  - `resource-seated-where-the-description-reads-data.json`, the
    fourth under seed 37: a schema resource under a 3.2 Media Type's
    `itemSchema` was taken to be seated in a Header Object brought
    among a 3.1 description's headers, where 3.1 reads that member as
    data, and a reference written by its identifier named nothing. A
    resource is seated only where both versions read a schema.
- **The final runs**, on the build with every repair, from a frozen
  copy of it, two at a time. Each generator wrote 100,000 sets under
  the default slots and 100,000 under `slots: 'all'`, under seeds not
  run before: 39 and 40 for the second, third and fourth, and
  1,600,001 and 1,700,001 for the first, `slots: 'all'` on the second
  of each pair. None failed. The second refused 190 sets of seed 39
  for a bound and the third 150, which the runner counts apart, and
  none under seed 40. The fourth listed a `type` row in 31,004 sets of
  seed 39 and 23,881 of seed 40. It then wrote 300,000 sets under each
  of seeds 37 and 38, the last two to fail, `slots: 'all'` on 38, and
  none failed: 1,400,000 sets in all.
- **The other gates.** `npm test` passes, 1,769 tests and the 11 of
  the prose test. `node tools/corpus/documents.cjs` gives the figures
  `test/corpus/documents.json` records: all 925 descriptions agree
  with their documents, and DigitalOcean's 2,551 targets in the place
  of a reference are as they were. The Vale counts were measured again
  with Vale 3.22.0 and written. The corpus sweep, the apidef gate and
  the preset comparison were not run: they read `parse` and `resolve`,
  and neither `ts/src/resolve.ts` nor `ts/src/site-index.ts` changed.

**On the second review of Decision 37**, by a reviewer who had not
written the repair:

- **The check's allowances are held to the way a map is come to.**
  The review found a bundle with a property more that passed: a
  reference read a schema resource's `$defs` as `properties`, and the
  allowance for a definition the bundle adds was keyed by the map's
  object. That allowance is gone. A definition is allowed only where
  the map is come to as `$defs` or `definitions`, under a name its
  `embedded` rows give, and a pair of objects is done only for the
  way it was come to. A mapping value written again is the new text
  wherever its map is read, as a URL and an identifier are.
- **`isLandedOn` is linear.** It walked every site for every map it
  was asked about. It finds the maps once, in counted steps. Over the
  five generators' sets, 20,000 to 30,000 each under seeds not run
  before, the copying and the walks of `bundle` take at most 0.7% of
  `index.allowance`; over the corpus's 925 descriptions in several
  documents, at most 5.4%.
- **A target that is a bare reference in data** reads the same
  wherever it is written, and is no longer left `outside` for it.
- **A set of one version is bundled as before Decision 37.** The
  review found sets of `wider` that the repair wrote differently with
  nothing to repair. Every question Decision 37 added is asked only
  where the target's document is of another version than the
  description, and a discriminator's `mapping` keeps the old writing
  of its values in a set of one version. On 10,000 sets each of the
  first, second and third generators, each way, no set of one version
  is written differently from the earlier build.
- **A left reference names what it named.** Measured on 6,000 sets,
  every `left` row's text reads, against the base of the place it is
  written in, as the reference read where it was written. The check
  does not hold this: doing so needs every left text read against its
  base and its resource in both trees, and was left for a ruling.
- **A fifth generator**, the review's own, is in the suite
  (`fifthSets`). It writes what the fourth writes, and beside it a
  sibling of another dialect beside a schema's reference, `$schema`,
  `$dynamicAnchor` and `$dynamicRef`, plain JSON in an `example` beside
  a reference in a `not`, an extension holding a schema, a document
  with no version, and pointers read on through references. What it
  failed is held in `test/bundle-held/` in twelve files by cause, and
  the commit that adds them says which fail on `main`. Two sets the
  review named as a fault of the check
  (`older-check-typed-by-unreached-doc-261` and `-2085`) are the
  bundle's: a document the description never leads to types a region,
  the documents read the region by that type, and the bundle cannot,
  so the part is listed as `type`
  (`typed-by-a-document-not-reached.json`).
- **What the fifth generator still finds**, 30 sets in 400,000 of
  the final runs, fails on the build before Decision 37 as well. Among
  them: a pointer read on through a reference that a 2.0 bundle writes as an
  `allOf`, a `defaultMapping` that lands through a reference in data
  on a member beside it that the bundle leaves out, and a pointer read
  on through a reference to a string. They stand, and are not held,
  since a held set is one the bundle passes.
- **A first pass of the final runs found three more, each of this branch and each
  passing on `main`**, under seeds 43 and 44 of the fourth and fifth
  generators: a mapping in a region that a reference typed, inside a
  schema of another version, whose values were kept as written where
  the bundle reads them as a mapping (whether the bundle reads one is
  asked of the bundle's reading, `bHere`, and no longer of the
  document's); an `operationRef` read on through a reference that the
  bundle leaves `outside`, which is now left `outside` too; and a
  reference that lands on a part listed as `type`, whose own result
  the check did not count as said with the part (`readers` in the
  check). `test/bundle-held/` holds each:
  `mapping-in-a-region-a-reference-typed.json`,
  `operation-ref-through-a-reference-left.json` and
  `reference-to-a-part-read-as-another-type.json`.
- **The final runs**, on the build with those repairs, from a frozen
  copy of it, four at a time. Each of the five generators wrote
  100,000 sets under seeds 43 and 44, and the first from 2,000,001 and
  2,100,001, `slots: 'all'` on the second of each pair; the first pass
  of these seeds, on the build before the three repairs above, found
  them. Then 100,000 more under seeds 45 and 46, not run before, for
  the second to fifth. Of the 1,800,000 sets, the second to fourth and
  the first failed none but one, and the fifth failed 30. Each of the
  31 fails on the build before Decision 37 as well, by the check of
  this branch, and none is held: they are the shapes the bullet above
  names, and one set of the fourth (seed 46, set 20809) whose bundle
  is not its own bundle, a reference from inside a schema resource to
  the description by a URI relative to the resource. The second
  refused 185 and 192 sets for a bound under seeds 43 and 45, the third
  152 and 140, and the fourth and fifth one each. A `type` row is in
  about a quarter to a third of the fourth's and the fifth's sets:
  31,887, 24,488, 31,582 and 24,364 of the fourth's, and 29,182,
  25,620, 29,216 and 25,833 of the fifth's.

**Since acceptance**, as T6 was begun:

- **T5 is on `main`, and T6 was begun on the maintainer's word.** T5
  merged on 26 November 2026, as tabnas/openapi#13, and the maintainer
  said to start T6 that day. Items 1, 2, 3 and 6 are built here. Items
  4 and 5 are the release and apidef's merge after it, which wait on
  admin and the maintainer.
- **A mapping value types what it names** (item 6). The index reads
  each value of a discriminator's `mapping`, and its `defaultMapping`
  in 3.2, where the object model reads one. `locateMapping` is the one
  reading of such a value: the name of a schema component of the
  description where it is one, else a URI reference. What it lands on
  is typed as a schema where nothing typed it, in the rounds that
  references type in: by round, then by document order, a mapping
  value after a reference at its own location. So a schema that only a
  mapping value names is read, and the references in it are sites.
  `connections` and `bundle` ask the same function, where each had a
  reading of its own.
- **What only mapping values name in another document is read after
  the description.** The first build read such a place from its
  discriminator, as a reference is read. Under `cycles: 'cut'` that
  closed a cycle the resolved tree does not have: a child that builds
  on its parent with `allOf`, as most that a mapping value names do,
  was reached while the parent was being read. It was reported as a
  cut, and the child's reference was left as written wherever a
  reference came to the child afterwards. A mapping value is no
  reference: what it names is not inside the schema that names it. So
  where one lands in another document, the fold starts from a document
  of one map, reads the description as a reference would, and then
  each such landing. The bounds fall where they fell. The sites of what
  only mapping values name therefore come last in the reports, under
  either way with cycles.
- **`bundle` is one writing on one index.** It had rounds of its own
  for a schema that only a mapping value names, and they are gone.
  Three sets of the generators then failed, in a little over 100,000:
  where the bundle counts what lands on a part, a mapping value has to
  be counted as giving a schema. The third generator also found a set
  under `slots: 'all'` that `main` fails too, one in 30,000: an
  operation of another document written in the place of the reference
  of a Path Item. Both are repaired, and each set is in
  `test/bundle-held/`.
- **What moved in what `resolve` reports.** Both sweeps of the corpus
  are as they were recorded, under each reading, and so is the run
  over the descriptions in several documents: no description of the
  corpus has a schema that only a mapping value names. On generated
  sets of documents the reports move where one has: sites are found in
  such a schema, a reference there that was read as data is a
  schema's, and what follows from either, an identifier that is now
  read or a place that a mapping value types before a reference does.
  Under `strict` a reference in such a schema that names nothing is a
  refusal, where it was data and was passed over. Under
  `refs: 'pointer'`, where a mapping value types nothing, no set
  moves.
- **The generators, under seeds they had not had.** After the repairs
  the three are clean at 100,000 sets each way under seeds 7 and 8,
  and again under seeds 13 and 14 once the rule for a document of
  another version was built, with the first generator's seeds 1 to
  100,000: a million sets, none failing. After the reviews below, the
  build that T6 ends on was run under seeds 17 and 18, with the first
  generator's seeds 150,001 to 200,000: 500,000 more, none failing.
- **The pages** (item 1). The tutorial has three more steps: a
  description in two files, the two written as one, and what applies
  to an operation. The reference has what a mapping value types, the
  function that says which addresses are public, and the reasons of a
  bundle's `left` rows. It said the size limit was 16 MiB by default,
  which Decision 34 made the limit for a parser the caller gives: it
  is 128 MiB. The prose gate is green at 664 alerts, none an error.
- **The conformance statement** (item 2) is
  [`docs/conformance.md`](../conformance.md). Its prose says what each
  measurement is, and its figures are written by
  `tools/corpus/statement.cjs` from the records the corpus tools keep,
  so that no figure on the page is typed by hand. A test fails when
  the page and the records part.
- **The hand-off** (item 3). Three audits read every test of the
  package and classed what each asserts: pinned by a fixture already,
  expressible in a format that exists, expressible in one that does
  not, or something only code can say. Then:
  - 132 rows were added to `test/resolve/`, 63 to `test/pending/` and
    4 to `test/model/`; 28 cases to `test/docs/` and 21 to
    `test/bundle/`.
  - Four formats are new, each with a runner: `test/load/`, a
    description whose documents are found by loading, with what the
    loader was asked for (23 cases, and a table of 54 addresses);
    `test/long/`, texts built from a recipe, for the shapes that are
    too long for a row (35 cases); `test/bytes/`, a text given as
    bytes (21 rows); and a column of `test/pending/` for the `lossy`
    report.
  - The runner of `test/resolve/` reads four more columns, and the
    place an error names. A case of `test/docs/` may give options to
    `resolve` alone.
  - The check of a bundle runs as a command on bundles that another
    implementation wrote.
  - [`porting-brief.md`](porting-brief.md) lists what a port is held
    to, every option with its default now and when porting starts,
    the figures a port shares, and what no fixture carries, each with
    the test that pins it here. One default changes, `reading`, and
    the brief names the eight shared rows and the thirteen rows of
    `test/pending/` that change with it.
- **What writing the fixtures found.**
  - **A bundle of documents of more than one version did not keep its
    meaning.** The members beside a reference follow the version of
    the document the reference is in, and a bundle is read by one. The
    case of `test/docs/` for that rule failed the check of its own
    bundle. `bundle` now writes such a reference to mean what it
    meant: a member that only the description's version would read is
    left out, what is beside a schema's `$ref` is written as the
    `allOf` its own version read it as, and a field that only its own
    version reads stands, each said in `left` but the second, which
    keeps its meaning. `main` fails the same sets.
  - **The wider gap is open**, and is Decision 37: the two versions'
    object models read some places differently, a schema's
    `prefixItems` or `$defs` among them. Nothing in the bundle says
    so, the check fails such a set, and no generator writes one. The
    reference says what is not kept.
    It was taken up as Decision 37 on 4 December 2026, and the two
    blocks on Decision 37 at the head of this section say what was done.
  - **The default base shows.** A description that is given no
    retrieval URI has a fixed `urn:uuid:` for one, and a relative
    reference resolved against it is in the `uri` of a row. A port
    shares the constant, and a row of `uris.tsv` holds it.
  - **The object model reads a place by its member alone.** A list
    where the model has a map of schemas has its items read as that
    map's members would be. The dialect rows of `dialects.tsv` hold
    only the shapes the model's own test speaks of, and leave that
    one unpinned.
- **An independent review, once the pull request was open.** Two
  reviewers read the change against `main`, one the index and
  `resolve`, the other `bundle`, its check and the new runners. Neither
  found a defect in what `resolve` gives. What they found, each
  repaired here:
  - **The check of a bundle allowed too much for a `version` row.** It
    allowed the unread field where the bundle's resolved tree has the
    reference. That tree has the target's own object there, so the
    field was allowed at the target too: a bundle with the target's
    own field wrong passed. The check now takes the field out of its
    document, where it was written, and resolves the documents again,
    so nothing is allowed for it anywhere.
  - **An `allOf` that is no list was dropped with nothing said**,
    where a schema's `$ref` of a later version is written as the first
    of an `allOf`. It is a `sibling` row now.
    `test/bundle/version-allof.json` holds it.
  - **Where the fold starts from the document that reads the
    description**, as it does for a mapping value that lands in
    another document, a refusal for depth said a bound one more than
    the caller's, and the count of steps was two more than the
    description's own. Both are the caller's now.
    `ts/test/documents.test.ts` holds each.
  - **Three runners held less than their formats say.** A `sites` line
    named no document, so it could not tell a site in one document
    from a site at the same pointer in another: it names each now, and
    a row of `documents.tsv` has sites in two. A `reads` of
    `test/long/` held a count alone, so a description whose references
    were all left as written passed: it may give the `last` of what it
    counts, and fourteen cases do. And the loader of `test/load/`
    answered at once, so it could not see two documents asked for
    together, which the format says does not happen: it answers on a
    later turn, and fails a case that asks again before it has.
  - **Two more shapes of Decision 37's gap**, which stand. A
    component that is itself a reference is brought to the definitions
    of a 2.0 description, where a `$ref` in that place is none, and
    the check fails the set. And a schema of a 3.1 document is given
    its `$schema` in a bundle of 3.0 or 2.0, which those versions do
    not have: the bundle says so in `dialects`, and the check allows
    it.
  - **W14**, of section 2.3, is the base reading's and is not
    repaired.
- **The automated review of the pull request** found the hole in the
  check too, and one thing more. What is beside a reference of another
  version was written again whatever the reference comes to. Where
  that is no map, a schema that is `false`, resolving reads nothing
  beside the reference: it gives the `false`. The bundle wrote an
  `allOf` of the reference with the members beside it, which resolves
  to a schema and not to `false`. The same held for a reference whose
  chain names nothing, or comes round to itself, which every version
  leaves as written. The rule now holds only where the reference
  comes to a map in the end. `version-boolean.json` and
  `version-unresolved.json` of `test/bundle/` hold it.
- **The corpus has no set of mixed versions.** Measured once for
  Decision 37, with a script that is not kept: of the 925 descriptions
  that the documents run resolves from their own files, 589 are in
  several documents, 5,078 documents in all, and none of those
  declares another version than its description's. 1,409 declare 2.0
  under a description of 2.0, and the other 3,669 declare none.
- **Every hand-run gate passed on the build that T6 ends on**, on
  26 November 2026, after the last repair and each by itself:
  - Both sweeps of the corpus: the ledgers, of 235 rows and of 3, and
    the baselines are as committed, and no document failed to finish.
    Under `reading: 'spec'` all 5,182 descriptions parse and resolve,
    none throws, and no reference is reported resolved while it holds
    its map as written.
  - The run over the descriptions in several documents: its figures
    are the recorded ones, and all 925 bundles agree with their
    documents.
  - The apidef gate, apidef 3186c51 against 46c33ab: 2,734 of 2,735
    tests pass, none fails, one is skipped as on apidef's `main`, and
    120 of 120 definitions are byte-identical.
  - The preset comparison: no difference in 15,184 documents compared,
    with the 13 that `parse` refuses unread, and none in the nine over
    10 MB.
  - The suite, 1,736 tests and the 11 of the prose gate, and the
    generators as said above.
- **apidef's `main` moved once more that evening**, to 259e4c3, which
  is apidef 8.34.1: its guide skips a version segment inside a path.
  The branch merges it as 9549a6c, with no conflict, and the gate
  passes there against 259e4c3 with the same figures: 2,734 of 2,735
  tests, one skipped as on apidef's `main`, and 120 of 120 definitions
  byte-identical. apidef's parse stage did not change.
- **The package was tried as it would be installed**, on 27 November
  2026, when the maintainer asked whether it was time to publish.
  `npm pack` on `main` gives 77 files, 297 kB: `dist`, `src`, the
  licence, the README and the manifest. Installed from that file into
  an empty project, npm took the five peers from the registry, a check
  of every entry point passed, and the declarations compiled for a
  strict TypeScript consumer. Installed into apidef's branch in place
  of the link, after `npm ci`, npm put `@tabnas/expr` 0.6.4 at the top
  and left aontu's pinned copies under `aontu`, with no conflict, and
  apidef's own `npm test` passed. So item 5 does not wait on aontu's
  pins, as section 4 feared.
- **apidef's branch names its reading**, from that day: the parse stage
  passes `reading: 'base'`, so that the change of default that porting
  brings (Decision 21) cannot move what apidef reads. With
  `reading: 'spec'` in its place every test of apidef's suite passed,
  2,854 of them: nothing there told the readings apart. A test now
  does, on `yes` and `1_000`, which apidef's other implementation reads
  the same way. apidef's `main` moved four more times that day, to
  c9ff187, past 8.36.0. Each move was merged, and the gate passes at
  apidef 61f7cda against c9ff187: 2,854 of 2,855 tests, one skipped as
  on apidef's `main`, and 122 of 122 definitions byte-identical.
- **Item 4's restamp is prepared**, on 27 November 2026, as a pull
  request here and one in admin, and both merged on 2 December. The
  five stamped workflows name the
  template this repository was made from. Their texts for this
  repository are admin's templates now, and here they were staged in
  `ci/workflows/`, with the two workflows of the C library, for a
  maintainer to promote: the session's token could not write
  `.github/workflows/`. The C library is stamped again, from a row
  of admin's table whose construct calls this package's `Parse`: its
  contract tests pass, admin's probe of the C ABI passes, and it adds
  no dependency. The descriptor is generated, where it was the
  template's. Admin's generator reads a package's error codes from the
  `error` option, so the four shared codes are written out there, in
  TypeScript and in Go, and the four that are TypeScript's alone are
  declared apart: an instance holds the same eight messages and hints
  as before, byte for byte. What was left of item 4 then was the
  maintainer's: promoting the staged workflows, the first publish by
  hand, the trusted publisher, and the choice of what a dispatch
  releases, which its `go` input makes.
- **The staged workflows are promoted**, on 4 December 2026, as
  tabnas/openapi#17. The session that opened it could push a change
  to `.github/workflows/`, which the two before it could not, so the
  promotion is a commit of that pull request and not a maintainer's
  command. Each of the seven is admin's text for this repository, byte
  for byte. The live `release.yml` asks npm about `@tabnas/openapi`,
  and the dry run of admin's stamp of the C library finds this
  repository current. Nothing in `ts/src/` changes. What is left of
  item 4 is the maintainer's: the first publish by hand, the trusted
  publisher, and the choice of what a dispatch releases.
- **apidef's branch is level with apidef 8.38.0**, since the same day.
  apidef's `main` had moved 22 commits in the week, which are four
  pull requests, to 3edaf0d. None of them touches the parse stage. One
  definition came with them, `hmac-guide-def.json`, which has no
  header that apidef ignores and no repeated parameter. The merge is
  the branch's thirteenth, and it conflicted in the one source map
  that the build writes. The gate passes at apidef c4a50f4 against
  3edaf0d: 3,076 of 3,077 tests, one skipped as on apidef's `main`,
  and 123 of 123 definitions byte-identical.
- **Four rulings of the maintainer, on 4 December 2026**, each an
  answer to a question the session put:
  - **Decision 37 is taken.** The gap is repaired now, by the first of
    the other courses its row names, in a pull request of its own.
  - **W14 is repaired where it is**, in tabnas/yaml, in every
    implementation there and with shared fixtures. A release of that
    package waits on the maintainer's word, and this repository's
    cases and notes follow it. The repair is tabnas/yaml#157, opened
    the same day. Section 2.3 has what it measured, and W15, which its
    review found. One test here held a size that followed the
    misreading: `ts/test/hostile.test.ts` named 501 as the size at
    which a hidden chain of aliases passes a budget of 500, and with
    the repair one of its two texts gives 505. It holds what the count
    guarantees under either reading, past the budget by ten at most,
    so that this repository's suite passes before the repair merges
    and after.
  - **Two changes in admin.** `check_ci_promotion` in its
    `scripts/verify.sh` read `ci/*.yml` only, so the seven files
    staged here in `ci/workflows/` went unreported by it, and it is to
    read both. And the build script of the C library prints nothing
    while a target compiles, which an automated review of
    tabnas/openapi#15 found: it is to print a heartbeat, from a new
    version of admin's template, with a restamp here.
  - **The session may push to apidef's branch**, which its own
    instructions did not name, and is to merge apidef's `main` into
    it whenever voxgig/apidef#230 is in conflict.
- **The three pull requests of that day merged in order**, on the
  maintainer's word of 4 December 2026. tabnas/openapi#17 came first,
  as be39f0f: the promotion, and the test that holds under both
  readings of the yaml grammar. Then tabnas/yaml#157, the repair of
  W14, as 6db88af of the yaml repository. Then tabnas/admin#173, the
  two changes in admin, as e75adb0 of admin, where the template of the
  C library is at v7. The order was for this repository's CI, which
  builds against the yaml repository's `main`. No release of
  `@tabnas/yaml` has the repair: one waits on the maintainer's word.
- **The C library is restamped at template v7**, the same day, in a
  pull request of its own. It is the stamp of admin's
  `tasks/adopt-clib.sh` at admin's `main`, with nothing edited here.
  `go/clib/build.sh` says on stderr what it is building when it
  starts, and how long it has been at it at least every 20 seconds
  while a target compiles. Its stdout is the `built` lines alone, as
  before, and a paragraph of `go/clib/README.md` says both. The other
  nine stamped files, the two workflows of the C library among them,
  change in the template's version alone, which `tabnas_version()`
  reports as `v7`. No manifest changes. The module's tests pass, and
  the C library's under the race detector too. The library builds from
  an empty cache in about ten seconds, and with the interval set to
  three seconds it printed a status line at each one. Admin's probe of
  the C ABI passes, and the dry run of the stamp finds this repository
  current. It is what the review of tabnas/openapi#15 asked for. The
  other thirty components are the maintainer's rollout.
- **apidef's branch is level with apidef 8.38.1**, since that evening.
  apidef's `main` moved three commits, which are one pull request and
  its release, to b5b2b08: it asks for only the scopes that the
  client-credentials flow declares, in the `top` transform. Nothing of
  the parse stage changes, no definition came with it, and nothing
  conflicted. The merge is the branch's fourteenth. The gate passes at
  apidef 50a76ca against b5b2b08, on this repository's `main` at
  be39f0f: 3,085 of 3,086 tests, one skipped as on apidef's `main`,
  and 123 of 123 definitions byte-identical.
- **apidef's branch is level with apidef 8.40.0**, since 9 December
  2026. apidef's `main` moved 23 commits, to 519dead: three pull
  requests, two releases, and its macOS build jobs moved to a nightly
  schedule. They record whether each operation requires a credential,
  change how the guide names and separates entities, and add two
  refusals after the parse stage, of a definition that looks cut off
  and of one with no `paths` map. None of them touches
  `ts/src/parse.ts`. Seventeen definitions came with them and one
  changed, and none of the eighteen has a header that apidef ignores
  or a repeated parameter. The one conflict was the source map, and
  the merge is the branch's fifteenth. The gate passes at apidef
  f8a5443 against 519dead, on this repository's `main` at 0b80b81:
  3,397 of 3,398 tests, one skipped as on apidef's `main`, and 140 of
  140 definitions byte-identical. One of them, the OpenAPI
  Initiative's webhook example, has no `paths`, and apidef now refuses
  it on both sides alike.

**Since acceptance**, as T5 was begun:

- **Decisions 35 and 36 are taken, and T4 is on `main`.** On
  24 November 2026 the maintainer took both as the plan had them. The
  bound on work stays at a step for each ten bytes of `maxBytes`, and
  the bounds over a set of documents stand as built. T4 merged the same
  day, as tabnas/openapi#12, and T5 was begun on the maintainer's word,
  to the scope Decision 32 gives it.
- **The operation view is read on the document as written, and its
  values off the tree** (item 1). The first design walked the resolved
  tree, where a reference is already what it names. It was put aside
  for one reason: a row of `connections` would then depend on the
  shape asked for, since under `sharing: 'inline-once'` the tree has
  most references as written. So `operationsOf` walks the routes as
  `reuseOf` does, on the site index, a reference standing for its
  landing, and reads the facts there: which parameters apply, and which
  object gave the servers and the security. Each value is then read
  off the finished tree at the row's route, so it is the tree's own
  object, and is undefined where the tree keeps a reference on the way
  as written.
- **What the view takes as the specification's reading**, where the
  text leaves room:
  - A header parameter's name is compared without regard to case, when
    an operation's parameter stands in the place of its Path Item's.
    The specification says a parameter is one by its name and
    location, and notes that header names are case-insensitive.
  - A `servers` list with nothing in it is no list, at any of the
    three levels, as the text has it for the root's. An operation's
    empty `security` is its own, as the text says, and so are the
    three lists of 2.0, an empty one of which clears the root's.
  - The operations of a webhook and of a callback inherit servers and
    security as any other. The text does not say whether the root's
    apply to a request that the API sends, so the view says where each
    came from.
  - The Path Item's parameters that are left come first, then the
    operation's own. The text gives no order.
- **The `ignored` report is always given**, since a walk of the routes
  is made for `connections` either way. Beside the header parameters
  the plan names, it lists a header named `Content-Type` among the
  headers of a response and of an Encoding Object, which the
  specification says to ignore in the same words. The rule is in 3.0
  and later, and the report is empty for 2.0.
- **The readers are lexical** (item 2), as the earlier plan's Phase 4
  has them. One thing is read more widely than that plan said: the
  words of the grammar match without regard to case, as the literals
  of an ABNF grammar do, so `$URL` is `$url`. `evaluateExpression`
  also takes a template of runtime expressions, which is what a
  callback's key is, and gives the URL.
- **Six kinds of row in `connections`.** Read where a template is
  written: `serverVariable`, `template` for one that is not well made,
  and `pathClash` for paths that are one template under other names,
  which is the last sentence of item 1. Read for each operation, on
  its route: `pathParameter`, `expression` and `linkParameter`. A
  constant in a Link is no expression, and has no row. A header that a
  parameter may not describe has no declaration, so an expression that
  names one is held to none.
- **A reference that could not be followed is said.** Read file by
  file, the corpus's Azure descriptions have their common parameters
  in other documents. The first build said of 12,287 path expressions,
  in 374 descriptions, that the operation has no such parameter, which
  was untrue of nearly all of them. Where an operation has a parameter
  by a reference that is left as written, its view now has `partial`,
  and a name not found among its parameters has `why` set to
  `unresolved`. A `$ref` where the object model puts an operation is a
  data slot, and no operation is read there.
- **On the corpus**, 5,238 descriptions read with `duplicates: 'merge'`
  and no limit on size, the nine over 10 MB left out:
  - 138,219 operations: 138,000 under `paths`, 112 webhooks and 107
    callbacks. They have 709,217 parameters, 273,914 of them from the
    Path Item.
  - Servers come from the root for 83,167 operations, from the Path
    Item for 1,482 and from the operation for 289, and 1,209 have the
    default. Security comes from the root for 70,092 and from the
    operation for 28,800, and 39,327 have none.
  - These figures were first written 915 operations higher, from a run
    made before the last change of the item: the 915 are DigitalOcean's
    source, read as one file, where each operation is a `$ref` in data
    that is not read. The run was made again after the review below.
  - 2,388 header parameters are ignored, in 95 descriptions, and 44
    response headers in 32. No encoding has one.
  - **The preset's `ignored` report is what apidef's own
    `dropIgnoredHeaders` drops**, on every one of the 5,238: the same
    list, and the same tree once each is applied.
  - The view's routes are those of `operationIdReuse`, on every one.
  - No description has a path parameter that its path does not name.
  - The longest walk takes 2.8% of its allowance
    (`digitalocean.com/2.0`), and resolving the whole corpus takes 51
    seconds in all, with the view asked for.
- **Five things a review of the view found**, on tabnas/openapi#13,
  each shown by a probe and repaired with a test:
  - A reference followed was not a visit. Many parameters that each
    lead into one long chain of references cost the list's length
    times the chain's, and the walk's bound counted the list alone. A
    chain of 900 that 6,000 entries lead into was 5.4 million steps
    for 67,000 counted. Each reference followed is now a visit, and
    that document is refused.
  - A parameter reference that could not be followed, with `name` and
    `in` written beside it, was taken for the parameter those name. A
    Reference Object's other members are not what it names, so it is
    now the unknown parameter that any other such reference is.
  - An operation that no route reaches, which a Link names, was read
    without its Path Item's own reference, so a parameter of the Path
    Item that one names was not found.
  - The rules that depend on the version were those of the
    description for every document. A 2.0 operation named from a 3.1
    description had its `Authorization` header left out and was given
    servers, and a 3.1 operation named from a 2.0 description had no
    callbacks read. Each operation is now read by the version of the
    document it is in. The lists that the root gives are still the
    description's own.
  - Encodings nested deeper than 64 were left out of the `ignored`
    report with nothing said. They are read as deep as they nest, and
    one that a reference in data leads back to itself is refused at
    `maxDepth`.
- **A bundle is written on the site index, and nothing in it is
  resolved** (item 3). `bundle` copies the description, and at each
  reference asks the index where it lands. A target in another
  document is given a place, and the reference is written to name it
  there. So an identifier, an anchor and a pointer that is read on
  through another reference are all followed as `resolve` follows
  them, and all come out as pointers. `bundleAll` finds the documents
  first, in the rounds of `resolveAll`.
- **Where a target goes**, as item 3 has it, and where the item left
  room:
  - Among the components of its type, under the last step of its
    pointer or the name of its file, with a number after a name that
    is taken. Its type is its own where the index gives it one, and
    else the type the reference expects.
  - A schema with an `$id` of its own is a resource: it moves whole
    and keeps the `$id`, and what a reference inside it names outside
    is copied into its own `$defs`, since a fragment there is read in
    the resource. A JSON Schema document whose `$id` is its own URI
    is one, which the index does not count as a new resource.
  - Where the version has no component for the type, in the place of
    the first reference, which every later reference then names: a
    Path Item of 3.0 and 2.0, and what a reference in data names under
    `slots: 'all'`. That is how a description that keeps each
    operation in a file of its own is bundled.
  - A target inside another target would be in the bundle twice, and
    which of the two a reference named would follow the order the
    references are met in. Where that is so the bundle is written a
    second time, bringing the outer ones only.
- **What moves is read again**, and three things decide what content
  means in a place. Each is kept:
  - The base URI. A relative URL, a reference that names nothing and
    a relative `$id` are written to name what they named.
  - The schema dialect. A schema that was read under another dialect
    than its new place is given its own as `$schema`. OpenAPI reads
    `$schema` at a Schema Object that is not inside another, and JSON
    Schema only at the root of a resource, so the result lists each
    one.
  - The object model. An operation in a file of its own is plain data
    to the index, and where it is written the model reads it as an
    operation. What it names is then placed by what the model reads
    there, so a response it names is a response. The other way round,
    a part that a reference typed, inside content that goes where the
    model reads data, goes among the components under `slots: 'all'`,
    with a reference in its place.
- **A mapping value is no reference to the index**, which types a
  place by the references that land on it. A schema that only a
  mapping value names was first brought in as a schema, with the
  references in it unread, and one of them was left naming another
  document. `bundle` now builds the index again with a reference to
  each such schema, eight times at most, and writes the bundle on
  that. Typing by a mapping value belongs in the index, where
  `resolve` would have it too: it is the sixth item of T6.
- **The check is one sentence: the bundle resolves to what the
  documents resolve to.** `tools/corpus/bundle-agree.cjs` makes it. It
  resolves the documents, bundles them, resolves the bundle, and
  compares the two trees from the root, allowing only what the
  bundle's own reports account for. It was built before most of
  `bundle`, and on sets of documents that a generator writes it found
  seven defects that no case written by hand had. Among them: a place
  taken for a target's own when the reference had fields laid over
  it; a reference to a reference that names nothing, written over
  where `resolve` leaves it; and a loop of references taken for one
  that names nothing.
- **Bundling on the corpus**, with `tools/corpus/documents.cjs`:
  - Each of the 5,167 descriptions in one document, the nine over
    10 MB left out, is its own bundle, text for text.
  - Each of the 925 descriptions of the four sources in several
    documents agrees with its documents. 8,491 targets go among the
    components, 6,224 of them Azure's.
  - DigitalOcean's description, 3,622 files under `slots: 'all'`, is
    one document of 3.5 MB: 2,218 targets among its components, 1,382
    of them schemas, and 2,551 written in the place of a reference,
    which are its operations and its code samples. It takes 3.4
    seconds.
  - Of 20,000 generated sets of documents, every bundle agrees, and
    every bundle bundled again is itself. Two more generators came
    after, and what they found is below.
- **What a bundle does not keep**, each said in the reference: it is
  read by the description's version; a schema that is brought in gains
  a component's name, which a discriminator may then list; an
  `operationId` is looked for in the bundle alone; a server's `url`
  with variables stands as written; and a `$dynamicRef` in content
  that moved is checked, not followed.
- **An independent review of `bundle`**, asked for before the work was
  put up, wrote a generator of its own and probes by hand. Its sets
  are worse than a description is: a schema named where a Path Item
  is, two schemas with one identifier, references to references that
  name nothing, pointers read on through references. Under a verdict
  that counts every disagreement and every bundle that is not its own
  bundle, about 7 sets in 1,000 failed, and about 40 in 1,000 under
  `slots: 'all'`. What it found, each now a case of `test/bundle/`:
  - A target was given the name that a reference to nothing hoped
    for, and was then what that reference named. Nothing is written
    where a reference, a mapping value or a security requirement
    names a place and finds none, and a name that was given before
    the hope was met makes the bundle be written again.
  - A value that is no map, where the components of a type go, was
    written over. Nothing is put there, nor where that place is a
    reference.
  - A target was written in the place of a reference whose own
    members are read, and in a place that reads another type.
  - A schema resource in plain content was copied to two places, so
    that the bundle declared its identifier twice. Of two schemas of
    the documents that declare one identifier, each was taken for the
    resource.
  - A part that a reference had typed was read in the bundle as data,
    or as another type, with nothing said. That is the `type` row of
    `left`.
  - The steps of each round of typing by a mapping value were counted
    from nothing, so `maxSteps` was no bound on them.
  - In the index, a chain of 20,000 references that each type the next
    took 5.2 seconds, since each round looked for the pointers that
    name nothing among all the sites. Those are kept apart, and it
    takes 0.3.
  - The check passed what it should not have: a string that differed
    at a member a bundle never writes, and a locator that was found in
    the documents and named something else in the bundle. It compares
    a string only where a bundle writes one again, and a row of
    `connections` now says where a locator lands when its pointer is
    read on through a reference (`landing`).
- **A third generator** then wrote what the second never did: a
  reference that lands on a value the model reads as plain JSON, a
  schema's `default` or `example`; a description of another version
  among the documents; and a reference where the model puts an
  operation. 2 sets in 1,000 failed, and 10 in 1,000 under
  `slots: 'all'`. What it found, each in `test/bundle/` or
  `test/bundle-held/`:
  - A description of 3.0 was given schema resources, which nothing in
    it reads, so the fragments in them named nothing. A description
    before 3.1 has none.
  - A reference that landed on plain JSON had its target written
    among the schemas, where a `$ref` in an example is a reference.
    The schema that the value is in is brought, and the value named
    there.
  - A part that a reference typed, where the schema above it reads
    plain JSON, was named in that schema, where no reference types
    it. It is brought again by itself.
  - Under `slots: 'all'`, content with no type was written among a
    resource's definitions, or named from a place that has a type,
    and so gained one that the documents did not give it.
  - A reference of the description's own, read on through a reference
    that the bundle could not keep, named nothing in the bundle. It is
    written by where it lands.
  - A member named `$id` in a part that is no schema was read as an
    identifier once a schema's reference landed on the part first.
  - A reference that was left as written found something in the
    bundle that the bundle of the bundle then acted on.
  - Two were the check's: it did not know the base of a resource
    that was brought only in part, and it did not go into a part
    listed under `type` that it had come to first by a reference.
- **Where that stands**, on the build that is put up. The second and
  the third generator are each clean at 100,000 sets under the default
  slots and 100,000 under `slots: 'all'`, and the first at 26,000:
  every bundle agrees with its documents, and is its own bundle unless
  it lists a part under `type`. About 2 sets in 1,000 are refused for
  a bound. The 925 descriptions of the corpus agree as before, with
  the figures above. The lesson is the one the second generator
  already taught: a generator finds what it writes.
  The third was clean of what the second found before it was run, and
  failed at once on what it added. So a new kind of content is a
  reason to write it into a generator.
- **The default depth is at the stack's edge.** The macOS job of
  continuous integration failed one test on the review's commit: a
  bundle nested past the default `maxDepth` of 1,000 was refused
  because the stack ran out first. That is `openapi_depth` too, and
  the test had asked for the other message. A copy goes as deep as
  the bundle nests, and the repairs had made its frames larger: a
  fresh process on Linux held a bundle 870 deep. What decides how a
  member is copied is now done with before the member is gone into,
  so one frame fewer is under each level, and a fresh process holds
  1,098. The test asserts the code and takes either message, since
  how deep the stack goes is the machine's.
- **Verified, on the last commit that changes the build**, 4d116c9.
  The suite passes, 1,299 tests and the 11 of the prose gate, here and
  on Linux, macOS and Windows in continuous integration. Both corpus
  sweeps leave their ledgers as committed: 235 rows under the base
  reading, and 3 under `reading: 'spec'`, every one accepted and none
  open. No figure of either baseline moved, and each gains 26: the
  six new kinds of row in `connections`, the `ignored` report and the
  operations. Under the base reading that is 179,225 operations in
  5,170 descriptions, 7,268 of them `partial`, and 3,706 header
  parameters ignored in 118 descriptions. The sweep reads the nine
  descriptions over 10 MB too, which the figures of the view above
  leave out. The run of descriptions in several documents gives the
  figures recorded. The apidef gate passes at voxgig/apidef ef123d3
  against 25f8d4b: 2,691 of 2,692 tests, one skipped as on apidef's
  `main`, and 110 of 110 definitions byte-identical. The preset
  comparison finds no difference in 15,177 documents, nor in the nine
  of the corpus over 10 MB. The gates were started three times. Twice
  they were stopped within minutes, for the stack and for two
  variables that the code-quality check on the pull request found
  unread, so that the run recorded is the one made alone on the final
  build.
- **apidef's `main` moved after that**, on 25 November, to 895450a. It
  now keeps the first of a repeated parameter and records the rest, in
  a step after the ignored headers are dropped. apidef's branch merges
  it as 10cdaed, with the two steps in that order. The apidef gate
  passes there against 895450a: 2,700 of 2,701 tests, one skipped as on
  apidef's `main`, and 110 of 110 definitions byte-identical. None of
  the 110 has a header that apidef ignores or a parameter that is
  repeated, so four were written that have them, three with both and
  one of 2.0, where no header is ignored. They are kept in
  `docs/design/apidef-swap/definitions/` for the gate, and each is
  byte-identical too. apidef's `main` changed one of the rows that
  `test/resolve/apidef.tsv` copies, and the copy follows it. The
  resolver in apidef's `main` is as it was: at 895450a it gives every
  row of the two fixtures, as at 0f41ce1. This package's build did not
  change, so the other gates stand as recorded.
- **And again the same day**, to 2ffac75, which is apidef 8.33.3. The
  branch merges it as 9bceec8, where the one conflict was in a file
  that apidef's build writes. The gate passes there against 2ffac75:
  2,734 of 2,735 tests, one skipped as on apidef's `main`, and 120 of
  120 definitions byte-identical: the 104 the gate compares by itself,
  six of them new in apidef, the twelve of G2 and the four kept for
  it. apidef's parse stage and the fixture that
  `test/resolve/apidef.tsv` copies did not change between the two.
  A third move that day was apidef 8.34.0, at 46c33ab, which changed
  its version alone. The branch merges it as 3186c51, and the gate
  gives the same figures there.

**Since acceptance**, as T4 was begun:

- **One index, many roots.** The site index was built over one
  document, and is now built over a set: the description, and each
  document given with it, by the URI it was retrieved from. A location
  knows its document, and each document is read by the object model of
  its own version. The identifiers, the sites, the landings and the
  typing rounds are those of the set, so a reference is looked for
  among the identifiers schemas declare, in every document, and then
  among the documents, each by its own URI and the one it was given
  under. With one document the index says what it said: the suites
  that hold it to itself and to `resolve` pass unchanged, and the index
  carried forward equals the one worked out from nothing across
  documents as within one.
- **`expr` needed nothing.** Its fold already folds several documents:
  a key for the main one, a `load` for the others, a location read in
  another document, and one stack, one budget and one sharing across
  them. What `resolve` had to learn was to give each document's own
  root its own start, since the fold gives every root the one starting
  bag.
- **`resolve` takes the documents in a table**, `documents`, as trees,
  text or bytes, with `parse` for how a text is read. A document whose
  root declares a version is a description of that version, with a
  `$self` and a default dialect of its own. A fragment document, with
  no version, is data of which nothing is known until a reference
  lands in it, which is section 3's typing by reference carried across
  documents. It is read by the description's version, and a schema in
  it by that version's own dialect, as the specification has it for a
  schema document that names none.
- **Cycles across documents.** Under `cycles: 'cut'` the fold finds
  them, on its one stack. Under `cycles: 'keep'` the fold follows no
  reference, so the tree of another document is never built by the
  walk: each is folded, whole, the first time a site lands in it, and
  the finished trees are then walked together.
- **`resolveAll` is `resolve` in rounds.** The set so far is indexed,
  the documents it names and does not have are asked of the caller's
  `load`, and so on until a round names nothing new. A document is
  asked for once. The URIs the `connections` report locates are found
  too, since a document may be named by an `operationRef` alone. It
  asks for 10,000 documents at most unless told otherwise.
- **The file loader** (Decision 31) reads under one directory. It
  refuses a path out of it as the path is written, before anything is
  looked for, and again once every link is followed. It is the one
  module that needs Node: it takes Node's types by a reference of its
  own, the main module does not load it, and a test holds both.
- **The specification's examples resolve.** `test/docs/` has the five
  of OpenAPI 3.2.0's appendices as it writes them: a base URI within
  the content, from the retrieval URI, relative `$self` and `$id`, the
  parts of a `multipart/related` archive, and the two documents of the
  implicit connection example. The archive example's own
  `#/components/api/schemas/Foo` names nothing in it, and is reported
  so.
- **On the corpus, each description resolved from its own file** with
  `resolveAll` and the file loader, confined to its source. Of the 885
  Azure descriptions, 585 are in several documents: 1,409 documents
  are loaded, seven at most for one, and of 118,246 references 117,850
  resolve, 396 are cut as cycles and none is left as written. The sweep
  counted 29,155 of those as references into other documents. Redocly's
  starter resolves from its root, 39 documents and 110 references.
  DigitalOcean's source does under `slots: 'all'`: 3,622 documents and
  14,456 references, 14 of them cut and none unresolved, in five
  seconds. The two descriptions of the OpenAPI Initiative's examples
  that are in several files resolve too. No reference is left naming a
  document that is on disk. `tools/corpus/documents.cjs` is that run,
  in half a minute, and `test/corpus/documents.json` its record.
- **What a row says.** A site's rows carry `doc` where the site is in
  another document, `targetDoc` where its target is in another than
  its own, and `landingDoc` where a pointer read through a reference
  ended in a third. The result lists the documents read. The members
  beside a reference follow the rule of the version of the document
  the reference is in.
- **The HTTP loader** (Decision 31) reads from the hosts the caller
  lists, over `https` unless told otherwise. It judges every hop of a
  redirect as it judges the first URI, five hops at most, so a listed
  host cannot hand it on. It refuses a host at an address that is not
  public, an IPv4 address inside an IPv6 one included, and then sends
  its request to the addresses it judged, so that the name is not
  resolved again in between. It has a byte cap, a timeout, a cancel
  signal and a cache, and headers are given by origin and go to that
  origin alone. A document's format is read from its content, by
  `parse`, under the alias budget.
- **The `connections` report covers every document** (item 5), each
  walked by the model of its own version. A security scheme, a tag and
  a mapping value by name are the description's, whichever document
  uses the name, and an `operationId` is looked for among the
  operations of every document, as the specification recommends. Its
  own example of implicit connections pins the first: the requirement
  in the referenced document names the entry document's scheme.
- **A set of documents is held to what one text is** (Decision 36).
  T4 was reviewed against its own rule, that a description names
  whatever documents its author chose, and three bounds did not hold
  over a set. Each limit `parse` holds a text to has a floor, 100,000
  steps and 1,000,000 bytes copied out by aliases, and a set had each
  floor once for every document: twenty documents of 50 kB of small
  values took four seconds to read, so ten thousand would take half an
  hour, and twenty of 4.6 kB that copy an anchor out 1,500 times added
  44 MB to the heap, so ten thousand would take 22 GB. The texts of
  one description are now read against one limit: `parse.maxBytes`
  together in size, JSON text included; the steps of that size
  together in work; and ten times its own size for each in what
  aliases copy out, with one floor between them. Three hundred of the
  first documents are stopped after 26 seconds, at the 13,421,772
  steps one text of 128 MiB is given, and of the second after a
  seventh of a second. A tree is not counted. The largest set of the
  corpus, DigitalOcean's, is 3.6 MiB of text.
- **`maxDocuments` counts what is asked for, and the rounds are
  counted** (Decision 36). A document the loader does not have costs
  an asking, which over HTTP is a request, so it counts. And each
  round builds the index of every document so far from nothing, so a
  chain of documents that each name the next cost the square of its
  length: 800 took 2.6 seconds, and 10,000 would take about 400. The
  rounds are 64 at most unless `maxRounds` says otherwise. Of the
  corpus's 589 descriptions in several documents, Azure's take one to
  three rounds, Redocly's starter four and DigitalOcean's seven. An
  index carried from one round to the next would lift the bound. It is
  not built: it has to name exactly the documents a build from nothing
  names, since a document asked for that the description does not name
  is a request its author chose.
- **A document that is not the description may be anything at its
  root.** A schema may be `true` or `false`, and the specification
  lets a document be a schema. `parse` held such a text to a
  description's root and, under `strict`, to its version, so a schema
  document that is a Boolean was refused with `openapi_root` where the
  same document given as a tree resolved. A text given in `documents`
  or by a loader is now read as a part: any root, and no version. A
  name in `documents` with no document is a `TypeError`, where it was
  read as a document that is not there, and a loader that answers
  `null` has no document. An error `parse` raises for such a text now
  names the document, as the file the engine shows: DigitalOcean's
  description is 3,622 files, and an error with no file in it said
  which line and not which file.
- **The HTTP loader's connections are its own, and it tries every
  address it judged.** It handed Node the first judged address alone,
  so a host with an IPv6 address first was out of reach from a machine
  with no route for one. It now hands over all of them, and Node tries
  the next. It also went through the agent the process shares, which
  finds a kept connection by its host's name: a request could go out
  on a connection that other code had opened, to an address the loader
  never judged. It has agents of its own now, and asks once more for a
  document whose kept connection the server had closed.
- **The file loader's test on macOS and Windows.** The suite failed
  on both, in the test alone. The temporary folder is behind a link on
  macOS and is written with a short name on Windows, so a document
  named by the folder's path was under neither the path the loader was
  given nor the directory's real one, and the loader refused it, as it
  is meant to: it looks for nothing that is outside as written, since
  a `file:` URI with a host is a network path on Windows. The test
  names its folder by its real path, two tests pin the rule on every
  platform, and the reference states it.
- **The peer floors tool measured its own last answer, and one floor
  had moved.** The review of this change found two faults in
  `tools/peer-floors.cjs`, and both were right. A trial ran the whole
  suite, the test that holds the installed peers to the recorded floors
  included, so a release under a recorded floor failed whether or not
  the package works with it, and a peer with no record failed at its
  latest release. A trial now leaves that one test out. And a trial ran
  silent for longer than 30 seconds: it now says the trial, the step
  and how far the run is every 20 seconds, and a failed trial names the
  tests that failed. Measured again with the repaired tool, in 36
  trials and 18 minutes, four floors are where they were and one is
  not: `@tabnas/parser` starts at 0.12.20, where the record had
  0.12.16. On 0.12.17 to 0.12.19 one test fails, the one that holds
  Decision 34's second reading to a 2.2 GB heap: a rule takes more
  memory before 0.12.20, and that reading runs out of it. The floors
  had been measured before Decision 34 was built, and were not measured
  again with it. The range and the record follow the measurement,
  which is the standing rule, and the five pass together at their
  floors.
- **Verified, on the last commit that changes the build.** The suite
  passes, 966 tests and the 11 of the prose gate, here and on Linux,
  macOS and Windows in continuous integration. Both corpus sweeps
  leave their ledgers and baselines as committed: 235 rows under the
  base reading, and 3 under `reading: 'spec'`, every one accepted and
  none open. The run of descriptions in several documents gives the
  figures recorded. The apidef gate passes at voxgig/apidef 2a66bb9
  against 25f8d4b: 2,691 of 2,692 tests, one skipped as on apidef's
  `main`, and 110 of 110 definitions byte-identical. The preset
  comparison finds no difference in 15,177 documents, nor in the nine
  of the corpus over 10 MB. The gates were run three times in all: on
  T4 as first built, where each passed; beside a trial of the peer
  floors tool, where the machine ran out of memory and one worker of
  the preset comparison was killed, so that run was put aside; and
  alone on the final build, which is the run recorded here. The gates
  are run by themselves, and the guide now says so.
- **What T4 leaves as it is.** Under `refs: 'pointer'` no other
  document is read, and `documents` is refused there. The implicit
  mapping of a discriminator is worked out for the description's own
  schemas. The result holds the description's resolved tree, and no
  tree for another document: a caller who wants one resolves that
  document as the entry.

**Since acceptance**, on the maintainer's rulings of 21 to 23 November:

- **Every decision of section 6 is taken, and every choice T3 was built
  on is ruled.** The maintainer was asked each as a question, with the
  course built or proposed as the first answer, and took that answer
  each time.

  | Ruling | Taken | What stands |
  |---|---|---|
  | Decisions 29 and 30 | 21 November | as built: a schema is read by the dialect it declares, an unknown one as 2020-12 and reported, and the model follows the 3.1.2 and 3.2.1 texts |
  | OpenAPI's `discriminator`, `xml`, `externalDocs` and `example` in a schema that declares an older dialect | 21 November | as built: read in every dialect |
  | An `$id` that names the resource it is already in | 21 November | as built: it names nothing new, and the resource keeps the root it has |
  | A relative URL where no retrieval URI is given | 21 November | as built: `urls` gives it no absolute form, and a `provenance` row for a reference into another document keeps its `urn:` URI |
  | Which fields are URLs with a base, in 3.0 and 2.0 | 22 November | as built: 3.0 follows its recommendation for four fields, and a URL of 2.0 has no base |
  | What the implicit mapping of a discriminator lists | 22 November | as built: the schemas the description lets a value name, and a schema's own name in 2.0 alone |
  | A bound on the walk of routes with no option given | 22 November | added in this change, at the allowance the index keeps |
  | Decision 34 | 22 November | the rule history bounded for a text past 16 MiB, and the limit raised to 128 MiB, in this change |
  | Decision 33 | 23 November | a standing rule, set in this change and not left to the release |
  | Decision 31 | 23 November | a confined file loader and an allow-listed HTTP loader, each opt-in, for item 4 of T4 |
  | Decision 32 | 23 November | the operation view, the embedded languages and bundling to JSON, for T5 |
  | The agent guide's link | 23 November | `CLAUDE.md` is a link to `AGENTS.md`, set in this change |
  | T4 | 23 November | to start, from the merge of T3's acceptance |

- **The walk of routes is bounded with no option given.** Item 2 left
  this open: a value that two routes reach is walked once for each, so
  callbacks that branch to one shared Path Item double the routes at
  every level, and thirty levels would not end. `reuseOf` now holds its
  visits to `index.allowance`, the bound the index keeps for its own
  later rounds: sixteen times the work of reading the document once,
  and 100,000 besides. Past it `resolve` raises `openapi_work`, with the
  place the walk had reached. Thirty levels are refused in a few
  milliseconds, under the defaults and under the preset alike.
- **No description comes near that bound.** The walk was counted on
  each of the 5,168 descriptions the base reading resolved. The longest
  takes 7.5% of its allowance, 22,101 visits where 293,312 are allowed
  (`digitalocean.com/2.0`), and none takes more than 2.2 times the work
  of the first reading.
- **The peer ranges have floors** (Decision 33). Each was measured,
  not reasoned: the oldest release on which this package's suite passes
  with every other peer at its latest. `@tabnas/expr` starts at 0.6.4,
  since 0.6.3 has no step budget and this source does not build on it.
  `@tabnas/yaml` starts at 0.5.33, since 0.5.32 fails 62 tests, and
  `@tabnas/parser` at 0.12.16, since 0.12.15 fails 281. `@tabnas/jsonic`
  starts at 0.3.1 and `@tabnas/json` at 0.3.2, since the 0.2.0 of each
  cannot be installed beside the others. The five pass together at
  their floors. Measured again on 24 November, once Decision 34 and T4
  were built, `@tabnas/parser` starts at 0.12.20: see the record of T4
  above. Section 6 gave `expr` 0.5.20 as its example, for
  `fold`; the package has since come to call the step budget, and the
  floor follows the code, which is the rule.
- **No range has a ceiling.** Every `@tabnas` peer range in the fleet is
  open above, so that an install resolves the latest release of each
  peer and the fleet stays tested against current versions. A floor
  keeps that. `tools/peer-floors.cjs` measures the floors in a worktree
  of its own, `tools/peer-floors.json` records them, and
  `ts/test/peer-floors.test.ts` holds the manifest to the record, the
  installed peers to the floors, and refuses a caret.
- **`CLAUDE.md` is a link to `AGENTS.md`.** The file held a pointer to
  the guide and the guide's two core principles, word for word, so
  nothing is lost. The instructions this guide copies for agents ask
  for a link named `CLAUDE.MD`. That name would differ from the file's
  only in case, which macOS and Windows do not tell apart, so the
  existing name is the link, as `tabnas/parser` has it. `AGENTS.md`
  gains the two sections of those instructions it lacked. `tabnas/expr`
  has the same change.
- **The rule history is bounded for what the first parser cannot hold**
  (Decision 34). `parse` keeps two parsers for each setting of `strict`
  and `reading`. The one that keeps every rule reads a text of up to
  16 MiB, for the 1,677,721 steps of that size at most, as it did. The
  one that keeps its last three rules reads a text past 16 MiB, and
  reads again, from its start, a text the first was stopped on. The
  default `maxBytes` is 128 MiB. A parser a caller gives reads as it
  was built, so the default limit for one stays 16 MiB.
- **128 MiB is where the bounded parser takes the memory the first
  limit was set by.** Measured in a heap of 2.2 GB, under
  `reading: 'spec'`, on descriptions made of GitHub's with its paths
  repeated, each read with no bound on its work:

  | Description | Every rule kept | The last three kept |
  |---|---|---|
  | 17.9 MiB | 4.8 s, 1,778 MB | 15.8 s, 434 MB |
  | 32.8 MiB | not measured | 27.5 s, 553 MB |
  | 66.2 MiB | not measured | 54.0 s, 892 MB |
  | 99.6 MiB | not measured | 78.9 s, 1,243 MB |
  | 129.2 MiB | not measured | 103.4 s, 1,587 MB |

  That is about 250 MB, and 10.3 MB for each MiB. Three times the time
  is E13's figure, and it holds.
- **Both Microsoft Graph descriptions are read**, which were the last
  two a sweep refused for their size. Through `parse` with no option
  but the reading, the one of 24.6 MiB took 28.5 seconds and 461 MB,
  and the one of 55.7 MiB took 57.1 seconds and 689 MB.
  In the sweep, under the specification's reading, each reads to the
  tree the reference parser reads. Under the base reading each differs
  from it by its `yes` and `no` words alone, 86 values. The two hold
  157,226 references: 157,027 resolve, 199 are cut as cycles, and none
  is left unresolved.
- **The turn is on work as well as on size.** As first built it was on
  size alone, which is what the ruling's sentence says. Measured, that
  left a gap. A description takes a step for each seven to nine bytes,
  so a dense one of 12 to 16 MiB takes more than the first parser's
  steps: one of 14.2 MiB was stopped for its work, where one of
  17.9 MiB was read. GitHub's own description, 10.5 MiB, takes 83% of
  those steps today. The limit has always had both faces, size and
  work, so the turn has both: a text the first parser is stopped on is
  read again by the second. The same 14.2 MiB is then read in 19
  seconds, the first reading included, with 1.9 GB at its most, which
  is the first reading's own cost.
- **What that changes under 16 MiB.** Every text that parsed parses as
  it did, by the same parser, at the same cost. A text that was stopped
  for its work at 1,677,721 steps is now read by the second parser, or
  stopped at the steps of the limit, which are 13,421,772 by default.
  That is a text of very many small values, and it now costs time
  where it cost memory. A caller who wants the earlier bound gives
  `maxBytes: 16 * 1024 * 1024`: the steps of a given limit are all a
  text has, on either parser.
- **The worst text for the default is one of small values.** 40 MiB of
  them, in each of the four shapes of the hostile suite, was stopped at
  the default bound after 87 to 101 seconds, with 370 to 717 MB. A
  description as dense as GitHub's meets the same bound first too: one
  of 99.6 MiB was read, in 80 seconds and 1.2 GB, and one of 125.5 MiB
  was stopped after 98 seconds, at 1.5 GB.
- **Descriptions take a step for each seven to nine bytes**, where T2
  wrote eight to eleven. Counted as `check` counts: GitHub's takes one
  for each 7.9 bytes and Stripe's one for each 9.3, in 1,394,727 and
  1,484,073 steps, and the two of Microsoft Graph one for each 7.0 and
  7.8, in 3,713,145 and 7,527,838. The rate of the bound is unchanged,
  a step for each ten bytes of `maxBytes`, so by default a description
  meets it at 89 to 119 MiB, by how dense it is. Whether the rate
  should follow the measurement is Decision 35.
- **The error held the reading it ended.** The second reading was first
  started where the first one's error was caught. That error holds its
  rule and its context, and through them every rule of the reading, so
  the second reading ran with all of the first still held: 1,361 MB of
  heap in use when it ended, where 144 MB is in use with the second
  reading started after the `catch`.
- **The two parsers are held to each other.** `ts/test/history.test.ts`
  reads every row of `test/spec/` and `test/pending/` through the
  grammar with each, 234 rows, and holds them to one outcome: the same
  tree and the same `lossy` report for 159, the same refusal, message
  included, for 75. It reads the petstore with a member past 16 MiB
  through `parse` itself, as YAML under each reading and as JSON by
  each grammar. The hostile suite reads 850 KB of small items, which
  the first parser is stopped on, and holds a limit of 17 MiB to its
  1,782,579 steps on both parsers, in a child with a heap of 2.2 GB.
- **Under the specification's reading the corpus is read whole.** It
  was swept on this build under both readings, and each sweep compared
  with the one of the released packages, document for document: 8,986
  of 8,986 are there, and the records of two differ, the two Microsoft
  Graph descriptions. Under `reading: 'spec'` the ledger is 3 rows where
  it was 5, every one accepted and none open. All 5,182 descriptions
  parse. Of the 8,986 documents, one is refused, a list of test objects
  that is no description, and two trees differ from the reference
  parser's, the two that parser reads wrongly. That is G1 for this
  reading. Under the base reading the ledger stays at 235 rows: the two
  that were refused for their size now differ by YAML 1.1's words, as
  166 other documents do by design.
- **The baselines move by those two descriptions.** 1,302,785 sites
  where there were 1,145,559 under `reading: 'spec'`, 2,123 cuts where
  there were 1,924, and the connections of the two: 29,430 tags, 3,947
  mappings and 2,831 implicit mappings more.
- **The gates, on the build of this change.** The suite passes, 897
  tests and the 11 of the prose gate. The apidef gate passes at apidef
  2a66bb9, which is its branch with apidef 8.33.2 merged, against
  25f8d4b: 2,691 of 2,692 tests, one skipped as on apidef's `main`, and
  110 of 110 definitions byte-identical. The preset
  comparison finds no difference: in 167 shapes, 6,000 generated
  documents under seed 1, 8,964 documents of the corpus with the 13 that
  `parse` refuses unread, and all 46 rows, and then in the nine
  documents over 10 MB, which now have the two Microsoft Graph
  descriptions among them. The prose
  counts are re-measured, 353 alerts where there were 357, since the
  pages on the limits are rewritten. `node tools/peer-floors.cjs` was
  run to make the record of the floors, and the suite holds the
  manifest to it.

**Since acceptance**, once `expr` 0.6.4 was released:

- **`@tabnas/expr` 0.6.4 is released**, on 21 November 2026, with the
  three changes of tabnas/expr#117: a location folded as written, the
  step budget, and W10's repair. T3's items 2 to 5 call them, so until
  that release `resolve` ran against `expr`'s `main` alone, linked here
  or cloned in CI. An install from the registry threw the `TypeError`
  of `checkFold`, except under `refs: 'pointer'`, which the preset
  sets. It now runs there, and that error, which an earlier `expr`
  still gets, names the version to install.
- **T3 is accepted on the released packages.** Its acceptance was run
  again on a clean install from the registry: `@tabnas/expr` 0.6.4,
  yaml 0.5.34, parser 0.12.21, jsonic 0.7.12 and json 0.5.20, where the
  earlier records had `expr`'s `main` linked, yaml 0.5.33 and parser
  0.12.20.

  | Run | Result |
  |---|---|
  | The suite | 888 tests and the 11 of the pages' style, none failing |
  | Sweep, base reading | every one of the 8,986 documents gives the record the linked build gave, time and memory apart. No ledger row moves |
  | Sweep, `reading: 'spec'` | the same: every document gives the linked build's record, and no ledger row moves |
  | A reference not found whose target exists | none. The four reported not found are the ones in a test document of the specification's own |
  | A site reported resolved that holds its map as written | none, under either reading |
  | apidef gate | passes on apidef's branch against its `main`: 2,588 of its 2,589 tests with one skipped, and all 107 definitions byte-identical |
  | Preset comparison | no difference in 15,177 documents, nor in the nine over 10 MB, which are run by themselves |
  | The Stripe and GitHub censuses of `AGENTS.md` | unchanged, in the object model's counts and in what `resolve` reports |

  The target check of item 5's record was not made again. It ran on
  this build, and neither the build nor what the sweep records of each
  document has moved since.
- **The corpus baselines are rewritten from those sweeps**, which is
  what item 2's record left for this release. They were last written
  as item 2 was begun, on the packages then released, since a baseline
  names its dependencies by version and no released `expr` gave the
  later figures. Both now name `expr` 0.6.4, yaml 0.5.34 and parser
  0.12.21. Under the base reading the ten figures of item 2 move by
  the amounts its record gives, the 180 sites held as written among
  them, which fall to none. The count of implicit mappings is new:
  8,232, none of them not found. Under `reading: 'spec'` the same ten
  move by the same amounts, and the implicit mappings are 8,241.
  Neither ledger changes: 235 rows under the base reading and 5 under
  the other.
- **The newer yaml and parser change nothing the sweep measures.** The
  linked build's sweeps had yaml 0.5.33 and parser 0.12.20, and every
  record of theirs is the record of these.
- **The maintainer took Decisions 20 to 28** on 20 November 2026, each
  as section 6 had it: 21 to 26 as they stood, 27 as the lenient
  reading with `strict` to raise, and 28 as the rounds with a conflict
  reported and the reference resolved all the same. Nothing built moves
  for them, since each was built on its default. Decisions 29 to 34 are
  open.
- **apidef's side is a branch of apidef**, which is Decision 20:
  `claude/jolly-maxwell-jhjgus`, open as voxgig/apidef#230 and not
  merged. Its first three commits are the three diffs this repository
  kept in `docs/design/apidef-swap/`, which applied to apidef 3b24341
  give those commits' source to the byte. The two after them merge
  apidef's `main`, the second at 00778c4, its release 8.33.1. The
  diffs are gone from here, and that folder's page describes the
  branch. The gate now compares the branch with the commit of apidef's
  `main` it last merged, where it compared a patched worktree with its
  own commit.
  apidef's `main` has grown since: its suite is 2,589 tests where it
  was 2,478, and the gate compares 107 definitions where it compared
  57, which are apidef's 93, this repository's two and the twelve of
  G2.
- **apidef's own build cannot pass on that branch until this package is
  published.** Its workflow installs published packages, and the branch
  imports one that is not. Its comment gate and its dependency gate
  pass there. So the pull request stays open, with that one failure,
  until the release of T6.
- **The peer range still admits an earlier `expr`.** `resolve` needs
  0.6.4 and the manifest says `>=0`, so an install can pair this
  package with an `expr` on which `resolve` throws. The floor is
  Decision 33, which is not taken.

**Since acceptance**, as T3's fifth item was built:

- **Every probe of the audit has a row under its number.** Section 3 of
  E8 has 17 probes that showed wrong behaviour. The eight about reading
  a text are in `test/pending/parse-probes.tsv`, and the nine about
  references in `test/resolve/probes.tsv`, each with the audit's own
  input and what it gives now. `ts/test/probes.test.ts` reads the list
  from the audit and holds the two files to it: a probe added there
  needs a row, and a row under a number the audit lacks fails.

  | Probe | It gives now | Repaired in |
  |---|---|---|
  | 3.1 YAML 1.1 words | strings under `reading: 'spec'`; booleans by default, until porting starts | T2, T2b (Decision 21) |
  | 3.2 an integer past 2^53 | the nearest number, listed with its text in `lossy` | T2 (W8, Decision 22) |
  | 2.1 an empty document after the description | accepted under `reading: 'spec'`; refused by default | T2 (Decision 25) |
  | 2.2 a byte-order mark under `strict` | read | T2 (Decision 25) |
  | 2.3 a carriage return alone as a line break | read | T2b (W9) |
  | 2.4 a blank line before JSON, read by the grammar | read | T2b (W9) |
  | 2.5 a tab in indentation | refused as `yaml_tab_indent` | T2b |
  | 3.3 a reference inside `definitions`, `dependencies`, list `items` or `additionalItems` of a 3.1 schema | both references resolve | T3, item 2 (W3) |
  | 3.4 a schema that references its own `$defs` | resolved, as the audit expected | T3, item 2 (W2) |
  | 3.5 a pointer that passes a reference | the member the document has there | T3, item 2 (W1) |
  | 3.6 a target in an extension | resolved, with the references in it | T3, item 2 (W3) |
  | 3.7 a 3.0 component under a name the pattern refuses | read as any other | T3, item 5 (Decision 25) |
  | 3.8 a schema that declares a dialect | read by it, an unknown one as 2020-12 and reported | T3, item 3 (W4) |
  | 3.9 two spellings of one URI | one URI | T3, item 3 (W5) |
  | 3.10 `description` beside a reference to a 3.2 Media Type Object | no effect | T3, item 3 (Decision 30) |
  | 7.1 aliases that copy a text out past memory | refused as `openapi_alias_budget` | T2 (W7) |
  | 7.2 nesting or a chain of references past 1,000 | refused as `openapi_depth` | T3, item 2 (W6) |

- **Every member a `provenance` row gained in T3 is in one row**, the
  first of `probes.tsv`: `landing`, `through`, `uri`, `fragment` and
  `conflict`. The same test holds it to that.
- **A 3.0 component is read under any name**, which is probe 3.7 and the
  leniency of Decision 25 that the object model still owed. The 3.0
  validation schema types a member of each map of the Components Object
  only under a name that matches `^[a-zA-Z0-9\.\-_]+$`. The 3.1 and 3.2
  schemas type every member and check the name apart, so the three
  versions say one thing of a name and their schemas read a wrong one
  differently. The object model's overlay gains an entry form for it,
  `anyName`: a map the schema types by one pattern of names holds the
  same thing under any other. The nine maps of the 3.0 Components Object
  have one each, and the generator refuses the form where it does not
  fit. The repair of W3 already read such a component where a reference
  landed on it. What changes is one that nothing references: the
  references in it were data, and are read.
- **No description of the corpus has such a name where it mattered.**
  The corpus and apidef's own definitions have 1,922 descriptions of
  3.0, and none names a component outside the pattern, so this leniency
  moves nothing there. Thirty descriptions of 2.0 have 684 such names
  between them, generic types such as `Expression[Func[Account,Int64]]`,
  and 2.0 reads a definition under any name already.
- **On generated documents that leniency is all that moves.** Item 3's
  build and this one were run on 12,000 generated documents under four
  sets of options. 635 of the 48,000 results differ, every one in a
  description of 3.0 that names a component outside the pattern, which
  311 of the documents do. Under the preset every `$ref` map was a site
  already, so there the tree, the cuts and what is left as written do
  not move. What moves is the report: 372 rows inside such components
  are a schema's where they were data, and 11 maps there whose `$ref`
  is no string are reported `not-a-string`, as they are in any other
  component. apidef reads the tree alone.
- **The other two leniencies of Decision 25 were already built.** A
  version this package does not know is read as the latest it does,
  3.2, and the result says `unknown`: that was so since Phase 2, and is
  now stated in the reference page and held by
  `test/resolve/versions.tsv`. The text over the schema where they
  differ is item 3's, with Decision 30.
- **The suite** is 888 tests and the 11 of the pages' style.
- **T3's acceptance runs hold on the build that has all five items.**

  | Run | Result |
  |---|---|
  | The suite, and the pull request's twelve checks | pass |
  | apidef gate | passes: 2,477 of its 2,478 tests with one skipped, and all 57 definitions byte-identical |
  | Preset comparison | no difference in 15,177 documents |
  | Sweep, base reading | no ledger row moves. The ten figures item 2 moved, by the same amounts, and the count of the new connection kind: 8,232, none of them not found |
  | Sweep, `reading: 'spec'` | the same ten figures by the same amounts, and 8,241 implicit mappings, since this reading reads twelve more descriptions. No ledger row moves |
  | A reference not found whose target exists | none. The four reported not found are in a test document of the specification's own, which has no `components` |
  | A site reported resolved that holds its map as written | none |
  | Target check | each of 120,648 local pointers, in 600 descriptions, lands where its pointer says |
  | The Stripe and GitHub censuses of `AGENTS.md` | unchanged but for GitHub's connections, 1,296 where it had 1,284: the 12 more are its implicit mappings |

  Against item 3's sweeps, 237 documents' records differ under the
  base reading and 240 under the other, each by the count of its
  implicit mappings alone.
- **Items 3 to 5 cost no time.** On 290 descriptions of the corpus,
  each resolved three times in turn by both builds and the least time
  of each kept, the build with all five items takes 2% less time than
  item 2's under the defaults and 1% less under `cycles: 'keep'`. Item
  3's build took 4% and 3% less, since a reference written as a
  fragment alone is now located without resolving a URI, and the three
  reports take about half of that back. Item 2's cost against the build
  before the index stands: the Stripe description takes about 220 ms
  where it took about 180, and GitHub's about 430 ms where it took
  about 365, measured together on one machine.

**Since acceptance**, as T3's fourth item was built:

- **Three reports are added, and none of them changes the tree.** Each
  is read from the index once it is built. What they hold in the corpus
  is at the end of this list.
- **The implicit mapping of a discriminator is rows of `connections`**,
  of kind `implicitMapping`, at the discriminator. A value of the
  discriminating property names the schema component of that name,
  unless `mapping` has the value as a key. The rows are the components
  a description lets it name that way. Beside `oneOf` or `anyOf` they
  are the ones listed there by reference, since an inline schema has no
  name. On a parent schema they are the components that build on it
  with `allOf`, and on those in turn, a child that names its parent
  through another reference among them. `from` says which: `oneOf`,
  `anyOf` or `allOf`. In 2.0, where `discriminator` is the name of the
  property, the schema's own name is a value too, with `from: 'self'`.
  The rows are the same under the preset, since they do not depend on
  how a reference is read.
- **A reference that lands on a type it does not expect has `conflict`**
  in its `provenance` row, which is the report rule 2 of section 3
  promised. Its value is the type the object model gives the landing by
  where it is: the name of an object, `schema`, `map` or `list` for a
  container with no type of its own, and `data` for plain JSON. The
  reference resolves all the same, under `strict` too. A landing the
  model gives no type has no conflict, since it takes the reference's.
  The second of two references that give one such landing different
  types conflicts with the first, which is the case Decision 28 left to
  the order of the document. A reference of kind `data` expects
  nothing, and under `refs: 'pointer'` no landing is typed, so neither
  has one.
- **The URLs a description gives are a report of their own, `urls`.** It
  has a row for each string at a field that holds a URL or URI of
  something outside the description: where it is, the value as written,
  what a relative value is relative to, and its absolute form in the
  normal form of item 3, where it has one. Nothing is loaded. The
  fields are in the object model's overlay, as leaves of a new kind,
  `url`, each with the sentence of the specification it is read from:

  | `base` | The fields | Read against |
  |---|---|---|
  | `description` | in 3.1 and 3.2, `termsOfService`, the `url` of a Contact, License and External Documentation Object, and `externalValue`; in 3.0 the same but for `termsOfService` | the base URI in force where the field is, as a `$ref` is |
  | `retrieval` | the `url` of a Server Object | the URI the description was retrieved from, whatever `$self` says |
  | `api` | `openIdConnectUrl`, `oauth2MetadataUrl`, the URLs of an OAuth Flow Object, and `termsOfService` in 3.0 | a server of the API, so only a value written absolute has a form |
  | `none` | the `namespace` of an XML Object, and every URL of 2.0 | nothing: 2.0 has no rule for a relative one |

  3.1 and 3.2 name the fields that follow the base URI and the ones
  relative to a server. 3.0.4 recommends the base URI for four of them
  and leaves `termsOfService` to the servers. A server's URL with
  variables has no absolute form until they are given.
- **A relative URL has an absolute form only against a real location.**
  A base is a URI with a scheme, and with an authority or a path from
  the root. With no `retrievalUri` a description is read under a fixed
  `urn:`, which is no location, and a relative URL in it has no `uri`.
  The first build of this item gave it one against the `urn:`, which a
  caller could not use and had to tell apart. The `uri` of a
  `provenance` row is as it was: there it is the name the resolver
  itself knows the other document by.
- **A test holds the overlay to the fixtures.** Every field the object
  model reads as a URL, in each version that has it, is listed by a row
  of `test/resolve/reports.tsv` with its base: 41 fields over the four
  versions.
- **In the corpus** and apidef's own definitions, 5,213 descriptions
  in all, on the build that has all five items and with no retrieval
  URI given:

  | Report | Rows | In |
  |---|---|---|
  | `conflict` | 8 | 4 descriptions |
  | `implicitMapping` | 8,232, on 1,580 discriminators: 6,855 from `allOf`, 877 `self`, 456 from `oneOf`, 44 from `anyOf` | 237 descriptions |
  | `urls` | 36,991: 24,245 `description`, 4,566 `retrieval`, 2,949 `api`, 5,231 `none` | 4,568 descriptions |

  The eight conflicts are the ones E12 found: two references to a
  response that name a schema in swaggerhub.com, five schemas that name
  a response in rumble.run and rev.ai, and one that names a parameter
  in enode.io. Of the URLs, 34,942 have an absolute form: every one
  written absolute but the servers' with variables. The 2,049 without
  one are relative, or a server's with variables.
- **The suite** was 814 tests at the end of this item. 29 deliberate
  faults in the new code are each caught by one, the last of them after
  two rows were added for it.

**Since acceptance**, as T3's third item was built:

- **Five dialects are read, each by its own rules.** `ts/src/dialect.ts`
  has what resolving needs of each: draft-04 names a schema resource
  with `id` and the rest with `$id`; that member written as a fragment
  alone is an anchor in draft-04 to draft-07, where 2019-09 has
  `$anchor` and 2020-12 `$dynamicAnchor` as well; a `$ref` stands alone
  in draft-04 to draft-07, so the members beside it are not read, an
  identifier among them; and 2019-09 leaves `$recursiveRef` to
  evaluation as 2020-12 leaves `$dynamicRef`. Which members hold schemas
  is the object model's, in `model/applicators.json`, and the generator
  makes a state of the Schema Object for each dialect a 3.1 or 3.2
  schema may declare.
- **A schema is read by the dialect in force where it is.** That is its
  own `$schema`, else its parent's, else `jsonSchemaDialect`, else the
  version's own. `$schema` is read at any Schema Object, as it was, and
  it is read first: beside a `$ref` that stands alone it still says how
  the schema is read. A region that a reference types as a schema is
  read by the dialect in force at the region, not at the reference.
- **What OpenAPI adds to a Schema Object is read in every dialect.**
  `discriminator`, `xml`, `externalDocs` and `example` are OpenAPI's,
  not a dialect's, and a schema in a description keeps them whatever it
  declares. The other course drops them under a declared draft, and
  with them a discriminator's mapping from the `connections` report.
- **An unknown dialect is read as 2020-12 and reported**, in a new
  report of the result, `dialects`. It lists every dialect the
  description declares, the root's first, with the dialect each is read
  by and whether this package knows it. It is no error, under `strict`
  or otherwise. `unsupported-dialect` is no longer a reason a reference
  is left as written, since none is.
- **An identifier of a dialect is compared in its normal form**, with
  or without the empty fragment, under `http` or `https`. The
  hyper-schema dialect of each draft is read as the draft, since it
  reads references as the draft does. The OpenAPI dialects of 3.1 and
  3.2 are read as 2020-12 whatever their date.
- **`$recursiveRef` is reported as `$dynamicRef` is**, in the
  `connections` report, as a row of kind `recursiveRef` with its first
  target and whether that has `$recursiveAnchor: true`. Neither is
  followed.
- **W13**, found here and in section 2.3: an identifier that names the
  resource it is in, with or without a fragment its dialect does not
  read as an anchor, names nothing new. An identifier of another
  resource names that resource, and a fragment on it that is no anchor
  is dropped, as it was.
- **A plain name may hold a colon**, as the names of draft-04 to 2019-09
  may. So a fragment such as `#a:b` that nothing declares is `no-anchor`
  where it was `bad-fragment`.
- **URIs are compared in their normal form**, which is W5: the scheme
  and the host in lower case, an empty port and a scheme's own dropped,
  a percent-encoded unreserved character decoded and the hex digits of
  any other in upper case, dot segments removed, and `/` for an empty
  path beside an authority. The case of a path is kept. Every base the
  index holds is in that form with no fragment, and the `uri` of a
  `provenance` row is in it.
- **The object model follows the latest texts and schemas**, which is
  Decision 30. The Initiative has published 3.2.1, and newer validation
  schemas than the ones vendored: 3.1 of 2026-11-05, 3.2 of 2026-11-12,
  and the 3.2 dialect's meta-schema of 2026-02-26. They are vendored in
  place of the older ones. One member of the model moves: the 3.2 Media
  Type Object loses `description`, which the older schema gave it and
  the text never had. `resolve` had taken that member from the schema
  as one a Reference Object overrides, which the audit found, and no
  longer does. The field
  tables of the 3.1.2 and 3.2.1 texts were then held to the model,
  object by object: every fixed field of all 30 objects of each is in
  the model, and the model has none the text lacks. Between 3.2.0 and
  3.2.1 no field table differs, and between 3.1.1 and 3.1.2 one cell
  does, the type of a Header Object's `schema`.
- **Nothing in the corpus moves.** The build before this item and this
  one give one result, the tree and every report row, on all 5,213
  documents, under the defaults, under `slots: 'all'` and under the
  preset. Three documents of the corpus declare a dialect where one is
  read. All three are the Initiative's own test documents and declare
  an OpenAPI dialect, one of them of 3.3, which is reported as unknown.
  So W4, W5 and W13 are shapes the specification allows and the corpus
  does not have, as section 2.3 said of W4 and W5. The sweep does not
  count the `dialects` report.
- **On generated documents, only the dialects move.** The build before
  this item and this one were run on 12,000 generated documents under
  four sets of options. 600 of the 48,000 results differ, every one in
  a document that declares a dialect other than 2020-12 or OpenAPI's,
  which the build before left as written. None differs under the
  preset.
- **The preset reads no dialect**, as before, and a test holds it to
  that: a declaration changes nothing in what the preset gives but its
  own member.
- **The suite** is 773 tests and the 11 of the pages' style. 41
  deliberate faults in the new code are each caught by one.
- **The gates run by hand hold on this item's build.** The apidef gate
  passes: 2,477 of its 2,478 tests with one skipped, and all 57
  definitions byte-identical. The preset comparison finds no difference
  in 15,177 documents compared. The sweep moves the ten figures item 2
  moved, by the same amounts, under both readings, with no ledger row,
  and no document's record differs from the one item 2's sweep has for
  it.
- **Decisions 29 and 30 are built on their defaults.**

**Since acceptance**, as T3's second item was built:

- **The index is in source**, as `ts/src/site-index.ts`, and `resolve`
  reads it: `inherit` and `recognise` are look-ups, a site is read at
  its landing with `site.written`, and `cycles: 'keep'` walks the
  finished tree to the same landing. `provenance` rows gain `landing`,
  `through`, and for a reference into another document `uri` and
  `fragment`.
- **It equals the prototype, everywhere it was run.** The build before
  the index, E12's prototype made from that build, and the new build
  were run on the same trees: the 5,168 descriptions of the corpus with
  apidef's 43 definitions and the petstore pair, 1,140,269 sites, and
  12,000 generated documents. The new build gives the prototype's
  result for every one, under the defaults, under `cycles: 'keep'`, and
  under `slots: 'all'` with `siblings: 'merge'` and `sharing: 'site'`,
  and the prototype's result under the preset for apidef's own.
- **Against the build before it, the eight descriptions of E12 move,
  and a ninth under `slots: 'all'`.** That one is spotify.com: seven
  references inside an extension that is itself a reference name
  members beside it, which is the W2 shape. E12 did not run the corpus
  under that option.
- **The index carries each round forward.** The prototype surveyed the
  whole document again in every round. The index surveys only what a
  newly typed region changes, and reads again only the sites whose
  facts moved. A second way of running it, which works every round out
  from nothing, is kept for the tests, and the two are held to each
  other on 1,200 generated documents, 400 of them made of regions
  nested in each other.
- **Two costs are bounded that the prototype left open.** The rounds
  after the first, and the steps of a pointer read on through
  references, can each cost more than one pass over the document: a
  chain of regions that undo each other's base, or many pointers read
  through one long chain of references. Together they may take sixteen
  times the work of the first pass and 100,000 steps besides, and past
  that `resolve` raises `openapi_work`. No description of the corpus has
  a pointer that takes such a step, and the longest has five rounds.
- **`through` lists a pointer's own steps.** The prototype also listed
  what each of those references had itself been read through, which
  grows with the square of a chain's length. Each reference has a row
  of its own that says it.
- **The step budget is two options**, `maxSteps` and `onCheck` with
  `checkEveryN`, raising `openapi_work` and `openapi_cancel`. They count
  one run of steps, the index's and then the fold's.
- **The `connections` report reads the index, not the tree.** It is the
  same report on every one of the 5,213 documents. It no longer depends
  on the shape the tree is asked in: under `inline-once` a route
  through a reference kept as written was not walked, and now is. A
  name in a region that only a reference types is found.
- **The report's routes are steps, and their growth is not yet bounded
  by default.** A value that two routes reach is walked once for each,
  as it was on the resolved tree, so callbacks that branch to a shared
  Path Item double the routes at every level: seventeen levels are
  131,070 routes in under a second, and thirty would not end. `maxSteps`
  and `onCheck` now stop that walk, since every visit is a step. With
  neither given nothing does, in this build or the one before it. A
  bound that needs no option, and its size, is a choice for G1's
  hostile inputs that this item leaves open.
- **`sharing: 'inline-once'` counts a target by where a reference
  lands**, so two pointers to one place, one of them through a
  reference, are one target. Six of the 12,000 generated documents move
  by that, and none of the corpus.
- **The order of report rows is pinned as the new one.** E12 left the
  choice to this item. A row is listed when the walk first comes to its
  reference, and a reference that a pointer only passes is not come to
  then. No description of the corpus moves by it.
- **The cost** is 15% over the build before it on 290 descriptions of
  the corpus under the defaults, and 13% under `cycles: 'keep'`, each
  document resolved three times in turn by both and the least time
  kept. Descriptions in 3.1 cost what they did. E12 gave 6% to 17%.
- **The apidef gate passes on this build**, with the three diffs at
  apidef's 3b24341: 2,477 of 2,478 tests, none failing, one skipped as
  on apidef's `main`, and 57 of 57 definitions byte-identical.
- **The preset comparison is unmoved**: no difference in the 15,177
  documents it runs.
- **The sweep moves in 31 descriptions, each of them named before it
  ran, and in no other.** Both readings were swept afresh on this
  build, with `expr`'s `main` linked, and held to the baselines, which
  were swept on the released packages. Ten figures move, by the same
  amounts under both readings, and no ledger row does. The 23 Azure
  descriptions of W10 hold nothing as written, where they held 180
  sites, and nine of them have one or two cuts more, 14 in all. The
  seven codat.io descriptions of W3 gain 196 sites that were `$ref`
  maps read as data. Three of those have a cut more and one has three
  fewer. dnd5eapi.co, of W1, has two cuts where it had five. So T3's
  acceptance holds for this item. No site is reported resolved and
  held as written. The four references the sweep reports `not-found`
  are in one of the specification's own test documents, which has no
  `components` at all. The target check finds each of 113,524 local
  pointers, in 600 descriptions, where its pointer says. The baselines
  are not rewritten: each names its dependencies by version, and no
  released `expr` gives these figures yet.
- **Decisions 27 and 28 are built on their defaults**, and each is
  stated once in the index: the lenient step in the walk of a pointer,
  which `strict` refuses, and the order of a round in one sort.
- **W4 and W5 are left to item 3.** Item 2's text has W1 to W6, and
  item 3's has the dialects and the comparison of URIs, which are W4
  and W5.
- **`resolve` needs the fold of tabnas/expr#117**, and says so: on an
  `expr` up to 0.6.3 it throws a `TypeError`, except under
  `refs: 'pointer'` with no step bound, which asks nothing new and is
  what the preset sets.

**Since acceptance**, as T3's second item was begun:

- **The three changes T3 asks of `expr` are built**, in every
  implementation there, each with a shared fixture, as one pull request,
  tabnas/expr#117: `site.written`, as E12 prototyped it; a step budget;
  and the repair of W10. It is merged, and no release of `expr` has it
  yet. Nothing under `ts/src` changes here yet.
- **The step budget** is the option `budget` on `fold`, shaped as the
  engine's own `parse.budget` is. `steps` is the most steps a fold may
  take, and the step after it fails with `fold_budget`. `onCheck` is
  called every `checkEveryN` steps and cancels the fold with
  `fold_cancel` when it returns false. A step is one container the fold
  starts to fold, or one location a resolver asks a site for, so the
  count is the same in every implementation and a fixture pins it.
- **W10 is repaired another way than section 7 planned.** The plan had
  the fold report a cycle and then fold the container a second time.
  The repair needs no second fold. A location that a reference reaches
  before the walk is counted on every location above it. A site that
  asks for a location holding one is told it has met a cycle, before
  that location is started. It is the cycle the walk finds when the
  container is written first, cut at the same site, so the two orders
  of section 2.3 give one answer, and each site's resolver is still
  asked once.
- **Measured before it was merged**, with this package's `resolve` on the
  released fold and on the repaired one, over the 5,168 descriptions of
  the corpus and apidef's 43 definitions, 1,140,055 sites. The released
  fold leaves 180 sites reported resolved that hold their map as
  written, in 23 descriptions, which are the figures of section 2.3.
  The repaired fold leaves none. Those 23 are the only documents whose
  result moves, in 96 report rows: 55 go from resolved to cut and 41
  from cut to resolved, as the cut moves to the site that closes the
  cycle. Nothing moves under `cycles: 'keep'` or under the preset. This
  package's suite moves in the one test that pins W10.
- **The sweep counts what it could not see.** Its `resolve` phase counts
  the sites reported resolved while the tree holds, at the site, the
  very map the document has there. Both baselines carry the figure as
  `heldAsWritten`: 180 in 23 descriptions under each reading, on the
  released packages. T3's acceptance holds it to zero.
- **What followed the merge, and what waits for a release.** The test
  of W10 expects the cut in both orders since the merge, because CI
  here builds against `expr`'s `main`. On an install from the registry
  that one test fails until `expr` is released, since 0.6.3 has the
  defect. Both baselines keep the 180. A baseline names its
  dependencies by version, and `expr`'s `main` is still 0.6.3 by that
  measure, so the baselines are rewritten from a sweep on the release
  that carries the repair.

**Since acceptance**, as T3 was begun, with its prototype:

- E12 is item 1 of T3, and
  [`prototype/e12-site-index.result.md`](prototype/e12-site-index.result.md)
  is its record. It changes no source. It builds the index of
  section 3, makes a resolver from the compiled one by seven
  replacements, so that `recognise` and `inherit` are look-ups in the
  index and a site is read at its landing, and gives `expr` a way to
  fold a location as written, as a diff of 11 lines.
- **The index and the fold agree.** With the index alone, the prototype
  gives today's result for every one of 5,168 descriptions of the
  corpus and their 1,139,457 sites, for apidef's 43 definitions and the
  petstore pair, for all 118 rows of `test/resolve/`, and for 6,000
  generated documents under each of four sets of options. Stripe's
  three descriptions, GitHub's four and the 600-document check set are
  among them.
- **With landings and typing, eight descriptions of the corpus move.**
  Seven are codat.io's, all 3.1.0, which keep schemas under
  `definitions`. That is W3: 196 references inside 170 such regions
  come back as written today, with their sites reported resolved. The
  sweep could not see them, which is why section 2.3 said W3 was not in
  the corpus. Two descriptions hold the W1 shape, in six references.
- **Decision 27 has its count.** Of 1,110,054 landings in the corpus,
  none passes through a site that lacks the step as written, so the
  lenient and the strict readings give the same there. The six
  references that pass a site find their steps as written, in an empty
  stub that a converter left beside a `$ref`, and resolve to `{}`.
  Today cuts all six. Under `cycles: 'keep'` today gives three of them
  the member of the target that the author meant, and the other three
  the stub. A widely used resolver gives three the stub and three the
  member, the other way about.
- **The rounds of Decision 28 end, with one answer.** Five cases give
  one answer under 502 orders of their members each: a second reference
  to one target revealed by typing, of the same type and of another; an
  `$id` inside a region typed only by reference; a region that
  references itself; and a chain of 40 regions, which ends after round
  41. In the corpus no description needs more than five rounds. One
  case has two answers: two references of one round that give one
  target different types, where the first in the document wins.
  Taking the sites of a round in the order of their pointers gives it
  one.
- **The preset is unmoved, and so is `cycles: 'keep'` off the eight.**
  Under the preset the prototype equals apidef's own resolver on all
  15,177 documents the comparison tool runs. It is unmoved because the
  index types nothing by reference under `refs: 'pointer'` and leaves
  that reading as it is. `cycles: 'keep'`, built on landings, gives
  today's graph for 5,160 of the 5,168.
- **Three things for item 2 to settle**, none of them in the plan before.
  A pointer that passes a site which is in a cycle, and names nothing
  there, is cut today and not found on landings. Report rows are in the
  order the fold first meets each site, and a fold that reads as
  written no longer meets a site that a pointer only passes, so rows
  change places in 219 of the 6,000 generated documents, and in none of
  the corpus. And eight references of the corpus, in four descriptions,
  land on a type their reference does not expect, which item 4 will
  report.
- **The cost is small.** The prototype's `resolve` takes 6% to 17% more
  time than today's over the corpus, and 24% more under `keep`, with an
  index that is not written for speed.

**Since acceptance**, once the yaml grammar's change was released:

- tabnas/yaml#151 is merged and released as `@tabnas/yaml` 0.5.33, and
  this package follows it in one change.
- `make` passes `schema: 'core'` to the yaml plugin under
  `reading: 'spec'`, so the YAML 1.1 words are text there. The row of
  `test/pending/parse-reading.tsv` that pinned them as booleans pins
  them as strings.
- The subscriber to the lexer that turned a number the core schema does
  not name into text is gone, and so is `number.sep` unset. Both were
  measured first, with the option passed. Over 1,003 texts, 64 scalars
  in each of 13 positions and the inputs of this repository's fixtures,
  neither changes a tree. Over 8,077 of the corpus's 8,079 distinct YAML
  documents neither changes a tree, and the subscriber acts on no token.
  The two left out are the Microsoft Graph descriptions, for their size.
  The yaml grammar says why: under the option a scalar that is no number
  of the core schema goes to its text handler, and the engine's number
  matcher never sees it.
- An earlier yaml package takes an option it does not know in silence,
  and would go on reading `yes` as `true`. The manifests name no version
  of that package, so the requirement is held in code, which the plan
  did not foresee: `make` parses the text `yes` with the parser it built
  and throws unless the answer is a string (`readsCoreSchema`).
- The yaml grammar's repairs moved what this repository pinned, in every
  implementation. A second document is refused at its marker, a line
  earlier than before. JSON text after a blank first line is read. The
  list of rows where the second implementation parted from the first is
  empty, since both of its entries were defects that change repaired.
  That implementation's manifest requires yaml v0.5.33.
- The three gates ran on the released packages: `@tabnas/yaml` 0.5.33,
  with jsonic 0.7.12 and expr 0.6.3, where the earlier records were made
  with 0.5.32, 0.7.11 and 0.5.21. The sweep gives what the linked build
  gave. Under `'spec'` it refuses 3 documents where it refused 10, and 2
  trees differ where 180 did. The ledger falls from 190 rows to 5: 185
  removed, none added, none changed. Three of the five are the accepted
  rows, and the other two are the Microsoft Graph descriptions, refused
  for their size, so no row is left that is a defect of reading. Under
  `'base'` it refuses 15 where it refused 22, and 220 trees differ where
  232 did. That ledger goes from 254 rows to 235: 20 removed and one
  added, the EPA's description, which was refused and, now that it is
  read, holds one YAML 1.1 word.
- Under both readings the resolve figures that moved are those of the
  seven descriptions now read, to the unit: 1,067 more sites, all
  resolved. No other figure moved, so the newer expr and jsonic change
  nothing the sweep measures. The apidef gate passes as before, with 57
  of 57 definitions byte-identical, and the preset comparison finds no
  difference in 15,177 documents.

**Since acceptance**, while T2b was built:

- T2b is one pull request in the yaml repository, tabnas/yaml#151, in
  every implementation there, with 218 fixture rows. Nothing is merged
  or released, and no file under `ts/` changes here. What follows was
  measured from this checkout with that build in place of the installed
  yaml package, and, for the specification's reading, with one line of
  `make` changed to pass the option.
- The option is `schema: 'core'` on the yaml plugin. Under it a plain
  scalar resolves as the YAML 1.2 core schema says and no other way, so
  `yes`, `no`, `on` and `off` are strings, and so is a number the core
  schema does not name. Without it the grammar reads as before. The
  YAML Test Schema's 245 scalars define it, and all read as the core
  schema says.
- Under `'spec'`, with the option passed, the sweep refuses 3 documents
  where it refused 10, and 2 trees differ where 180 did. The ledger
  falls from 190 rows to 5: 185 removed, none added, none changed. Three
  of the five are the accepted rows, two documents the reference parser
  reads wrongly and one that is a list and no description. The other two
  are the Microsoft Graph descriptions, refused for their size.
- Under `'base'`, which passes no option, it refuses 15 where it refused
  22, and 220 trees differ where 232 did. The seven refusals the grammar
  caused are gone. What is left is that reading's own, with the three
  accepted rows and the two refusals for size: the comment syntax in 12
  refusals and 32 trees, the number syntax in 45 trees, and the YAML 1.1
  words in 166. The ledger falls from 254 rows to 235: 20
  removed and one added, a description that was refused and now reads,
  and holds one of those words.
- Those sweeps ran on the build before the pull request's last change to
  the grammar. Every document was then read with both builds under both
  readings, on the grammar path: 17,972 readings, and each gives the
  same tree or the same refusal. So the figures are the final build's.
- The apidef gate passes with the three diffs against that build: 2,477
  of 2,478 tests, one skipped as on `main`, and all 57 definitions
  byte-identical.
- Beyond the corpus, the grammar's change was held to the reference
  parser on 28,975 generated texts aimed at the repaired shapes. No text
  that the released grammar and the reference read alike reads
  differently now.
- A token's row and column are now the ones its offset gives (W11), in
  the grammar itself. The `lossy` report can read them from the token
  once the release is in. It still counts them from the offset.
- Item 3. The grammar no longer leaves the quotes on an explicit key
  with a lone-surrogate escape. With apidef's call to
  `normalizePathKeys` dropped as a fourth diff, the gate passes as it
  does with three. The diff is not added. apidef holds that function to
  a table both of its implementations run, and its second
  implementation still calls it, so the call goes from both at once,
  after the release. A key with an escape that is no escape, such as
  `"\q"`, still keeps its quoted text, by the grammar's design, and
  only there does the function still do anything.
- Item 5. The engine's `rule.history`, bounded at 3 on this package's
  parser, reads every YAML document of the corpus that the released
  package reads to the tree it reads unbounded: 8,169 up to 2 MB, and 50
  from there to 13.8 MB. Eight more are refused either way, seven of
  them by the defects tabnas/yaml#151 repairs. Over those 50 it takes
  3.1 times the time, and less memory the larger the text: 42% in sum,
  and 29% for the largest. Stripe's description takes 373 MB and 11.3
  seconds where it took 1,285 MB and 3.7 seconds, GitHub's 334 MB and
  10.6 seconds where it took 1,203 MB and 3.1 seconds. The time is the
  parse's alone, and the memory the peak when it ends. The scripts and
  every row are filed as E13, under [`prototype/`](prototype/).
- Under that bound, and with the size limit lifted, both Microsoft
  Graph descriptions are read: 25.8 MB in 29 seconds at a peak of
  450 MB, where it takes 2.8 GB unbounded, and 58.4 MB in 58 seconds at
  750 MB, where unbounded it runs out of a heap of 4 GB. With the yaml
  build of tabnas/yaml#151 and its option, each gives the reference
  parser's tree exactly, in 749,797 and 1,526,519 nodes. With the
  released grammar they part from it in 24 and 62 values, every one a
  YAML 1.1 word read as a boolean, such as a parameter named `on`. They
  are the last two valid descriptions the sweep refuses, and the last
  two open rows of the ledger. Turning the bound on is Decision 34, and
  is not done here.
- What waits for the yaml release, as one change here: `make` passes
  `schema: 'core'` to the yaml plugin under `reading: 'spec'`; the row
  of `test/pending/parse-reading.tsv` that pins the YAML 1.1 words as
  booleans under that reading turns to strings; the sweep is run on the
  released package under each reading, and both ledgers and baselines
  are rewritten from it. The subscriber that turns a number the core
  schema does not name into text may then have nothing left to do,
  which that change should measure before it removes it. The package
  declares no version of the yaml package, so no manifest changes.
- The plan had this step as separate instructions, S to M each. It came
  out as one change of size L in the yaml repository: the items share
  one scan of a plain scalar and one reading of a line break, and exact
  columns showed four shapes that had been refused, or read, by
  accident (section 2.3).

**Since acceptance**, while T2 was built:

- T2 is built on the default the plan takes for each of Decisions 21 to
  25. The maintainer has taken none of them yet, and section 6 still
  shows them open. Each default is an option or a new function, apart
  from the four below, so another decision changes little.
- `reading` takes `'base'`, the default, and `'spec'`. The
  specification's reading is the same parser with three engine options
  changed and one subscriber to the lexer, which reads as text a number
  token the YAML core schema does not read as a number, such as `0b11`,
  `0X1F` and `Infinity`. It adds no token, rule or alternate, and a
  parser reads one way, the way `make` built it. Against the reference
  parser it is right for every plain scalar tried but the YAML 1.1
  words, which wait for T2b.
- The sweep runs under either reading, and each has a committed ledger
  and baseline of its own, held to the one list of accepted rows.
  Under `'base'` the record moved in one way: both Microsoft Graph
  descriptions are refused for their size, where one had parsed under
  the sweep's 4 GB and the other had run out of memory. That leaves 22
  documents refused, 232 trees that differ, and none that dies. Under
  `'spec'`, 10 are refused and 180 trees differ: the 12 refusals the
  comment syntax caused are gone, no difference of the comment or
  number kinds is left, and nothing new appears. What is left is T2b's:
  seven refusals and 15 trees by the yaml grammar's defects and the
  reference parser's own, and the YAML 1.1 words in 165 documents. That
  is T2's acceptance.
- The alias budget is apidef's scan, ported. The two agree on apidef's
  own table of 13 texts, on 200,000 generated texts and on every
  document of the corpus, where 58 have an alias that copies something
  and none is past the budget. The 467-byte document is refused in 2
  milliseconds. The budget holds only what aliases add: a text in which
  no alias copies anything is never refused for it.
- The size limit is 16 MiB by default, and `maxBytes` sets it. Where it
  was measured, Node gave a process a heap of 2,240 MB by default. A
  description of 15.5 MiB, made from two of the corpus, took 1.4 GB of
  process memory there, and both Microsoft Graph descriptions exhausted
  it. JSON text that `JSON.parse` reads has no limit.
- A shared parser held 942 MB after GitHub's YAML description. It holds
  30 MB now.
- The `lossy` report is gathered as the grammar closes each number, from
  the token the number opened on, so the tree is the same with a report
  as without. In the corpus, 34 documents write 516 numbers the tree
  does not hold exactly, under either reading: identifiers and amounts
  in examples, and the limits of a 64-bit integer.
- Of the five leniencies of Decision 25, T2 takes the two that are about
  reading a text: an empty document after the description, under
  `reading: 'spec'`, and a byte-order mark under `strict`. The other
  three are about the object model, and are T3's.
- Five defaults moved, for a caller who passes no new option. A text
  whose aliases would copy it out past the budget is refused, where it
  was copied in full. A text of more than 16 MiB that the grammar has to
  read is refused, where it was read if memory allowed. A text that
  takes more work than a description of that size is stopped, where it
  was read until memory ran out. A byte-order mark is passed over under
  `strict`, where it was refused. The `details.kind` of `openapi_root`
  is `empty` for a text of white space and `#` comments alone, where it
  was `null`. No row of `test/spec/` pins any of them, and each is
  pinned in `test/pending/` or in the package's own tests. The build
  before T2 and this one were held to each other on 475 parses. They
  differ in the first, fourth and fifth of those ways and in no other:
  no text among them is past the size limit or the work it allows.
- What `parse` does to a text before the grammar is one pass over it,
  or a counted amount of work. That was not in the plan, and three of
  T2's own checks broke it as first written. apidef's pattern for an
  empty source takes the square of a run of blank lines, 17 seconds for
  160,000 line breaks, so the test is made in one pass. The alias scan
  takes the square of anchors nested by the thousand, so its repeated
  work is counted, and a text past 32 steps for each byte is refused.
  No document of the corpus takes one step for each byte. A refused
  text is not handed to the grammar, which takes three times a text's
  size in memory before its first rule runs. apidef's check still has
  the pattern on `main`, for OpenAPI and GraphQL sources alike.
- The alias budget is held twice. A scan of the text cannot be made to
  agree with the grammar everywhere: the review of T2 found that a
  `/* */` comment of the base reading can hide an alias chain from the
  scan behind what it takes for a block scalar, and that a tag between
  an anchor and its collection ended the anchor at its line. apidef's
  own guard has both gaps on its `main`, where 322 bytes read into a
  tree of 380,301 characters unrefused. So `parse` also counts each copy
  the grammar makes, from below, and refuses at the one that passes the
  budget: the hidden chain of seven levels in a tenth of a second. The
  scan reads the tag rightly now, which is the one place it parts from
  apidef's.
- A report is read off JSON text by a pass of its own on the fast path,
  so that asking for one never sends to the grammar a text that
  `JSON.parse` reads. The two paths give one report on 1,500 generated
  texts.
- `wellFormed` merges two values only where each is a tree, as every
  value `parse` gives is. The engine's merge follows every path, and
  does not end on a cycle.
- The budget's default costs little where it is used in full: Stripe's
  description, 13.8 MiB, anchored whole and copied nine times, took
  1.4 GB where it takes 1.3 GB by itself.
- The size limit alone did not bound what a text costs, which the plan
  had not seen. The engine keeps about 900 bytes for each rule pass
  until a parse ends. The largest descriptions take a pass for each 8 to
  11 bytes. A text of very many small values takes one or two for each
  byte: a megabyte and a half of one-letter items in a flow list took
  all of a 2.2 GB heap, a tenth of the way to the size limit. So
  `maxBytes` bounds the work as well: the grammar is given a pass for
  each ten bytes of the limit, 1,677,721 by default, and a text that
  takes more is stopped as `openapi_work`. Every dense shape tried at
  the size limit is refused in about four seconds, inside the heap. No
  document of the corpus is stopped by it.
- T2b's fifth item has a lever in this package's own configuration,
  which the plan had put in other repositories. The engine's
  `rule.history` option bounds what a parse keeps of its rules, and
  TypeScript leaves it unbounded by default. With a bound of 3 on this
  package's parser, all 215 fixture rows read the same, and a megabyte
  of dense text takes 140 MB where it takes 1.5 GB, at three to four
  times the time. It is not turned on here: it wants the corpus swept
  under it, and a decision on the time it costs.
- apidef's side grew by a third diff. apidef's check for an empty
  source, its alias limit, its scan and its repair of lone surrogates
  go, and this package's stand in. `validateSource` is no longer called
  for an OpenAPI source. The function stays, because apidef's GraphQL
  reader calls it. Two sources with nothing in them now read `source is
  empty` where they read `must be an object`. The gate passes with the
  three diffs and nothing allowed to fail: 2,477 of 2,478 tests, one
  skipped as on `main`, and all 57 definitions byte-identical.
- W11 and W12 are new (section 2.3). Both are the yaml grammar's, and
  T2b lists them.

**Since acceptance**, while T1 was built:

- The preset is apidef's resolver exactly, by measurement. A new tool,
  `tools/apidef-preset.cjs`, runs both resolvers on one raw tree and
  compares the results as graphs: members, member order, values, and
  which objects are shared. Before T1 it found seventeen kinds of
  difference. Three of them were in real documents: a percent-encoded
  pointer, which apidef does not decode, in 29; W10 in 23; and a member
  of a reference that names nothing in 1. After T1 it finds none in 167
  hand-written shapes, 94,000 generated documents, and every corpus
  document that `parse` reads, which is 8,966 of 8,986.
- The preset's reading of a reference is an option of its own, `refs:
  'pointer'`, since the preset is a set of options that can each be
  turned back. Two details of apidef's resolver that are not readings
  hang on the preset itself: a `__proto__` member beside a `$ref` is left
  out, and `x-ref` takes the place of the `x-ref` of a target resolved
  earlier.
- `cycles: 'keep'` no longer follows a reference inside the fold.
  Every site holds a placeholder until the fold is done, and is then
  settled on the finished tree. Section 3 planned that rebuild for T3,
  on landings; W10 made it necessary now, because the preset keeps
  cycles and W10 is in real documents. Under `cycles: 'keep'` the
  reports are therefore in document order, where they were in the order
  targets were entered. One row of `test/resolve/apidef.tsv` changed its
  report column for that, and no tree changed.
- Outside the preset, `cycles: 'keep'` now says of a reference left as
  written what `cycles: 'cut'` says of it; before, the two disagreed in
  places, and W10 reached both. This was measured on 12,167 documents,
  hand-written and generated to be awkward. Where `cut` cuts nothing,
  which is 4,549 of them, `keep` gives the same graph and the same
  reports. In the rest, of 46,620 references, five that `cut` does not
  cut come out otherwise under `keep`, four of them resolved because the
  reference they pass through is now kept. The default did not move:
  the build before T1 and this one give the same tree and the same
  reports, in the same order, for 6,167 of those documents under five
  sets of options that cut cycles.
- W10 is new (section 2.3). Its repair is `expr`'s (section 7).
- apidef's `main` moved from 3058271 to 3b24341 while T1 was built, and
  its suite grew to 2,478 tests. The gate passes there with nothing
  allowed to fail and apidef's own resolver deleted: 2,477 passing, one
  skipped as on `main`, and apidef's output byte-identical for all 57
  definitions compared, which are apidef's 43, this repository's two,
  and the twelve of G2.
- apidef's side is kept in this repository, as the two diffs of
  `docs/design/apidef-swap/`, until Decision 20 says where it lives in
  apidef. The gate applies them in order.

**Since acceptance**, while T0 was built:

- Section 2.2 counted apidef's test definitions as 47, of which 45 were
  JSON. Four of those files are apidef's own generated output. It holds
  43 definitions: 41 JSON and 2 YAML.
- The ledger gained `test/corpus/accepted.tsv`, so that the rows which
  may stay are data the sweep checks. Section 1 names a third kind of
  row that may stay: the correct refusal of a document that is not a
  description. The corpus has one.
- T0's fourth item says which fixture folders exist and which arrive
  with their first fixture. Nothing was made empty.

**Third revision**, on the maintainer's directions of 12 November:

- The aless goal is set aside until a port exists. The reference map
  that served a viewer becomes an index internal to `resolve`, and the
  viewer check, the sibling roles, the sizes and the reverse look-up are
  gone.
- Nothing is published until T6. The early release is gone, and with
  it the decisions about publishing by hand and about versions before
  1.0.
- apidef is validated from a clone that can be pushed to, linked to
  this checkout, on a branch that merges after the release.
- The claim that reading "is where real documents fail" was checked
  against apidef and corrected. apidef's own reader was run on the same
  documents and its models compared (E11). Section 2.1 now separates
  readings made on purpose from defects, and section 2.2 says what
  apidef does with each.
- Reading work that this package can do alone is T2. Only what needs
  the grammar is T2b.

**Second revision**, after an independent reader was asked to break the
first:

- G2 was stated as fully reachable. Section 1 now says where it stops.
- The map was said to make `cuts` a view of itself. Which edge is cut
  follows the walk, so the fold keeps that.
- The pointer rule was said to keep the preset equal to apidef. The
  shapes in section 3's table show otherwise, so the preset takes
  apidef's reading exactly.
- "The first reference in document order" was circular, since typing
  reveals references. Section 3 defines the rounds.
- The fixture rule would have moved shared rows against this
  repository's own rules. Section 5 keeps them.
- The class counts were summed though they overlap, the memory failure
  was understated, and two refusals called defects are choices.
- Restored from the research: the downstream tools that read apidef's
  definition, `$recursiveRef`, the published 3.1.2 and 3.2.1 texts, the
  alias policy, the loader's hardening, and a recursive alias that
  reads as `null`.
