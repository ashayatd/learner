import assert from 'node:assert/strict'
import test from 'node:test'
import { describeMismatch } from '../src/levelSubmission.js'

test('submission feedback points to the first differing character', () => {
  assert.equal(
    describeMismatch('Summarize {LangChain} for {beginners}', 'Summarize LangChain for beginners'),
    'At character 11, the target expects "L" and your value has "{".',
  )
  assert.match(describeMismatch('🍐', '🍐!'), /character 2.*"!" .*end of the text/)
  assert.match(describeMismatch('🍐!', '🍐'), /character 2.*end of the text.*"!"/)
})

test('submission feedback distinguishes types, list values, and list lengths', () => {
  assert.match(describeMismatch('pear', ['pear']), /is str.*expects list/)
  assert.match(describeMismatch([['pear'], true], [['pear'], 1]), /Item 2 differs/)
  assert.match(describeMismatch(['pear', 'lime'], ['pear']), /2 items.*1/)
})
