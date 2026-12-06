import { fail, FloatValue, represent, Tuple } from './values.js'

const identifier = /[A-Za-z_]\w*/y
const decimal = /[+-]?(?:(?:\d(?:_?\d)*)?\.\d(?:_?\d)*|\d(?:_?\d)*\.?)(?:[eE][+-]?\d(?:_?\d)*)?/y
const stateNames = new Set(['s', 'arr'])
const escapes = {
  '\\': '\\', '"': '"', "'": "'", a: '\x07', b: '\b', f: '\f',
  n: '\n', r: '\r', t: '\t', v: '\v',
}

export function parseMove(source, state) {
  let position = 0
  let usesState = false

  function syntax(message) {
    fail('SyntaxError', message + ' (column ' + (position + 1) + ').')
  }

  function skipWhitespace() {
    while (/\s/.test(source[position] ?? '')) position++
  }

  function match(pattern) {
    skipWhitespace()
    pattern.lastIndex = position
    const found = pattern.exec(source)
    if (found) position = pattern.lastIndex
    return found?.[0]
  }

  function take(token) {
    skipWhitespace()
    if (!source.startsWith(token, position)) return false
    position += token.length
    return true
  }

  function expect(token) {
    if (!take(token)) syntax('Expected ' + represent(token))
  }

  function readString(quote) {
    let result = ''
    position++
    while (position < source.length) {
      const character = source[position++]
      if (character === quote) return result
      if (character === '\n' || character === '\r') syntax('Unterminated string literal')
      if (character !== '\\') {
        result += character
        continue
      }

      const code = source[position++]
      if (Object.hasOwn(escapes, code)) {
        result += escapes[code]
      } else if (code === 'x' || code === 'u' || code === 'U') {
        const width = { x: 2, u: 4, U: 8 }[code]
        const digits = source.slice(position, position + width)
        if (digits.length !== width || !/^[\da-f]+$/i.test(digits)) syntax('Invalid Unicode or hex escape')
        const point = parseInt(digits, 16)
        if (point > 0x10ffff) syntax('Unicode escape is out of range')
        position += width
        result += String.fromCodePoint(point)
      } else if (/^[0-7]$/.test(code)) {
        const rest = source.slice(position).match(/^[0-7]{0,2}/)[0]
        position += rest.length
        result += String.fromCharCode(parseInt(code + rest, 8))
      } else if (code === '\r' || code === '\n') {
        if (code === '\r' && source[position] === '\n') position++
      } else if (code !== undefined) {
        result += '\\' + code
      }
    }
    syntax('Unterminated string literal')
  }

  function readValue(depth = 0) {
    if (depth > 60) syntax('Literal is nested too deeply')
    skipWhitespace()
    const first = source[position]
    if (first === '"' || first === "'") return readString(first)
    if (take('[') || take('(')) {
      const close = first === '[' ? ']' : ')'
      const items = []
      let hasComma = false
      while (!take(close)) {
        items.push(readValue(depth + 1))
        if (!take(',')) {
          expect(close)
          break
        }
        hasComma = true
      }
      if (first === '[') return items
      return items.length === 1 && !hasComma ? items[0] : new Tuple(items)
    }

    const number = match(decimal)
    if (number !== undefined) {
      const digits = number.replaceAll('_', '')
      const value = Number(digits)
      if (/[.e]/i.test(digits)) return new FloatValue(value)
      if (/^[+-]?0\d+$/.test(digits) && value !== 0) {
        syntax('Leading zeros are invalid in a decimal integer')
      }
      return value === 0 ? 0 : value
    }

    const name = match(identifier)
    if (stateNames.has(name)) {
      usesState = true
      return state
    }
    if (name === 'True') return true
    if (name === 'False') return false
    if (name === 'None') return null
    if (name) fail('NameError', "Name '" + name + "' is not defined. Use s or arr for the current value.")
    syntax('Expected a literal or the current value (s or arr)')
  }

  function readArguments() {
    expect('(')
    const positional = []
    const keywords = Object.create(null)
    let hasKeyword = false
    while (!take(')')) {
      const start = position
      const name = match(identifier)
      if (name && take('=')) {
        if (Object.hasOwn(keywords, name)) syntax('Repeated keyword argument ' + name)
        keywords[name] = readValue()
        hasKeyword = true
      } else {
        if (hasKeyword) syntax('Positional argument follows a keyword argument')
        position = start
        positional.push(readValue())
      }
      if (!take(',')) {
        expect(')')
        break
      }
    }
    return { positional, keywords }
  }

  function readMethod(receiver) {
    const name = match(identifier)
    if (!name) syntax('Expected a method name after "."')
    return { kind: 'method', receiver, name, ...readArguments() }
  }

  function readSubscript() {
    let start = null
    if (!take(':')) {
      start = readValue()
      if (take(']')) return { kind: 'index', index: start }
      expect(':')
    }
    let stop = null
    let step = null
    if (!take(']')) {
      if (!take(':')) {
        stop = readValue()
        if (take(']')) return { kind: 'slice', start, stop, step }
        expect(':')
      }
      if (!take(']')) {
        step = readValue()
        expect(']')
      }
    }
    return { kind: 'slice', start, stop, step }
  }

  const name = match(identifier)
  skipWhitespace()
  let move
  if (name && !stateNames.has(name) && source[position] === '(') {
    move = { kind: 'function', name, ...readArguments() }
  } else {
    position = 0
    const left = readValue()
    const membership = match(/(?:not\s+)?in\b/y)
    if (membership) {
      move = { kind: 'membership', item: left, container: readValue(), negate: membership.startsWith('not') }
    } else if ((stateNames.has(name) || typeof left === 'string') && take('.')) {
      move = readMethod(left)
    } else if (stateNames.has(name) && take('[')) {
      move = readSubscript()
    } else {
      syntax('Enter a method, index, slice, or membership check on the current value')
    }
  }

  skipWhitespace()
  if (position !== source.length) syntax('Enter one transformation per move')
  if (!usesState) syntax('Use s or arr as the value you are transforming')
  return move
}
