# Keyof and key constraints

Study keyof and key constraints in the context of Advanced TypeScript Types. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

## The `keyof` type operator

The `keyof` operator takes an object type and produces a union of its property keys, which can include string, number and symbol keys.
The following type `P` is the same type as `type P = "x" | "y"`:

```ts
type Point = { x: number; y: number };
type P = keyof Point;
//   ^?
```

If the type has a `string` or `number` index signature, `keyof` will return those types instead:

```ts
type Arrayish = { [n: number]: unknown };
type A = keyof Arrayish;
//   ^?

type Mapish = { [k: string]: boolean };
type M = keyof Mapish;
//   ^?
```

Note that in this example, `M` is `string | number` -- this is because numeric object keys are coerced to strings (symbol keys remain symbols), so `obj[0]` is always the same as `obj["0"]`.

`keyof` types become especially useful when combined with mapped types, which we'll learn more about later.



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [TypeScript Handbook: Keyof Type Operator](https://raw.githubusercontent.com/microsoft/TypeScript-Website/bfee36f956e2f15cc48b5a10516dfd857a1607ba/packages/documentation/copy/en/handbook-v2/Type%20Manipulation/Keyof%20Type%20Operator.md), source lines 7–33, revision `bfee36f956e2f15cc48b5a10516dfd857a1607ba`. Microsoft and contributors, TypeScript Handbook, CC BY 4.0; code under MIT. [Documentation license: CC-BY-4.0](https://github.com/microsoft/TypeScript-Website/blob/bfee36f956e2f15cc48b5a10516dfd857a1607ba/LICENSE). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.


[MIT code license](https://github.com/chi-thanh-nguyen/codemastery/blob/9a53c9e08db7f70f533d9fffb6b3b96de20d9ac7/sample-data/materials/expanded-v1/licenses/TypeScript-MIT-code.txt).

Targeted errata (5 December 2026): Include symbol keys in keyof. Qualify key coercion without erasing symbol keys. Repair TypeScript website links, literal Markdown code/operators and separate MIT code-license access; restore comparison examples where applicable. Pinned source bytes and original attribution are retained.
