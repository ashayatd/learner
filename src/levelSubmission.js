import { pythonType, represent, sameValue } from './engine/values.js'

export function describeMismatch(current, target) {
  const currentType = pythonType(current)
  const targetType = pythonType(target)
  if (currentType !== targetType) {
    return 'Your current value is ' + currentType + '. The target expects ' + targetType + '.'
  }

  if (typeof current === 'string') {
    const actual = Array.from(current)
    const expected = Array.from(target)
    const difference = actual.findIndex((character, index) => character !== expected[index])
    const position = difference === -1 ? actual.length : difference
    const describe = (character) => character === undefined ? 'the end of the text' : represent(character)
    return 'At character ' + (position + 1) + ', the target expects ' +
      describe(expected[position]) + ' and your value has ' + describe(actual[position]) + '.'
  }

  if (Array.isArray(current)) {
    const difference = current.findIndex((item, index) => index < target.length && !sameValue(item, target[index]))
    if (difference !== -1) return 'Item ' + (difference + 1) + ' differs. Compare its value with the target list.'
    return 'Your list has ' + current.length + (current.length === 1 ? ' item.' : ' items.') +
      ' The target has ' + target.length + '.'
  }

  return 'The current value still differs from the target. Compare the two state cards.'
}
