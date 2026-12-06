import { functions, methods } from './engine/operations.js'

export function fillPackPrompt(template, topics, levelCount) {
  const filled = template
    .replace('<NUMBER_OF_LEVELS, e.g. 9 or 15>', () => String(levelCount))
    .replace('<PASTE YOUR TOPIC AND ALLOWED SYNTAX/OPERATIONS HERE>', () => topics.trim())

  return filled.trimEnd() + [
    '',
    '',
    'Game compatibility rules:',
    '- Use s or arr consistently. Keep each move to one operation using the current value.',
    '- Supported str methods: ' + Object.keys(methods.str).join(', ') + '.',
    '- Supported list methods: ' + Object.keys(methods.list).join(', ') + '.',
    '- Also supported: indexing, slicing, in and not in, ' + Object.keys(functions).join(', ') + ', and f"{float(s):.2f}".',
    '- Use normal JSON values for input and target. Keep arrays, numbers, and booleans as their native JSON types.',
    '- For list methods that return None in Python, use the updated list as the next game state. For pop(), s.pop() continues with the removed item and arr.pop() continues with the remaining list.',
    '- In concepts, explain the operations actually used in snippets. Use different example data. Relate those operations to the requested topic in the descriptions.',
    '- Describe the task and goal in each level description. Put the exact solution expressions only in snippets.',
    '- Check every snippet in order. Reach the target for the first time on the last move. Use only the supported operations, even when the topic calls for broader Python syntax.',
  ].join('\n')
}
