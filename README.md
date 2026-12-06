# PyBasic Tactics

A Vite + React game for practicing Python string and list transformations. It opens with the nine-level List Tactics pack.

## Run locally

Use Node.js 20.19+ or 22.12+ on a supported release line. [Vite requirements](https://vite.dev/guide/)

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Run `npm test` for the pack and evaluator checks or `npm run build` to create the production bundle.

## Add a concept pack

1. Open **Paste JSON** and enter your topics and level count.
2. Select **Copy Prompt** and paste it into your AI chat. The app fills in `propmt.txt` with your topics and the supported moves.
3. Paste the AI response into **AI JSON response**, select **Validate JSON**, then **Load Pack**. Validation reports JSON and pack errors and runs any supplied solution moves against the target.

Pasted packs are available until you reload the page. To bundle a pack with the app, place it in `src/packs/`. Vite discovers JSON files there automatically.

```json
{
  "title": "List Practice",
  "concepts": [
    {
      "syntax": "s[::-1]",
      "insert": "s[::-1]",
      "returns": "list",
      "usedFor": "Reads the list from last item to first.",
      "before": ["red", "blue"],
      "after": ["blue", "red"]
    }
  ],
  "levels": [
    {
      "title": "Reverse the colors",
      "description": "Put blue before red.",
      "input": ["red", "blue"],
      "target": ["blue", "red"],
      "par": 1,
      "snippets": ["s[::-1]"]
    }
  ]
}
```

A pack needs `concepts` and `levels` arrays. Levels appear in file order and require `input` and `target`. The game infers value types. Each concept needs `syntax` or `insert`. Supply `insert` when the displayed syntax contains placeholders. Examples can use `before` and `after` directly or inside an `example` object. A text `example` is also supported.

**Concepts for this level** teaches the operations used by the solution with separate examples and editable syntax. **Concept Reference** shows the pack's authored material. **Show Hint** explains the next operation when the current value matches the solution path, and **Reveal Exact Move** shows its expression on demand.

Use **Run Move** to apply each transformation and **Submit Level** to check your final value. A matching submission records the clear, opens the results screen, and unlocks the next level.

## Evaluator

Each move uses the current value `s` or `arr` in one supported call, index, slice, membership check, or fixed-point format. The target compares values structurally and distinguishes booleans from numbers.

| Form | Supported operations |
| --- | --- |
| String methods | `strip`, `lstrip`, `rstrip`, `lower`, `upper`, `capitalize`, `startswith`, `endswith`, `removeprefix`, `removesuffix`, `replace`, `split`, `rsplit`, `splitlines`, `join`, `find`, `rfind`, `index`, `rindex`, `count` |
| List methods | `append`, `extend`, `insert`, `remove`, `pop`, `clear`, `index`, `count`, `sort`, `reverse`, `copy` |
| Other forms | `s[index]`, `s[start:stop:step]`, `value in arr`, `value not in arr`, `len(s)`, `str(s)`, `list(s)`, `float(s)`, `sorted(s)`, `f"{float(s):.2f}"` |

The game shows the updated list for in-place methods that return `None` in Python. List Tactics and other packs using `arr` also continue with the remaining list after `pop()`. Packs using `s` continue with the returned item. A pack can set `"popResult": "list"` or `"popResult": "item"` to choose either behavior explicitly. Sorting supports `reverse=True` and the default sort key. [Python list methods](https://docs.python.org/3/tutorial/datastructures.html#more-on-lists)

To add an operation, register a JavaScript handler in `src/engine/operations.js` or pass it through `createEvaluator({ extraMethods, extraFunctions })` in `src/engine/evaluator.js`. The `operation(min, max, run, options)` helper defines argument counts and optional keywords. Method handlers receive the current value first. Return a fresh value for list mutations so that Undo and every earlier trace step keep their original values. JSON files describe the game content and use the operations registered in the app.
