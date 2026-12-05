# Conformance

What `@tabnas/openapi` has been measured against, and what the
measurements say. It is the TypeScript package that is measured. The
figures under [The figures](#the-figures) are written by
`node tools/corpus/statement.cjs --write` from the records in
[`test/corpus/`](../test/corpus/), and `ts/test/conformance.test.ts`
fails when this page and those records part. Three measurements keep
no record, and the [last section](#what-is-measured-with-no-record)
has them, each with its date.

## What is claimed

1. **Every description of the corpus is read**, under
   `reading: 'spec'`, to the tree that a reference YAML parser gives.
   Where the two trees differ, or a document is refused, the ledger has
   a row, and each row is one of three kinds: the reference parser is
   the one in error, the reading is one the maintainer has decided, or
   the document is no description and the refusal is right.
   [`test/corpus/accepted.tsv`](../test/corpus/accepted.tsv) gives
   each such row its reason. A row with no reason is open, and there
   is none.
2. **Every reference is resolved to what the specification says it
   names, or is reported with a reason.** No reference is reported as
   resolved while its place still holds the map as written.
3. **A description in several documents resolves**, from its own files
   through a loader, with no reference left to a document that is on
   disk. Written as one document, it resolves to what its documents
   resolve to.
4. **A text built to exhaust the reader ends in a refusal with a
   code**, and so does a description built to exhaust the resolver.
   That is held by `ts/test/hostile.test.ts`, by the cases of
   [`test/long/`](../test/long/) and by the bounds that each function
   states, and has no figure here.
5. **`compat: 'apidef'` gives what the resolver of `@voxgig/apidef`
   gives**, on every document compared. That comparison keeps no
   record here, and is in the last section.

The base reading is not measured against a YAML parser. It reads more
than YAML on purpose: `yes`, `no`, `on` and `off` as Booleans, `//` and
`/*` as comments, and `_` inside a number. Its ledger is kept so that
a change to it shows, and its rows are those readings.

## What is not claimed

Validating a description against the OpenAPI schema, validating an
instance against a schema, generating code, making an HTTP request,
and evaluating `$dynamicRef` are no part of this package. A document
that is not valid by the OpenAPI schema is read and resolved all the
same, and nothing here says how many of the corpus's documents are
valid.

A bundle of documents of more than one version of OpenAPI is held to
meaning what its documents mean only where it can. The bundle is one
document, read by one version, and a part that the two versions read
as different things is listed in its `left` report and not compared.
The [reference](../ts/doc/reference.md#what-a-bundle-does-not-keep)
says what is not kept.

The corpus is what its sources publish, and it has little of some
things the specification allows. The figures say how many of its
descriptions are of 3.1 and of 3.2, and which features of YAML its
documents use: some they do not use at all. What the corpus lacks is
held by fixtures written from the specification's text, and by sets of
documents that five generators write.

## The figures

<!-- figures: written by tools/corpus/statement.cjs, never by hand -->

### The corpus

| Source | Commit | Documents | Descriptions |
|---|---:|---:|---:|
| `APIs-guru/openapi-directory`, as `apis-guru` | `f04b8d0bcd39` | 4,138 | 4,138 |
| `OAI/OpenAPI-Specification`, as `oai-tests-3.1` | `ef5916de74d7` | 46 | 46 |
| `OAI/OpenAPI-Specification`, as `oai-tests-3.2` | `f28506252b57` | 67 | 66 |
| `OAI/OpenAPI-Specification`, as `oai-tests-3.3` | `dec011bd0047` | 71 | 0 |
| `OAI/OpenAPI-Specification`, as `oai-archive-3.0` | `4f86429f134f` | 6 | 6 |
| `OAI/learn.openapis.org`, as `oai-learn` | `5f26927b00d5` | 46 | 38 |
| `digitalocean/openapi`, as `digitalocean` | `02ce3c5265c0` | 3,636 | 1 |
| `Redocly/openapi-starter`, as `redocly-starter` | `9cf62a576cac` | 40 | 1 |
| `github/rest-api-description`, as `github` | `e4d3628fe92e` | 3 | 3 |
| `stripe/openapi`, as `stripe` | `6763e1a3f199` | 2 | 2 |
| `Azure/azure-rest-api-specs`, as `azure` | `b9a9f66a6092` | 929 | 879 |
| `github/rest-api-description`, as `github-json` | `df36add4edae` | 1 | 1 |
| `stripe/openapi`, as `stripe-json` | `6763e1a3f199` | 1 | 1 |

8,986 documents, of which 5,182 are descriptions: a document
whose root declares a version. The other 3,804 are the parts of descriptions in
several documents, and test documents that are not descriptions.

| Version declared | YAML | JSON |
|---|---:|---:|
| 2.0 | 2,176 | 883 |
| 3.0 | 1,879 | 8 |
| 3.1 | 158 | 4 |
| 3.2 | 70 | 4 |
| none: the root is no map | 1 | 0 |
| none | 3,795 | 8 |

Of the 8,079 YAML documents, the count that use each feature of YAML:

| Feature | Documents |
|---|---:|
| a block scalar | 3,788 |
| a flow collection | 3,544 |
| an anchor | 70 |
| an alias | 58 |
| a document start marker | 19 |
| a merge key | 0 |
| a tag | 0 |
| a directive | 0 |
| a key that is no string | 0 |
| a complex key | 0 |
| more than one document in the text | 0 |

### Reading

|  | `reading: 'spec'` | the base reading |
|---|---:|---:|
| Documents read | 8,985 of 8,986 | 8,973 of 8,986 |
| Descriptions read | 5,182 of 5,182 | 5,170 of 5,182 |
| Refused | 1 `openapi_root` | 1 `openapi_root`, 1 `unexpected`, 11 `unterminated_comment` |
| Ended without an error or a tree | 0 | 0 |
| Trees compared with the reference parser | 8,985 | 8,973 |
| Trees that differ | 2 | 222 |
| Ledger rows | 3 | 235 |
| Accepted, each with its reason | 3 | 3 |
| Open | 0 | 232 |

The reference parser is `yaml` 2.9.1, read under the core schema of YAML 1.2.
Of the 907 JSON documents, the grammar gives the tree that `JSON.parse` gives for
907, differs on 0 and refuses 0. Under `strict`, 899 are accepted,
and 8 are refused for declaring no version this package reads.

The rows of the ledger under `reading: 'spec'`, with the reason each is accepted:

- `apis-guru`, `APIs/amazonaws.com/kafka/2018-11-14/openapi.yaml`: differs, `value:string:BLOCK_LITERAL:|N-=624`. The reference parser is in error: in a literal block scalar with an explicit indentation indicator (|2-) it drops a whitespace-only line indented past the content indentation, which YAML 1.2.2 section 8.1.1.1 makes content; with those lines removed from both readings every differing value is equal.
- `apis-guru`, `APIs/azure.com/recoveryservicessiterecovery-service/2018-07-10/swagger.yaml`: differs, `value:string:BLOCK_LITERAL:|N-=2`. The reference parser is in error: in a literal block scalar with an explicit indentation indicator (|2-) it drops a whitespace-only line indented past the content indentation, which YAML 1.2.2 section 8.1.1.1 makes content; with those lines removed from both readings every differing value is equal.
- `oai-tests-3.3`, `tests/schema/minimal-objects.yaml`: refused, `openapi_root`. The root is a YAML list of 28 test objects, not a description, so refusing it with openapi_root is correct.

The rows of the ledger under the base reading, by what each row says:

| Outcome and class | Documents |
|---|---:|
| `differs type:string->boolean:yaml11-bool-word:PLAIN` | 145 |
| `differs type:string->null:comment-syntax:PLAIN` | 26 |
| `differs type:string->number:underscore:PLAIN` | 25 |
| `differs type:string->boolean:yaml11-bool-word:PLAIN; type:string->number:underscore:PLAIN` | 18 |
| `refused unterminated_comment` | 11 |
| `differs type:string->boolean:yaml11-bool-word:PLAIN; type:string->null:comment-syntax:PLAIN` | 4 |
| `differs value:string:BLOCK_LITERAL:\|N-` | 2 |
| `differs type:string->boolean:yaml11-bool-word:PLAIN; type:string->null:comment-syntax:PLAIN; type:string->number:underscore:PLAIN` | 1 |
| `differs type:string->null:comment-syntax:PLAIN; type:string->number:underscore:PLAIN` | 1 |
| `refused openapi_root` | 1 |
| `refused unexpected` | 1 |

### Resolving

Under `reading: 'spec'`, each of the 5,182 descriptions is resolved by itself, with the default
options and no other document given. None threw. They hold 1,302,785 references:

| References | Count |
|---|---:|
| Resolved | 1,271,063 |
| Cut, where a cycle closes | 2,123 |
| Left as written, `external` | 29,595 |
| Left as written, `not-found` | 4 |
| Reported resolved and holding the map as written | 0 |

The 29,595 external references name documents that this run did not give, in 789
descriptions. The run below gives them. 603 descriptions have a cycle. 53,741 maps with a
`$ref` member are data where they are, an example or an extension, and are left alone.

What the descriptions name without a reference, by kind of name:

| Kind | Names | Found nothing |
|---|---:|---:|
| `defaultMapping` | 1 | 1 |
| `expression` | 11 | 3 |
| `implicitMapping` | 11,072 | 0 |
| `linkParameter` | 83 | 4 |
| `mapping` | 7,810 | 47 |
| `operationId` | 80 | 11 |
| `operationRef` | 19 | 19 |
| `pathClash` | 135 | 0 |
| `pathParameter` | 297,777 | 11,550 |
| `securityScheme` | 65,577 | 1 |
| `serverVariable` | 1,850 | 0 |
| `tag` | 152,713 | 58,701 |
| `tagParent` | 197 | 0 |
| `template` | 2 | 2 |

The operation view gives 180,252 operations: 105 by callback, 179,485 by path, 662 by webhook.
7,268 lack a parameter that is in a document this run did not give. The `ignored` report
lists 3,754 headers that the specification says to ignore, in 118 descriptions.

### Several documents

| Source | Descriptions | In several documents | Documents loaded | References | Resolved | Cut | Left as written |
|---|---:|---:|---:|---:|---:|---:|---:|
| `azure` | 885 | 585 | 1,409 | 118,246 | 117,850 | 396 | 0 |
| `redocly-starter` | 1 | 1 | 39 | 110 | 110 | 0 | 0 |
| `oai-learn` | 38 | 2 | 8 | 201 | 201 | 0 | 0 |
| `digitalocean`, under `slots: 'all'` | 1 | 1 | 3,622 | 14,456 | 14,442 | 14 | 0 |

925 descriptions, each resolved from its own file with `resolveAll` and the file
loader. 0 threw, and 0 left a reference to a document that is on disk.

| Source | Bundles that agree | That differ | Targets among the components | In the place of a reference | Left |
|---|---:|---:|---:|---:|---:|
| `azure` | 885 | 0 | 6,224 | 0 | 0 |
| `redocly-starter` | 1 | 0 | 39 | 0 | 0 |
| `oai-learn` | 38 | 0 | 10 | 0 | 0 |
| `digitalocean` | 1 | 0 | 2,218 | 2,551 | 0 |

Each description is then written as one document with `bundleAll`. A bundle agrees when it
resolves to what its documents resolve to: 925 of 925 do.

### What the figures were measured on

`@tabnas/openapi` 0.1.0 on Node.js 24, with `@tabnas/expr` 0.6.4, `@tabnas/json` 0.5.20, `@tabnas/jsonic` 0.7.12, `@tabnas/parser` 0.12.21, `@tabnas/yaml` 0.5.34.

<!-- /figures -->

## How the figures are made

`node tools/corpus/sweep.cjs` reads every document of the corpus with
the build in `ts/dist`, compares each tree with the reference parser's,
resolves every description, and holds what it finds to the ledger and
the baseline in `test/corpus/`. It ends with 0 only when nothing has
moved. `--reading spec` does the same under the specification's
reading, against a ledger and a baseline of its own.
`node tools/corpus/documents.cjs` resolves each description of four
sources from its own file, writes each as one document, and holds that
to `test/corpus/documents.json`. Each is run by hand, since each needs
the corpus, which is fetched and not committed.
[`tools/corpus/README.md`](../tools/corpus/README.md) says how.

A figure moves only on purpose. A sweep that finds a difference fails,
and `--write` accepts a change that was meant, which changes the
records in a commit that says why.

## What is measured with no record

Three measurements keep no record in this repository. Two need a
checkout of `@voxgig/apidef`, and the third runs for longer than a
suite may. Their figures are typed here by hand, from what each run
printed, and nothing holds them to this page, so each is given with
its date. All three were last run on 26 November 2026, with the
packages named above.

- **The preset comparison** is behind claim 5.
  `node tools/apidef-preset.cjs` runs `resolve` under
  `compat: 'apidef'` and the resolver inside `@voxgig/apidef`, as
  apidef built it at its commit `0f41ce1`, on one raw tree for each
  document. It compares the two results as graphs: the members, their
  order, the values, and which objects are shared. It compared 15,193
  documents and found no difference: 167 shapes written by hand, 6,000
  documents from a seeded generator, 8,973 documents of the corpus,
  and the 53 rows of the two fixtures that hold apidef's reading of a
  reference. The 13 documents that the base reading refuses reach
  neither resolver.
- **The apidef gate.** `node tools/apidef-gate.cjs` runs apidef's own
  TypeScript suite on this build, at apidef's commit `9549a6c`, where
  apidef reads a description through this package. Of 2,735 tests,
  2,734 pass and one is skipped, as it is at `259e4c3`, the commit of
  apidef's `main` that has its own parsing still. The gate also
  compares what the two commits make of 120 descriptions, and all 120
  results are the same, byte for byte.
- **The generated sets** are behind claim 3, beside the corpus. Five
  generators write sets of documents in shapes the corpus has few of:
  a pointer that is read on through a reference, two schemas with one
  identifier, a reference that lands on plain JSON, documents of two
  versions that read a place differently, and schemas of several
  dialects. Each set is resolved and written as one document, and the
  bundle is held to resolving to what its documents resolve to, with
  what it lists in `left`. The suite holds 4,300 sets on every run.
  Run for longer, under seeds that no build had run, the generators
  wrote 1,000,000 sets, 100,000 each way for each generator. The first
  four failed none, and the fifth 9, about one set in 22,000 of its
  own. The build from before the repair for documents of two versions
  fails each of the 9 too, on its own check. An earlier run of as
  many, under other seeds, found one set more of the third generator,
  which stands: a member beside a reference in data that the bundle
  does not have, where the reference's target is written in its place
  and is itself a reference that is left. That build writes the same
  bundle, and its check, which does not hold what is beside a
  reference that is left, passes it. A part that the two versions
  read differently is listed as a `type` row, not compared, and a
  quarter to a third of the sets of documents of two versions list
  one. One `type` row excuses one part: the members of
  that part, where it is and at each place that a reference landing on
  it or inside it puts it. It does not excuse what a reference inside
  the part names, which is compared where it is, nor the fields that a
  reference reading the part lays over it. `tools/corpus/bundle-mutate.cjs`
  measures how much of a bundle the check sees, by changing one map of
  each bundle that passes, and says of each change the check passes
  where it is. Of 11,917 such changes, in 1,500 sets of each generator
  each way, the check fails 11,197. It passes 347 that the bundle's
  meaning does not see, since the bundle resolves to the same tree; 134
  inside a part listed as `type`; 219 in content the bundle brings
  that the comparison does not come to, which is content that only a
  mapping value or another locator names, content reached only through
  a listed part, and content beside a reference that is left; and 20
  elsewhere. The build from before the repair for documents of two
  versions, measured the same way, fails 10,312 of 11,448 and passes
  419 elsewhere: what the check does not compare is older than the
  repair, and the check now sees more of a bundle than it did.
- **A locator that only its own version reads.** A `defaultMapping`
  or an `operationRef` of a document whose version reads it, in a
  bundle whose version does not, is written as a URI reference that
  names what it named and listed with a `version` row. Its text is
  held to naming what the documents found, and what it names is not
  typed by it in the bundle. That is so where the bundle's version
  reads the object that holds it. Where it has no such object, a Link
  in a description of 2.0, the object is listed as `type`, and the
  text stands as written.
- **A set of one version** is bundled as it was before the repair for
  documents of two versions, but for one repair: a reference in a
  schema resource of the description that names the description by
  its URI stands as written, and is read under the description's URI
  as it was in the documents. Of 17,461 sets of one version from three
  generators, 120 moved, each by that repair alone.
