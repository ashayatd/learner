import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluatePythonMove } from '../src/engine/evaluator.js'
import { levelHelp, solutionPath } from '../src/levelHelp.js'

test('level concepts explain slicing with separate example data and an editable template', () => {
  const input = ['name', 'Ada', 'role', 'admin', 'team', 'core']
  const expression = 'arr[::2]'
  const path = solutionPath({
    input, target: ['name', 'role', 'team'], snippets: [expression],
  }, evaluatePythonMove)
  const { next, concepts } = levelHelp(path, input, 0, 'arr')

  assert.equal(next.expression, expression)
  assert.equal(concepts.length, 1)
  assert.equal(concepts[0].insert, 'arr[start:stop:step]')
  assert.match(concepts[0].usedFor, /step is the gap/)
  assert.match(concepts[0].example, /\[1::3\] → \[20, 50\]/)
  assert.equal(JSON.stringify(concepts).includes(expression), false)
})

test('exact next moves follow the current value even after a different route', () => {
  const input = '  PEAR|LIME  '
  const path = solutionPath({
    input, target: ['pear', 'lime'], snippets: ['s.strip()', 's.lower()', 's.split("|")'],
  }, evaluatePythonMove)
  const laterState = 'pear|lime'

  assert.equal(levelHelp(path, laterState, 1, 's').next.expression, 's.split("|")')
  const offPath = levelHelp(path, 'PLUM', 1, 's')
  assert.equal(offPath.next, undefined)
  assert.ok(offPath.concepts.some(({ operation }) => operation === 'str.split'))
})

test('an exact move comes from a solution that reaches the target', () => {
  const input = ['plum', 'pear']
  const level = { input, target: 'pear', snippets: ['s[1]', 's.lower()'] }
  assert.equal(solutionPath(level, evaluatePythonMove).length, 1)
  assert.deepEqual(solutionPath({ ...level, target: 'plum' }, evaluatePythonMove), [])
})
