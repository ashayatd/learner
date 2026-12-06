import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readConceptPack, validatePackResponse } from '../src/conceptPack.js'
import { fillPackPrompt } from '../src/packPrompt.js'

test('loads packs with variable level counts and no IDs or metadata', () => {
  for (const count of [0, 5, 15, 24]) {
    const pack = readConceptPack({
      concepts: [{ syntax: '.reverse()', example: { before: [1, 2], after: [2, 1] } }],
      levels: Array.from({ length: count }, () => ({ input: [1, 2], target: [2, 1] })),
    }, 'Pack')
    assert.equal(pack.title, 'Pack')
    assert.equal(pack.levels.length, count)
    assert.equal(pack.concepts[0].insert, 's.reverse()')
    assert.deepEqual(pack.concepts[0].after, [2, 1])
    if (count) assert.equal(pack.levels.at(-1).title, 'Level ' + count)
  }
})

test('reports invalid packs without rejecting false, null, or empty values', () => {
  assert.throws(() => readConceptPack({ concepts: [] }), /needs a concepts array and a levels array/)
  assert.throws(() => readConceptPack({ concepts: [null], levels: [] }), /Concept 1/)
  assert.throws(() => readConceptPack({ concepts: [], levels: [{ input: 0 }] }), /Level 1/)
  const { levels } = readConceptPack({
    concepts: [],
    levels: [{ input: '', target: false }, { input: null, target: [] }],
  })
  assert.equal(levels[0].target, false)
  assert.equal(levels[1].input, null)
})

test('the supplied AI response validates as raw JSON and in a Markdown fence', () => {
  const source = readFileSync(new URL('../src/packs/text-tactics.json', import.meta.url), 'utf8')
  for (const response of [source, '\x60\x60\x60json\n' + source + '\n\x60\x60\x60']) {
    const result = validatePackResponse(response)
    assert.deepEqual(result.errors, [])
    assert.equal(result.checkedLevels, 9)
    assert.equal(result.pack.stateVariable, 'arr')
    const input = Object.freeze(['init', 'retry', 'noise'])
    const popped = result.pack.evaluateMove('arr.pop()', input)
    assert.deepEqual(popped.value, ['init', 'retry'])
    assert.match(popped.note, /remaining list/)
    assert.deepEqual(input, ['init', 'retry', 'noise'])
  }
})

test('response validation preserves repeated moves and reports incorrect solutions', () => {
  const level = { input: [], target: [1, 1], targetType: 'list[number]', par: 2, snippets: ['s.append(1)', 's.append(1)'] }
  const validate = (override) => validatePackResponse(JSON.stringify({
    concepts: [{ insert: 's.append(1)' }],
    levels: [{ ...level, ...override }],
  }))
  assert.equal(validate().checkedLevels, 1)
  assert.match(validate({ par: 3 }).errors.join('\n'), /par is 3/)
  assert.match(validate({ snippets: ['s.append(1)', 's.lower()'] }).errors[0], /move 2.*AttributeError/)
  assert.match(validate({ target: [1, 2] }).errors[0], /snippets produce \[1, 1\]/)
  assert.match(validate({ target: [1] }).errors[0], /reached before move 2/)
  assert.match(validate({ targetType: 'list[str]' }).errors[0], /targetType/)
  assert.match(validatePackResponse('not JSON').errors[0], /Invalid JSON/)
})

test('the copied prompt includes topics and the level count from the app', () => {
  const template = readFileSync(new URL('../propmt.txt', import.meta.url), 'utf8')
  const topics = 'Python text $& chunks\nList membership'
  const prompt = fillPackPrompt(template, topics, 15)
  assert.ok(prompt.includes(topics))
  assert.ok(prompt.includes('Generate 15 progressive levels'))
  assert.ok(prompt.includes('Exact JSON Schema to Follow'))
  assert.ok(prompt.includes('in and not in'))
  assert.ok(!prompt.includes('<PASTE YOUR TOPIC'))
})
