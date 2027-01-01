# Divergences

TypeScript in [`ts/`](ts/) is canonical; the Go port in [`go/`](go/) and
the Rust port in [`rs/`](rs/) track it. This file records where a runtime
produces a **different result for the same input** in this package, and
why that difference is allowed to stand.

## Where these are pinned

Each entry is measured through all three runtimes, not inferred from
the source, and each runtime's side is pinned in that runtime's own
suite: a shared fixture row pins the value TypeScript and Rust give, and
`goDivergent` in `go/parity_test.go` holds Go to its own value for the
same row. A pin fails when its runtime starts to give the fixture's
value, so a repair upstream forces the entry's deletion here, with its
pin, in the same change.

## JSON with a comment on a line of its own

`{`, then `// c`, then `"a": 1`, then `}`, a line each; and a list with
`/* c */` on a line of its own before its first item. Both are rows of
`raw-json.tsv`, under the default reader, which reads JSON with
comments. The fast path refuses a text with a comment in it, so the
grammar decides.

| Runtime | The map | The list |
|---|---|---|
| TypeScript | `{"// c \"a\"": 1}` | `{"a": ["/* c */ 1", 2]}` |
| Rust | `{"// c \"a\"": 1}` | `{"a": ["/* c */ 1", 2]}` |
| Go | `{"a": 1}` | `{"a": [1, 2]}` |

Go is right. A comment after a comma or after a collection's end, on
that line, is passed over in all three, and one directly after a number
is part of a plain scalar in all three: the rows before these hold
both. One on a line of its own inside a map or a list is text in
TypeScript and Rust, and joins what follows it. Nothing is refused, so
a description written that way is read with its comments in its member
names: with one before `"openapi"`, the member is `// c "openapi"` and
`version` gives `unknown`. Under `strict` a comment is `unexpected` in
all three.

The yaml matcher steps over the line break inside a flow collection and
declines. The TypeScript engine then asks only the matchers it lists
for the character the fetch began on, the line break, and the comment
matcher is not among them: the text matcher takes the comment with what
follows it. The Rust engine does as TypeScript does, on purpose. Go's
tries every matcher. With the engine's table of matchers taken away
from a parser this package made, TypeScript gives Go's two values.

**Repair: the engine** (tabnas/parser). Its own `DIVERGENCE.md` has the
split as "The matchers tried after a custom matcher steps over a
Latin-1 character", measured there with a test matcher, and deferred
for a ruling on which implementation moves. These rows are what it does
to a document. Measured on parser 0.12.22 with yaml 0.5.35, in all
three, and before that on parser 0.12.21 in TypeScript and Rust and
0.12.20 in Go, with yaml 0.5.34, which gave the same six values. Pinned:
the two rows (TypeScript, Rust), `goDivergent` (Go).

## Values the fixtures cannot carry

These are measured, and asserted in each runtime's package tests, since
the fixtures' JSON round trip cannot hold them:

- A lone surrogate escape, `"\ud800"`: TypeScript keeps the lone
  surrogate; Go and Rust give U+FFFD, on both paths and under strict,
  since neither runtime's strings can hold one. The engine's own
  divergence record covers it.
- `1e400` under strict: TypeScript and Rust give an infinity; Go's strict
  json grammar refuses it as `unexpected`, deliberately, as the json
  repository records. Without strict, all three give an infinity on both
  paths.
- Member order: TypeScript enumerates integer-like member names first,
  as every JavaScript object does; Go and Rust keep document order. The
  fixtures compare without order.
- Nesting 128 levels deep or more: Rust refuses it as `cancel`, on every
  path, by the depth guard its grammars carry (and `serde_json`'s own
  limit of 128 sends the fast path to the grammar); TypeScript reads it.
  Up to 127 levels all three read it.

## Informative error fields

The code, row and column agree in all three runtimes on every error the
fixtures and the package tests raise, and so do the message and hint.
Fields the diagnostics schema calls informative differ for an error the
plugin raises in the middle of a parse: TypeScript's `ruleStack` repeats
the failing rule and reports the state after the pass (`pair~c`), where
Rust reports it during the pass (`pair~o`), each following its engine's
convention for errors from these callbacks. The offset `pos` of an error
placed at a `---` marker differs in Go, since its yaml grammar places
that token differently. A member name cut inside a character outside the
Basic Multilingual Plane keeps half of it in TypeScript and stops before
it in Go and Rust. Refusing an instance without the plugin is a plain
error in TypeScript and Go and an error coded `internal` in Rust, whose
error type requires a code.

## What reaches this package from below

The base grammars record their own divergences in their own
repositories: [parser](https://github.com/tabnas/parser),
[json](https://github.com/tabnas/json),
[jsonic](https://github.com/tabnas/jsonic) and
[yaml](https://github.com/tabnas/yaml). Each reaches this package
unchanged wherever a description can contain the input that triggers it,
deep nesting and unpaired surrogate escapes among them.

Phase 1 of the plan measures which of those a description can meet,
through all three runtimes, and records each one found here: with its
measurement, the repository that owns the repair, and the test that pins
this package's side of it.

## Recording one

A divergence found in this package goes here in the same change that
finds it, measured through all three runtimes, never inferred from
reading the source. Where it can be written as an input and one value
per runtime, it also gets a row in an executable register under
`test/spec/` that asserts every runtime's column, so a repair fails as
loudly as a regression and forces the row's deletion. Repairing one means
deleting its entry and its test in the same change.
