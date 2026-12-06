export class Tuple {
  constructor(items) {
    this.items = items
  }
}

export class FloatValue {
  constructor(value) {
    this.value = value
  }
}

export function numericValue(value) {
  if (value instanceof FloatValue) return value.value
  if (typeof value === 'number' || typeof value === 'boolean') return Number(value)
  return undefined
}

export class PythonError extends Error {}

export function fail(type, message) {
  throw new PythonError(type + ': ' + message)
}

export function pythonType(value) {
  if (typeof value === 'string') return 'str'
  if (Array.isArray(value)) return 'list'
  if (value instanceof Tuple) return 'tuple'
  if (value instanceof FloatValue) return 'float'
  if (typeof value === 'boolean') return 'bool'
  if (typeof value === 'number') return Number.isInteger(value) && !Object.is(value, -0) ? 'int' : 'float'
  if (value === null) return 'NoneType'
  return 'dict'
}

export function sameValue(left, right, pythonEquality = false) {
  if (left === right) return true
  const type = pythonType(left)
  const rightType = pythonType(right)
  const leftNumber = numericValue(left)
  const rightNumber = numericValue(right)
  if (leftNumber !== undefined && rightNumber !== undefined) {
    return (pythonEquality || (type !== 'bool' && rightType !== 'bool')) && leftNumber === rightNumber
  }
  if (type !== rightType) return false
  if (type === 'tuple') return sameValue(left.items, right.items, pythonEquality)
  if (type === 'list') {
    return left.length === right.length &&
      left.every((item, index) => sameValue(item, right[index], pythonEquality))
  }
  if (type === 'dict' && left && right) {
    const keys = Object.keys(left)
    return keys.length === Object.keys(right).length &&
      keys.every((key) => Object.hasOwn(right, key) && sameValue(left[key], right[key], pythonEquality))
  }
  return false
}

export function represent(value, visibleWhitespace = false, pythonQuotes = false) {
  const child = (item) => represent(item, visibleWhitespace, pythonQuotes)
  if (typeof value === 'string') {
    let quoted = JSON.stringify(value)
    if (pythonQuotes && (!value.includes("'") || value.includes('"'))) {
      quoted = "'" + quoted.slice(1, -1).replaceAll('\\"', '"').replaceAll("'", "\\'") + "'"
    }
    return visibleWhitespace ? quoted.replaceAll(' ', '·') : quoted
  }
  if (Array.isArray(value)) return '[' + value.map(child).join(', ') + ']'
  if (value instanceof FloatValue) {
    const number = value.value
    const text = represent(number)
    return Number.isInteger(number) && !Object.is(number, -0) && !text.includes('e') ? text + '.0' : text
  }
  if (value instanceof Tuple) {
    return '(' + value.items.map(child).join(', ') + (value.items.length === 1 ? ',' : '') + ')'
  }
  if (typeof value === 'boolean') return value ? 'True' : 'False'
  if (value === null) return 'None'
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'nan'
    if (value === Infinity) return 'inf'
    if (value === -Infinity) return '-inf'
    if (Object.is(value, -0)) return '-0.0'
    return String(value)
  }
  return '{' + Object.entries(value).map(([key, item]) => child(key) + ': ' + child(item)).join(', ') + '}'
}

export function asString(value, label = 'Argument') {
  if (typeof value !== 'string') fail('TypeError', label + " must be str, got " + pythonType(value) + '.')
  return value
}

export function asInteger(value) {
  if (typeof value === 'boolean') return Number(value)
  if (Number.isInteger(value)) return value
  fail('TypeError', "'" + pythonType(value) + "' object cannot be interpreted as an integer.")
}

export function sequence(value, error) {
  if (typeof value === 'string') return Array.from(value)
  if (Array.isArray(value)) return value
  if (value instanceof Tuple) return value.items
  fail('TypeError', "'" + pythonType(value) + "' object " + error + '.')
}

export function clampIndex(index, length, minimum = 0, maximum = length) {
  if (index < 0) index += length
  return Math.max(minimum, Math.min(index, maximum))
}

export function itemIndex(index, length, label) {
  index = asInteger(index)
  if (index < 0) index += length
  if (index < 0 || index >= length) fail('IndexError', label + ' index out of range.')
  return index
}
