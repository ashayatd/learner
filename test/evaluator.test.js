import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readConceptPack } from '../src/conceptPack.js'
import { createEvaluator, evaluatePythonMove } from '../src/engine/evaluator.js'
import { operation } from '../src/engine/operations.js'
import { pythonType, sameValue } from '../src/engine/values.js'

function run(expression, input) {
  const result = evaluatePythonMove(expression, input)
  assert.equal(result.ok, true, expression + ' — ' + result.error)
  return result.value
}

function rejects(expression, input, message) {
  const result = evaluatePythonMove(expression, input)
  assert.equal(result.ok, false, expression)
  assert.match(result.error, message)
}

test('every bundled puzzle can be solved by its intended moves', () => {
  const data = JSON.parse(readFileSync(new URL('../src/packs/text-tactics.json', import.meta.url), 'utf8'))
  const { levels, evaluateMove } = readConceptPack(data)
  for (const level of levels) {
    const final = level.snippets.slice(0, level.par).reduce((state, expression) => {
      const result = evaluateMove(expression, state)
      assert.equal(result.ok, true, expression + ' — ' + result.error)
      return result.value
    }, level.input)
    assert.deepEqual(final, level.target, level.title)
  }
})

test('arr works in list expressions and membership checks', () => {
  assert.deepEqual(run('arr[::-1]', [1, 2]), [2, 1])
  assert.equal(run("'retry' in arr", ['init', 'retry']), true)
  assert.equal(run("'retry' not in arr", ['init', 'retry']), false)
  assert.equal(run('[2] in arr', [[1], [2]]), true)
  assert.equal(run('s in ("a", "b")', 'a'), true)
  assert.equal(run('"ar" in s', 'party'), true)
  assert.equal(run('len(arr)', [1, 2]), 2)
  rejects('2 in s', 'party', /^TypeError:/)
})

test('whitespace splitting, delimiters, and quoted arguments follow Python semantics', () => {
  assert.deepEqual(run('s.split()', ' \t\u00a0\n'), [])
  assert.deepEqual(run('s.split(maxsplit=1)', '  a   b \n'), ['a', 'b \n'])
  assert.deepEqual(run('s.split(None, 2)', '  a   b \n'), ['a', 'b'])
  assert.deepEqual(run('s.rsplit(None, 1)', '  a   b \n'), ['  a', 'b'])
  assert.deepEqual(run('s.rsplit("aa", 1)', 'aaa'), ['a', ''])
  assert.deepEqual(run('s.split(",")', ',a,,'), ['', 'a', '', ''])
  assert.deepEqual(run('s.splitlines(keepends=True)', '\r\nx\ry\u2028'), ['\r\n', 'x\r', 'y\u2028'])
  assert.equal(run('s.replace("\\n", "$&", count=1)', 'a\nb\nc'), 'a$&b\nc')
  assert.equal(run('s.replace("", "-")', '😀b'), '-😀-b-')
  assert.equal(run("s.replace('it\\'s', \"it is\")", "it's valid"), 'it is valid')
  assert.equal(run('s.strip("😀#")', '#😀hello😀##'), 'hello')
  assert.equal(run('s.lstrip()', '\u001c a '), 'a ')
  assert.equal(run('s.rstrip()', ' a\u00a0'), ' a')
  assert.equal(run('s.removesuffix("")', 'a'), 'a')
  assert.equal(run('s.startswith(("A", "B"), -2)', '😀B!'), true)
  assert.equal(run('s.endswith("", 2)', 'a'), false)
  assert.equal(run('s.find("B")', '😀B!'), 1)
  assert.equal(run('s.rindex("a")', 'aba'), 2)
  assert.equal(run('s.count("aa")', 'aaaaa'), 2)
})

test('indices, slices, and joins use code points and respect negative bounds', () => {
  assert.equal(run('s[-2]', 'a😀b'), '😀')
  assert.equal(run('s[::-1]', 'a😀b'), 'b😀a')
  assert.equal(run('s[:-1:-1]', 'a😀b'), '')
  assert.equal(run('s[-100:100:2]', 'a😀bc'), 'ab')
  assert.deepEqual(run('s[None:None:-2]', [1, 2, 3, 4]), [4, 2])
  assert.deepEqual(run('s[:]', []), [])
  assert.equal(run('"|".join(s)', 'a😀b'), 'a|😀|b')
  assert.equal(run('"".join(s)', []), '')
  assert.equal(run('s.join(["a", "b"])', '-'), 'a-b')
})

test('list moves preserve the arrays referenced by earlier trace steps', () => {
  const input = Object.freeze(['b', 'a', 'b'])
  assert.deepEqual(run('s.append("c")', input), ['b', 'a', 'b', 'c'])
  assert.deepEqual(run('s.extend("😀!")', input), ['b', 'a', 'b', '😀', '!'])
  assert.deepEqual(run('s.insert(-1, None)', input), ['b', 'a', null, 'b'])
  assert.deepEqual(run('s.remove("b")', input), ['a', 'b'])
  assert.equal(run('s.pop(-2)', input), 'a')
  assert.equal(run('s.pop()', [null]), null)
  assert.deepEqual(run('s.clear()', input), [])
  assert.equal(run('s.index("b", 1)', input), 2)
  assert.equal(run('s.count("b")', input), 2)
  assert.deepEqual(run('s.sort(reverse=True)', input), ['b', 'b', 'a'])
  assert.deepEqual(run('s.reverse()', Object.freeze([1, 2])), [2, 1])
  assert.notEqual(run('s.copy()', input), input)
  assert.match(evaluatePythonMove('s.append("c")', input).note, /returns None/)
  assert.deepEqual(input, ['b', 'a', 'b'])
})

test('fixed-point formatting validates numeric input and rounds like Python', () => {
  assert.equal(run('f"{float(s):.2f}"', '  +8.764_9e-1\n'), '0.88')
  assert.equal(run("f'{float(s):.2f}'", '2.675'), '2.67')
  assert.equal(run('f"{s:.1f}"', -0.25), '-0.2')
  assert.equal(run('f"{float(s):.2f}"', '-0'), '-0.00')
  assert.equal(run('f"{float(s):.2f}"', '1e21'), '1000000000000000000000.00')
  assert.equal(pythonType(run('float(s)', '2')), 'float')
  assert.equal(sameValue(run('float(s)', '2'), 2), true)
  assert.equal(sameValue(true, 1), false)
  rejects('f"{float(s):.2f}"', '0x2', /^ValueError:/)
  rejects('f"{float(s):.2f}"', ['2'], /^TypeError:/)
  rejects('f"{s:.2f}"', '2', /^ValueError:/)
})

test('invalid moves return specific errors and can be retried', () => {
  rejects('', 'a', /^SyntaxError:/)
  rejects('s[5]', 'a', /^IndexError:/)
  rejects('s[1.0]', ['a', 'b'], /^TypeError:/)
  rejects('s[::0]', [], /^ValueError:/)
  rejects('s[0]', true, /^TypeError:/)
  rejects('s.lower()', ['a'], /^AttributeError:/)
  rejects('s.split("")', 'a', /^ValueError:/)
  rejects('s.split(5)', 'a', /^TypeError:/)
  rejects('s.replace("x")', 'a', /^TypeError:/)
  rejects('s.replace("", "", 1, count=2)', 'a', /^TypeError:/)
  rejects('s.startswith("a)', 'a', /^SyntaxError:/)
  rejects('" ".join(s)', ['a', 2], /^TypeError: Sequence item 1/)
  rejects('s.pop()', [], /^IndexError:/)
  rejects('s.remove(3)', [1, 2], /^ValueError:/)
  rejects('s.sort()', ['a', 2], /^TypeError:/)
  rejects('s.strip().lower()', 'a', /^SyntaxError:/)
  rejects('s.constructor()', 'a', /^AttributeError:/)
  assert.equal(run('s.upper()', 'a'), 'A')
})

test('packs can add trusted JavaScript handlers without editing the parser', () => {
  const evaluate = createEvaluator({
    extraMethods: { str: { duplicate: operation(0, 0, (text) => text.repeat(2)) } },
  })
  assert.equal(evaluate('s.duplicate()', 'abc').value, 'abcabc')
  assert.equal(evaluate('s.lower()', 'ABC').value, 'abc')
  rejects('s.duplicate()', 'abc', /^AttributeError:/)
})
