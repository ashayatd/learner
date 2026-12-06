import { createEvaluator, evaluatePythonMove } from './engine/evaluator.js'
import { popRemainingList } from './engine/operations.js'
import { pythonType, represent, sameValue } from './engine/values.js'

const evaluateWithRemainingList = createEvaluator({
  extraMethods: { list: { pop: popRemainingList } },
})

function nonemptyText(value) {
  return typeof value === 'string' && value.trim() ? value : undefined
}

function mentionsArr(expression) {
  if (typeof expression !== 'string') return false
  const parts = expression.match(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\barr\b/g)
  return parts?.includes('arr') ?? false
}

export function readConceptPack(data, fallbackTitle) {
  if (!Array.isArray(data?.concepts) || !Array.isArray(data?.levels)) {
    throw new Error('A concept pack needs a concepts array and a levels array.')
  }

  const usesArr = data.concepts.some((concept) => mentionsArr(concept?.insert ?? concept?.syntax)) ||
    data.levels.some((level) => Array.isArray(level?.snippets) && level.snippets.some(mentionsArr))
  const stateVariable = data.stateVariable === 's' || data.stateVariable === 'arr'
    ? data.stateVariable
    : usesArr ? 'arr' : 's'
  const popResult = data.popResult ?? (stateVariable === 'arr' ? 'list' : 'item')
  if (popResult !== 'list' && popResult !== 'item') {
    throw new Error('popResult must be "list" or "item".')
  }

  const concepts = data.concepts.map((concept, index) => {
    const syntax = nonemptyText(concept?.syntax) ?? nonemptyText(concept?.insert)
    if (!syntax) throw new Error('Concept ' + (index + 1) + ' needs syntax or an insert expression.')
    const example = concept.example
    return {
      syntax,
      insert: nonemptyText(concept.insert) ?? (syntax.startsWith('.') ? stateVariable + syntax : syntax),
      returns: nonemptyText(concept.returns),
      usedFor: nonemptyText(concept.usedFor),
      before: Object.hasOwn(concept, 'before') ? concept.before : example?.before,
      after: Object.hasOwn(concept, 'after') ? concept.after : example?.after,
      example: nonemptyText(example),
    }
  })

  const levels = data.levels.map((level, index) => {
    const ordinal = index + 1
    if (!level || typeof level !== 'object' || !Object.hasOwn(level, 'input') || !Object.hasOwn(level, 'target')) {
      throw new Error('Level ' + ordinal + ' needs both input and target values.')
    }
    return {
      title: nonemptyText(level.title) ?? ('Level ' + ordinal),
      description: nonemptyText(level.description),
      track: nonemptyText(level.track),
      input: level.input,
      target: level.target,
      par: Number.isSafeInteger(level.par) && level.par >= 0 ? level.par : undefined,
      snippets: Array.isArray(level.snippets) ? level.snippets.map(nonemptyText).filter(Boolean) : [],
    }
  })

  return {
    title: nonemptyText(data.title) ?? fallbackTitle,
    concepts,
    levels,
    stateVariable,
    evaluateMove: popResult === 'list' ? evaluateWithRemainingList : evaluatePythonMove,
  }
}

function matchesType(value, type) {
  const itemType = /^list\[(.+)\]$/.exec(type)?.[1]
  if (itemType) return Array.isArray(value) && value.every((item) => matchesType(item, itemType))
  const actual = pythonType(value)
  return type === 'number' ? actual === 'int' || actual === 'float' : type === actual
}

export function validatePackResponse(response) {
  const text = response.trim()
  if (!text) return { errors: ['Paste the AI response to validate it.'] }
  const json = text.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i)?.[1] ?? text
  let data
  try {
    data = JSON.parse(json)
  } catch (error) {
    return { errors: ['Invalid JSON. ' + error.message] }
  }

  let pack
  try {
    pack = readConceptPack(data, 'Pasted pack')
  } catch (error) {
    return { errors: [error.message] }
  }
  if (pack.levels.length === 0) return { errors: ['Add at least one level to play.'] }

  const errors = []
  let checkedLevels = 0
  pack.levels.forEach((level, index) => {
    const source = data.levels[index]
    const location = 'Level ' + (index + 1) + ' — '
    if (Object.hasOwn(source, 'par') && level.par === undefined) {
      errors.push(location + 'par must be a nonnegative integer.')
    }
    if (Object.hasOwn(source, 'snippets') && (
      !Array.isArray(source.snippets) || source.snippets.length !== level.snippets.length
    )) {
      errors.push(location + 'snippets must be an array of nonempty move strings.')
      return
    }
    if (level.par !== undefined && level.par !== level.snippets.length) {
      errors.push(location + 'par is ' + level.par + ' and there are ' + level.snippets.length + ' snippets. Make the counts match.')
    }

    let final = level.input
    for (const [step, expression] of level.snippets.entries()) {
      if (sameValue(final, level.target)) {
        errors.push(location + 'the target is reached before move ' + (step + 1) + '. Remove the remaining moves.')
        return
      }
      const move = pack.evaluateMove(expression, final)
      if (!move.ok) {
        errors.push(location + 'move ' + (step + 1) + ' (' + expression + '). ' + move.error)
        return
      }
      final = move.value
    }
    const hasSolution = Object.hasOwn(source, 'snippets') || level.par !== undefined
    if (hasSolution) {
      if (!sameValue(final, level.target)) {
        errors.push(location + 'the snippets produce ' + represent(final) + '. The target is ' + represent(level.target) + '.')
        return
      }
      checkedLevels++
    }
    if (Object.hasOwn(source, 'targetType')) {
      const type = nonemptyText(source.targetType)?.trim()
      const value = hasSolution ? final : level.target
      if (!type || !matchesType(value, type)) {
        errors.push(location + 'targetType must describe the target value ' + represent(level.target) + '.')
      }
    }
  })

  return errors.length ? { errors } : { pack, checkedLevels, errors }
}
