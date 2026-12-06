import {
  asInteger, asString, clampIndex, fail, FloatValue, itemIndex, numericValue,
  pythonType, represent, sameValue, sequence, Tuple,
} from './values.js'

const whitespace = /[\p{White_Space}\x1c-\x1f]/u
const whitespaceRun = /[\p{White_Space}\x1c-\x1f]+/gu
const lineBoundary = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/g
const decimalFloat = /^[+-]?(?:(?:\d(?:_?\d)*)?(?:\.\d(?:_?\d)*)|\d(?:_?\d)*\.?)(?:e[+-]?\d(?:_?\d)*)?$/i

function trim(text, chars = null, side = 'both') {
  const points = Array.from(text)
  const allowed = chars === null ? null : new Set(asString(chars, 'Strip characters'))
  const matches = (point) => allowed ? allowed.has(point) : whitespace.test(point)
  let start = 0
  let end = points.length
  if (side !== 'right') {
    while (start < end && matches(points[start])) start++
  }
  if (side !== 'left') {
    while (end > start && matches(points[end - 1])) end--
  }
  return points.slice(start, end).join('')
}

function split(text, separator = null, limit = -1, fromRight = false) {
  limit = asInteger(limit)
  let offsets
  if (separator === null) {
    text = trim(text, null, fromRight ? 'right' : 'left')
    if (!text) return []
    offsets = Array.from(text.matchAll(whitespaceRun), (match) => [match.index, match[0].length])
    const outerGap = offsets.at(fromRight ? 0 : -1)
    if (outerGap && (fromRight ? outerGap[0] === 0 : outerGap[0] + outerGap[1] === text.length)) {
      // The outer whitespace is only dropped once all preceding splits fit within maxsplit.
      if (limit < 0 || limit >= offsets.length) {
        if (fromRight) text = trim(text, null, 'left')
        else text = trim(text, null, 'right')
        return text.split(whitespaceRun)
      }
    }
  } else {
    asString(separator, 'Separator')
    if (!separator) fail('ValueError', 'Empty separator.')
    offsets = []
    if (fromRight) {
      for (let end = text.length; end >= separator.length && (limit < 0 || offsets.length < limit);) {
        const found = text.lastIndexOf(separator, end - separator.length)
        if (found < 0) break
        offsets.push([found, separator.length])
        end = found
      }
      offsets.reverse()
    } else {
      for (let start = 0; limit < 0 || offsets.length < limit;) {
        const found = text.indexOf(separator, start)
        if (found < 0) break
        offsets.push([found, separator.length])
        start = found + separator.length
      }
    }
  }
  if (limit >= 0 && limit < offsets.length) {
    offsets = fromRight ? offsets.slice(offsets.length - limit) : offsets.slice(0, limit)
  }
  const pieces = []
  let start = 0
  for (const [offset, width] of offsets) {
    pieces.push(text.slice(start, offset))
    start = offset + width
  }
  pieces.push(text.slice(start))
  return pieces
}

function replace(text, old, replacement, limit = -1) {
  asString(old, 'Old value')
  asString(replacement, 'Replacement')
  if (old) return split(text, old, limit).join(replacement)
  limit = asInteger(limit)
  const points = Array.from(text)
  const parts = []
  for (let index = 0; index <= points.length; index++) {
    if (limit < 0 || index < limit) parts.push(replacement)
    parts.push(points[index] ?? '')
  }
  return parts.join('')
}

function join(separator, items) {
  const values = sequence(items, 'is not iterable')
  values.forEach((item, index) => asString(item, 'Sequence item ' + index))
  return values.join(separator)
}

function bounds(text, start = 0, end = null) {
  const points = Array.from(text)
  const startIndex = start === null ? 0 : asInteger(start)
  const from = clampIndex(startIndex, points.length, 0, Infinity)
  const to = end === null ? points.length : clampIndex(asInteger(end), points.length)
  return [points.slice(from, to).join(''), from, to]
}

function edgeMatch(text, edge, start, end, fromRight) {
  const [part, from, to] = bounds(text, start, end)
  const candidates = edge instanceof Tuple ? edge.items : [edge]
  return candidates.some((candidate) => {
    asString(candidate, fromRight ? 'Suffix' : 'Prefix')
    return from <= to && (fromRight ? part.endsWith(candidate) : part.startsWith(candidate))
  })
}

function search(text, needle, start, end, mode) {
  asString(needle, 'Search value')
  const [part, from, to] = bounds(text, start, end)
  if (mode === 'count') {
    if (from > to) return 0
    return needle ? split(part, needle).length - 1 : to - from + 1
  }
  const found = from > to ? -1 : mode.startsWith('r') ? part.lastIndexOf(needle) : part.indexOf(needle)
  if (found >= 0) return from + Array.from(part.slice(0, found)).length
  if (mode.endsWith('index')) fail('ValueError', 'Substring not found.')
  return -1
}

function splitLines(text, keepEnds = false) {
  const lines = []
  let start = 0
  for (const match of text.matchAll(lineBoundary)) {
    const end = match.index + match[0].length
    lines.push(text.slice(start, keepEnds ? end : match.index))
    start = end
  }
  if (start < text.length) lines.push(text.slice(start))
  return lines
}

function compare(left, right) {
  if (sameValue(left, right, true)) return 0
  if (typeof left === 'string' && typeof right === 'string') {
    return compareItems(Array.from(left, (point) => point.codePointAt(0)), Array.from(right, (point) => point.codePointAt(0)))
  }
  const leftNumber = numericValue(left)
  const rightNumber = numericValue(right)
  if (leftNumber !== undefined && rightNumber !== undefined) {
    if (Number.isNaN(leftNumber) || Number.isNaN(rightNumber)) return 0
    return leftNumber < rightNumber ? -1 : 1
  }
  if (Array.isArray(left) && Array.isArray(right)) return compareItems(left, right)
  if (left instanceof Tuple && right instanceof Tuple) return compareItems(left.items, right.items)
  fail('TypeError', "'<' not supported between instances of '" + pythonType(left) + "' and '" + pythonType(right) + "'.")
}

function compareItems(left, right) {
  const length = Math.min(left.length, right.length)
  for (let index = 0; index < length; index++) {
    const outcome = compare(left[index], right[index])
    if (outcome) return outcome
  }
  return left.length - right.length
}

function sorted(items, reverse = false, key = null) {
  const direction = asInteger(reverse) ? -1 : 1
  if (key !== null) fail('TypeError', 'Sort keys in this game accept None. Try reverse=True for descending order.')
  return [...sequence(items, 'is not iterable')].sort((left, right) => direction * compare(left, right))
}

function listIndex(items, value, start = 0, end = items.length) {
  start = clampIndex(asInteger(start), items.length)
  end = clampIndex(asInteger(end), items.length)
  for (let index = start; index < end; index++) {
    if (sameValue(items[index], value, true)) return index
  }
  fail('ValueError', represent(value) + ' is not in list.')
}

function remove(items, value) {
  const index = listIndex(items, value)
  return [...items.slice(0, index), ...items.slice(index + 1)]
}

function pop(items, index = -1, keepList = false) {
  const position = itemIndex(index, items.length, 'Pop')
  if (keepList) return [...items.slice(0, position), ...items.slice(position + 1)]
  return items[position]
}

function insert(items, index, item) {
  const position = clampIndex(asInteger(index), items.length)
  return [...items.slice(0, position), item, ...items.slice(position)]
}

function length(value) {
  if (pythonType(value) === 'dict') return Object.keys(value).length
  return sequence(value, 'has no len()').length
}

export function toFloat(value) {
  const number = numericValue(value)
  if (number !== undefined) return number
  if (typeof value !== 'string') {
    fail('TypeError', "float() requires a string or a number, got '" + pythonType(value) + "'.")
  }
  const text = trim(value)
  if (/^[+-]?inf(?:inity)?$/i.test(text)) return text.startsWith('-') ? -Infinity : Infinity
  if (/^[+-]?nan$/i.test(text)) return NaN
  if (!decimalFloat.test(text)) fail('ValueError', 'Could not convert string to float: ' + represent(value) + '.')
  return Number(text.replaceAll('_', ''))
}

export function formatFixed(value, precision) {
  const number = numericValue(value)
  if (number === undefined) {
    fail('ValueError', "Format code 'f' requires a number, got '" + pythonType(value) + "'. Try float(s) for numeric strings.")
  }
  if (precision > 100) fail('ValueError', 'Use a precision between 0 and 100.')
  if (!Number.isFinite(number)) return represent(number)

  const negative = number < 0 || Object.is(number, -0)
  const [integer, fraction = ''] = Math.abs(number).toString(2).split('.')
  const scaled = BigInt('0b' + integer + fraction) * 10n ** BigInt(precision)
  const denominator = 1n << BigInt(fraction.length)
  let rounded = scaled / denominator
  const remainder = 2n * (scaled % denominator)
  // Round the binary float to nearest, retaining an even last digit on ties.
  if (remainder > denominator || (remainder === denominator && rounded % 2n === 1n)) rounded++
  const digits = String(rounded).padStart(precision + 1, '0')
  const sign = negative ? '-' : ''
  if (precision === 0) return sign + digits
  return sign + digits.slice(0, -precision) + '.' + digits.slice(-precision)
}

// Each handler takes the receiver first, followed by validated positional arguments.
// The keyword map specifies which positional slot each supported keyword fills.
export function operation(min, max, run, options = {}) {
  return { min, max, run, ...options }
}

export const popRemainingList = operation(0, 1, (items, index) => pop(items, index, true), {
  note: 'Python pop() returns the removed item. This pack shows the remaining list as the next state.',
})

const textSearch = Object.fromEntries(
  ['find', 'rfind', 'index', 'rindex', 'count'].map((mode) => [
    mode, operation(1, 3, (text, needle, start, end) => search(text, needle, start, end, mode)),
  ]),
)

export const methods = {
  str: {
    strip: operation(0, 1, trim),
    lstrip: operation(0, 1, (text, chars) => trim(text, chars, 'left')),
    rstrip: operation(0, 1, (text, chars) => trim(text, chars, 'right')),
    lower: operation(0, 0, (text) => text.toLowerCase()),
    upper: operation(0, 0, (text) => text.toUpperCase()),
    capitalize: operation(0, 0, (text) => {
      const first = Array.from(text)[0] ?? ''
      return first.toUpperCase() + text.toLowerCase().slice(first.toLowerCase().length)
    }),
    startswith: operation(1, 3, (text, edge, start, end) => edgeMatch(text, edge, start, end, false)),
    endswith: operation(1, 3, (text, edge, start, end) => edgeMatch(text, edge, start, end, true)),
    removeprefix: operation(1, 1, (text, prefix) => text.startsWith(asString(prefix)) ? text.slice(prefix.length) : text),
    removesuffix: operation(1, 1, (text, suffix) => text.endsWith(asString(suffix)) ? text.slice(0, text.length - suffix.length) : text),
    replace: operation(2, 3, replace, { keywords: { count: 2 } }),
    split: operation(0, 2, split, { keywords: { sep: 0, maxsplit: 1 } }),
    rsplit: operation(0, 2, (text, sep, count) => split(text, sep, count, true), { keywords: { sep: 0, maxsplit: 1 } }),
    splitlines: operation(0, 1, (text, keepEnds = false) => splitLines(text, asInteger(keepEnds)), { keywords: { keepends: 0 } }),
    join: operation(1, 1, join),
    ...textSearch,
  },
  list: {
    append: operation(1, 1, (items, value) => [...items, value], { inPlace: true }),
    extend: operation(1, 1, (items, values) => [...items, ...sequence(values, 'is not iterable')], { inPlace: true }),
    insert: operation(2, 2, insert, { inPlace: true }),
    remove: operation(1, 1, remove, { inPlace: true }),
    pop: operation(0, 1, pop),
    clear: operation(0, 0, () => [], { inPlace: true }),
    index: operation(1, 3, listIndex),
    count: operation(1, 1, (items, value) => items.filter((item) => sameValue(item, value, true)).length),
    sort: operation(0, 2, sorted, { keywords: { reverse: 0, key: 1 }, positionalLimit: 0, inPlace: true }),
    reverse: operation(0, 0, (items) => items.toReversed(), { inPlace: true }),
    copy: operation(0, 0, (items) => [...items]),
  },
  tuple: {
    index: operation(1, 3, (tuple, ...args) => listIndex(tuple.items, ...args)),
    count: operation(1, 1, (tuple, value) => tuple.items.filter((item) => sameValue(item, value, true)).length),
  },
}

export const functions = {
  len: operation(1, 1, length),
  str: operation(1, 1, (value) => typeof value === 'string' ? value : represent(value, false, true)),
  list: operation(1, 1, (value) => [...sequence(value, 'is not iterable')]),
  float: operation(1, 1, (value) => new FloatValue(toFloat(value))),
  sorted: operation(1, 3, sorted, { keywords: { reverse: 1, key: 2 }, positionalLimit: 1 }),
}
