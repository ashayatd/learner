import { pythonType, sameValue } from './engine/values.js'

// Templates and examples use separate data from the level's solution.
const lessons = {
  index: ['@[index]', 'Read one item by position. The first item is at index 0 and index -1 is the last.',
    '["red", "green", "blue"][1] → "green"'],
  slice: ['@[start:stop:step]', 'Select a range of items. Start is inclusive, stop is exclusive, and step is the gap between items. With a positive step, an omitted start begins at the first item.',
    '[10, 20, 30, 40, 50][1::3] → [20, 50]'],
  in: ['item in @', 'Check whether an item is present. Use the value itself when searching a list, or a substring when searching a string.',
    '"pear" in ["lime", "pear"] → True'],
  'not in': ['item not in @', 'Check whether an item is absent from the sequence.',
    '"pear" not in ["lime", "plum"] → True'],
  fixed: ['f"{float(@):.precisionf}"', 'Format a number with a set number of digits after the decimal point. Replace precision with the digit count.',
    'f"{float(\'2.71828\'):.3f}" → "2.718"'],
  len: ['len(@)', 'Count the items in a collection or the characters in a string.', 'len(["plum", "pear"]) → 2'],
  str: ['str(@)', 'Convert the current value to text.', 'str(42) → "42"'],
  list: ['list(@)', 'Make a list from the items of an iterable.', 'list("bee") → ["b", "e", "e"]'],
  float: ['float(@)', 'Convert numeric text or a number to a floating-point value.', 'float("3.5") → 3.5'],
  sorted: ['sorted(@)', 'Return a sorted list of the items.', 'sorted([8, 3, 5]) → [3, 5, 8]'],
  'str.strip': ['@.strip()', 'Remove whitespace from the beginning and end of a string.', '"  plum  ".strip() → "plum"'],
  'str.lstrip': ['@.lstrip()', 'Remove whitespace from the beginning of a string.', '"  plum  ".lstrip() → "plum  "'],
  'str.rstrip': ['@.rstrip()', 'Remove whitespace from the end of a string.', '"  plum  ".rstrip() → "  plum"'],
  'str.lower': ['@.lower()', 'Convert the letters to lowercase.', '"PLUM".lower() → "plum"'],
  'str.upper': ['@.upper()', 'Convert the letters to uppercase.', '"plum".upper() → "PLUM"'],
  'str.capitalize': ['@.capitalize()', 'Capitalize the first character and lowercase the rest.', '"pLUM".capitalize() → "Plum"'],
  'str.startswith': ['@.startswith(prefix)', 'Check whether the string begins with the given text.', '"green pear".startswith("green") → True'],
  'str.endswith': ['@.endswith(suffix)', 'Check whether the string ends with the given text.', '"map.csv".endswith(".csv") → True'],
  'str.removeprefix': ['@.removeprefix(prefix)', 'Remove the given text when it appears at the beginning.', '"id:42".removeprefix("id:") → "42"'],
  'str.removesuffix': ['@.removesuffix(suffix)', 'Remove the given text when it appears at the end.', '"map.csv".removesuffix(".csv") → "map"'],
  'str.replace': ['@.replace(old, new)', 'Replace occurrences of one substring with another.', '"blue sky".replace("blue", "clear") → "clear sky"'],
  'str.split': ['@.split(separator)', 'Break text into a list at a separator. Leave the argument out to split on whitespace.', '"lime|pear".split("|") → ["lime", "pear"]'],
  'str.rsplit': ['@.rsplit(separator, limit)', 'Split text starting from the right when you give a split limit.', '"a/b/c".rsplit("/", 1) → ["a/b", "c"]'],
  'str.splitlines': ['@.splitlines()', 'Break text into a list at line endings.', '"one\\ntwo".splitlines() → ["one", "two"]'],
  'str.join': ['separator.join(@)', 'Put the separator between consecutive strings.', '"-".join(["mint", "tea"]) → "mint-tea"'],
  'str.find': ['@.find(text)', 'Find the first position of a substring. A missing substring gives -1.', '"cocoa".find("co") → 0'],
  'str.rfind': ['@.rfind(text)', 'Find the last position of a substring. A missing substring gives -1.', '"cocoa".rfind("co") → 2'],
  'str.index': ['@.index(text)', 'Find the first position of a substring. A missing substring raises ValueError.', '"cocoa".index("co") → 0'],
  'str.rindex': ['@.rindex(text)', 'Find the last position of a substring. A missing substring raises ValueError.', '"cocoa".rindex("co") → 2'],
  'str.count': ['@.count(text)', 'Count non-overlapping occurrences of a substring.', '"banana".count("an") → 2'],
  'list.append': ['@.append(item)', 'Add one item to the end of the list.', '[10, 20].append(30) → next state [10, 20, 30]'],
  'list.extend': ['@.extend(items)', 'Add each item from another iterable to the end of the list.', '[10].extend([20, 30]) → next state [10, 20, 30]'],
  'list.insert': ['@.insert(index, item)', 'Place a new item before the given index and shift the later items right.', '[10, 30].insert(1, 20) → next state [10, 20, 30]'],
  'list.remove': ['@.remove(item)', 'Find the first item equal to the given value and remove it.', '[10, 20, 10].remove(10) → next state [20, 10]'],
  'list.pop': ['@.pop()', 'Remove an item by position. With no argument, remove the last item.', '[10, 20, 30].pop() → returns 30 and leaves [10, 20]'],
  'list.clear': ['@.clear()', 'Remove every item from the list.', '[10, 20].clear() → next state []'],
  'list.index': ['@.index(item)', 'Find the index of the first item equal to the given value.', '[10, 20, 10].index(20) → 1'],
  'list.count': ['@.count(item)', 'Count how many items equal the given value.', '[10, 20, 10].count(10) → 2'],
  'list.sort': ['@.sort()', 'Arrange the items in ascending order. Use reverse=True for descending order.', '[30, 10, 20].sort() → next state [10, 20, 30]'],
  'list.reverse': ['@.reverse()', 'Reverse the existing order of the items.', '[10, 30, 20].reverse() → next state [20, 30, 10]'],
  'list.copy': ['@.copy()', 'Make a new list containing the same items.', '[10, 20].copy() → [10, 20]'],
  'tuple.index': ['@.index(item)', 'Find the index of the first item equal to the given value.', '(10, 20, 10).index(20) → 1'],
  'tuple.count': ['@.count(item)', 'Count how many items equal the given value.', '(10, 20, 10).count(10) → 2'],
}

const starterLessons = {
  str: ['index', 'slice', 'str.strip', 'str.split', 'str.replace'],
  list: ['index', 'slice', 'in', 'list.append', 'list.remove'],
  tuple: ['index', 'slice', 'in'],
  dict: ['in', 'len'],
  int: ['str', 'fixed'],
  float: ['str', 'fixed'],
  bool: ['str'],
  NoneType: ['str'],
}

export function solutionPath(level, evaluateMove) {
  const path = []
  let current = level.input
  for (const expression of level.snippets) {
    if (sameValue(current, level.target)) break
    const result = evaluateMove(expression, current)
    if (!result.ok) return []
    path.push({ current, expression, operation: result.operation })
    current = result.value
  }
  return sameValue(current, level.target) ? path : []
}

export function levelHelp(path, current, moveCount, variable, solved = false) {
  const expected = path[moveCount]
  const next = expected && sameValue(expected.current, current)
    ? expected
    : path.find((step) => sameValue(step.current, current))
  const type = pythonType(current)
  const applicable = solved ? path : path.filter((step) => pythonType(step.current) === type)
  const operations = applicable.length ? [next, ...applicable].map((step) => step?.operation) : starterLessons[type] ?? []
  const concepts = [...new Set(operations)].flatMap((operation) => {
    if (!Object.hasOwn(lessons, operation)) return []
    const lesson = lessons[operation]
    const [template, usedFor, example] = lesson
    return [{ operation, syntax: template.replaceAll('@', 'value'), insert: template.replaceAll('@', variable), usedFor, example }]
  })
  return { next, concepts }
}
