import { formatFixed, functions, methods, toFloat } from './operations.js'
import { parseMove } from './parser.js'
import { asInteger, asString, clampIndex, fail, itemIndex, PythonError, pythonType, sameValue, sequence, Tuple } from './values.js'

const fixedFormat = /^[fF](["'])\{[ \t]*(float[ \t]*\([ \t]*(?:s|arr)[ \t]*\)|s|arr)[ \t]*:\.(\d+)f\}\1$/

function contains(container, item) {
  if (typeof container === 'string') return container.includes(asString(item, 'Membership operand'))
  if (pythonType(container) === 'dict') return typeof item === 'string' && Object.hasOwn(container, item)
  return sequence(container, 'is not iterable').some((value) => sameValue(value, item, true))
}

function subscript(move, state) {
  const type = pythonType(state)
  const items = sequence(state, 'is not subscriptable')
  if (move.kind === 'index') return items[itemIndex(move.index, items.length, type)]

  const step = move.step === null ? 1 : asInteger(move.step)
  if (step === 0) fail('ValueError', 'Slice step cannot be zero.')
  const backwards = step < 0
  const minimum = backwards ? -1 : 0
  const maximum = backwards ? items.length - 1 : items.length
  const start = move.start === null
    ? (backwards ? maximum : minimum)
    : clampIndex(asInteger(move.start), items.length, minimum, maximum)
  const stop = move.stop === null
    ? (backwards ? minimum : maximum)
    : clampIndex(asInteger(move.stop), items.length, minimum, maximum)
  const result = []
  for (let index = start; backwards ? index > stop : index < stop; index += step) {
    result.push(items[index])
  }
  if (type === 'str') return result.join('')
  if (type === 'tuple') return new Tuple(result)
  return result
}

function invoke(move, spec) {
  const name = move.name + '()'
  const args = [...move.positional]
  const positionalLimit = spec.positionalLimit ?? spec.max
  if (args.length > positionalLimit) {
    fail('TypeError', name + ' takes at most ' + positionalLimit + ' positional argument(s), got ' + args.length + '.')
  }
  for (const [keyword, value] of Object.entries(move.keywords)) {
    if (!spec.keywords || !Object.hasOwn(spec.keywords, keyword)) {
      fail('TypeError', name + " got an unexpected keyword argument '" + keyword + "'.")
    }
    const index = spec.keywords[keyword]
    if (index in args) fail('TypeError', name + " got multiple values for '" + keyword + "'.")
    args[index] = value
  }
  for (let index = 0; index < spec.min; index++) {
    if (!(index in args)) fail('TypeError', name + ' needs at least ' + spec.min + ' argument(s).')
  }
  return move.kind === 'method' ? spec.run(move.receiver, ...args) : spec.run(...args)
}

export function createEvaluator({ extraMethods = {}, extraFunctions = {} } = {}) {
  const functionTable = { ...functions, ...extraFunctions }
  const methodTable = { ...methods }
  for (const [type, additions] of Object.entries(extraMethods)) {
    methodTable[type] = { ...methods[type], ...additions }
  }

  return function evaluatePythonMove(expression, state) {
    const source = typeof expression === 'string' ? expression.trim() : ''
    try {
      if (!source) fail('SyntaxError', 'Type a Python move on the current value.')
      const fixed = source.match(fixedFormat)
      if (fixed) {
        const [, , value, precision] = fixed
        return {
          ok: true,
          value: formatFixed(value.startsWith('float') ? toFloat(state) : state, Number(precision)),
          operation: 'fixed',
        }
      }

      const move = parseMove(source, state)
      if (move.kind === 'index' || move.kind === 'slice') {
        return { ok: true, value: subscript(move, state), operation: move.kind }
      }
      if (move.kind === 'membership') {
        const found = contains(move.container, move.item)
        return { ok: true, value: move.negate ? !found : found, operation: move.negate ? 'not in' : 'in' }
      }

      const type = pythonType(move.receiver)
      const isMethod = move.kind === 'method'
      const table = isMethod ? methodTable[type] : functionTable
      if (!table || !Object.hasOwn(table, move.name)) {
        if (move.kind === 'method') {
          fail('AttributeError', "'" + type + "' object has no supported method '" + move.name + "'. See Concept Reference for moves in this pack.")
        }
        fail('NameError', "Function '" + move.name + "' is unavailable. See Concept Reference for moves in this pack.")
      }
      const spec = table[move.name]
      const value = invoke(move, spec)
      const note = spec.note ?? (spec.inPlace ? move.name + '() returns None in Python. The next state shows the updated list.' : undefined)
      const operation = isMethod ? type + '.' + move.name : move.name
      return { ok: true, value, note, operation }
    } catch (error) {
      if (error instanceof PythonError) return { ok: false, error: error.message }
      if (error instanceof RangeError) return { ok: false, error: 'OverflowError: This move exceeds the size the game can handle.' }
      throw error
    }
  }
}

export const evaluatePythonMove = createEvaluator()
