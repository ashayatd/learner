import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { readConceptPack } from './conceptPack.js'
import LevelClearDialog from './LevelClearDialog.jsx'
import { levelHelp, solutionPath } from './levelHelp.js'
import { describeMismatch } from './levelSubmission.js'
import PackDialog from './PackDialog.jsx'
import { pythonType, represent, sameValue } from './engine/values.js'

const defaultPackId = './packs/text-tactics.json'
const packFiles = import.meta.glob('./packs/*.json', { eager: true, import: 'default' })
const builtInPacks = []
const packErrors = []

for (const [id, data] of Object.entries(packFiles)) {
  const filename = id.split('/').at(-1)
  try {
    builtInPacks.push({ id, pack: readConceptPack(data, filename) })
  } catch (error) {
    packErrors.push(filename + ' — ' + error.message)
  }
}

function TypeLabel({ value }) {
  return <span className="type-label">{pythonType(value)}</span>
}

function StateCard({ label, value, target = false }) {
  return (
    <div className={target ? 'state-card target-card' : 'state-card'}>
      <div className="state-heading">
        <h3>{label}</h3>
        <TypeLabel value={value} />
      </div>
      <pre className="state-value">{represent(value, true)}</pre>
    </div>
  )
}

function Trace({ steps, matched }) {
  const scrollArea = useRef(null)

  useEffect(() => {
    const element = scrollArea.current
    element.scrollLeft = element.scrollWidth
  }, [steps])

  return (
    <section className="trace" aria-labelledby="trace-heading">
      <h3 id="trace-heading">Transformation Path</h3>
      <ol className="trace-steps" ref={scrollArea} tabIndex={0} aria-label="Transformation steps">
        {steps.map(({ expression, value }, index) => {
          const latest = index === steps.length - 1
          return (
            <li
              key={index}
              className={'trace-step' + (latest ? ' latest' : '') + (latest && matched ? ' reached' : '')}
              aria-current={latest ? 'step' : undefined}
            >
              <div className="trace-step-heading">
                <span>{index === 0 ? 'Start' : 'Step ' + index}</span>
                <TypeLabel value={value} />
              </div>
              <code className="trace-expression">{expression ?? 'Initial value'}</code>
              <code className="trace-value">{represent(value, true)}</code>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function ConceptExample({ concept, reference = false }) {
  if (reference && concept.example) return <code className="example">{concept.example}</code>
  if (concept.before === undefined || concept.after === undefined) {
    return concept.example ? <code className="example">{concept.example}</code> : null
  }
  const display = (value) => typeof value === 'string' ? value : represent(value)
  return (
    <code className="example">
      {display(concept.before)} <span className="example-arrow">→</span> {display(concept.after)}
    </code>
  )
}

function ConceptContent({ concept, reference = false }) {
  return (
    <>
      <span className="concept-heading">
        <code>{concept.syntax}</code>
        {concept.returns && <span className="type-label">{concept.returns}</span>}
      </span>
      {concept.usedFor && <span className="concept-description">{concept.usedFor}</span>}
      <ConceptExample concept={concept} reference={reference} />
    </>
  )
}

function ConceptCards({ concepts, onInsert, heading }) {
  if (!concepts.length) return null
  return (
    <section className="concepts" aria-labelledby="concept-heading">
      <div className="concept-section-heading">
        <h2 id="concept-heading">{heading}</h2>
        {onInsert && <p className="muted">Select a concept to insert its syntax.</p>}
      </div>
      <div className="concept-grid">
        {concepts.map((concept, index) => onInsert ? (
          <button type="button" className="concept-card" key={index} onClick={() => onInsert(concept.insert, concept)}>
            <ConceptContent concept={concept} reference />
          </button>
        ) : (
          <div className="concept-card" key={index}><ConceptContent concept={concept} reference /></div>
        ))}
      </div>
    </section>
  )
}

function ConceptReference({ concepts, dialogRef }) {
  return (
    <dialog
      className="reference-dialog"
      ref={dialogRef}
      aria-labelledby="reference-heading"
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="reference-content">
        <div className="reference-heading">
          <h2 id="reference-heading">Concept Reference</h2>
          <form method="dialog">
            <button className="button secondary" autoFocus>Close</button>
          </form>
        </div>
        {concepts.length ? (
          <ul className="reference-list">
            {concepts.map((concept, index) => (
              <li className="concept-card" key={index}>
                <ConceptContent concept={concept} reference />
              </li>
            ))}
          </ul>
        ) : <p className="muted">This pack has no reference entries.</p>}
      </div>
    </dialog>
  )
}

function startLevel(level) {
  return [{ value: level.input }]
}

function LevelBoard({ level, steps, setSteps, feedback, setFeedback, nextLevel, onCleared, pack, firstMove }) {
  const { evaluateMove } = pack
  const [draft, setDraft] = useState('')
  const [hint, setHint] = useState(null)
  const [cleared, setCleared] = useState(false)
  const input = useRef(null)
  const clearDialog = useRef(null)
  const pendingFocus = useRef(null)
  const current = steps.at(-1).value
  const note = steps.at(-1).note
  const moves = steps.length - 1
  const matched = sameValue(current, level.target)
  const path = useMemo(() => solutionPath(level, evaluateMove), [level, evaluateMove])
  const stateVariable = typeof current === 'string' ? 's' : pack.stateVariable
  const { next, concepts } = levelHelp(path, current, moves, stateVariable, matched)
  const nextConcept = concepts.find(({ operation }) => operation === next?.operation)
  let shownFeedback = feedback
  if (cleared || (matched && feedback.kind !== 'error')) {
    const message = cleared
      ? 'Level cleared in ' + moves + (moves === 1 ? ' move.' : ' moves.')
      : 'Target matched. Submit the level to clear it.'
    shownFeedback = { kind: 'success', message: message + (note ? ' ' + note : '') }
  }

  useLayoutEffect(() => {
    if (pendingFocus.current === null) return
    const selection = pendingFocus.current
    pendingFocus.current = null
    if (!cleared) {
      input.current.focus()
      if (selection.length) input.current.setSelectionRange(...selection)
    }
  })

  function runMove(event) {
    event.preventDefault()
    if (cleared) return
    const result = evaluateMove(draft, current)
    if (!result.ok) {
      setFeedback({ kind: 'error', message: result.error })
      input.current.focus()
      return
    }
    const value = result.value
    const type = pythonType(value)
    const expression = draft.trim()
    setSteps([...steps, { expression, value, note: result.note }])
    setDraft('')
    setHint(null)
    let message = 'Move applied.'
    if (sameValue(value, current)) message = 'The value is unchanged. Try a different move.'
    else if (type !== pythonType(current)) message = 'Type changed from ' + pythonType(current) + ' to ' + type + '.'
    if (type !== pythonType(level.target)) message += ' The target is ' + pythonType(level.target) + '.'
    setFeedback({ kind: 'info', message: result.note ? result.note + ' ' + message : message })
    input.current.focus()
  }

  function submitLevel() {
    if (!matched) {
      setFeedback({ kind: 'mismatch', message: describeMismatch(current, level.target) })
      return
    }
    setCleared(true)
    setHint(null)
    onCleared()
    clearDialog.current.showModal()
  }

  function undo() {
    pendingFocus.current = []
    setSteps(steps.slice(0, -1))
    setHint(null)
    setCleared(false)
    setFeedback({ kind: 'neutral', message: 'Undid ' + steps.at(-1).expression + '.' })
  }

  function reset() {
    pendingFocus.current = []
    setSteps(startLevel(level))
    setHint(null)
    setCleared(false)
    setFeedback(firstMove)
    setDraft('')
  }

  function insert(expression, concept) {
    const placeholder = concept && /\b(?:start|index|item|items|prefix|suffix|old|separator|text)\b(?!\s*\()|\bprecision(?=f)/.exec(expression)
    const selection = placeholder
      ? [placeholder.index, placeholder.index + placeholder[0].length]
      : [expression.length, expression.length]
    if (draft === expression) {
      input.current.focus()
      input.current.setSelectionRange(...selection)
    } else {
      pendingFocus.current = selection
    }
    setDraft(expression)
    setFeedback(concept?.usedFor ? { kind: 'neutral', message: concept.usedFor } : firstMove)
  }

  return (
    <>
      <section className="board" aria-labelledby="level-title">
        <div className="level-heading">
          <div>
            {level.track && <p className="track">{level.track}</p>}
            <h2 id="level-title">{level.title}</h2>
            {level.description && <p className="muted goal">{level.description}</p>}
          </div>
          <p className="move-counter">
            Moves <strong>{moves}</strong>
            {level.par !== undefined && <span> / Par {level.par}</span>}
          </p>
        </div>

        <div className="states" data-matched={matched || undefined}>
          <StateCard label={<>Current state <code>{stateVariable}</code></>} value={current} />
          <span className="state-arrow" aria-hidden="true">→</span>
          <StateCard label="Target output" value={level.target} target />
        </div>

        <form className="editor" onSubmit={runMove}>
          <div className="editor-heading">
            <label htmlFor="move">Type your next Python move</label>
            <div className="actions">
              <button type="button" className="button secondary" onClick={undo} disabled={!moves}>Undo</button>
              <button type="button" className="button secondary" onClick={reset}>Reset</button>
            </div>
          </div>
          <div className="input-row">
            <input
              id="move"
              ref={input}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Enter a Python expression"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={cleared}
              aria-invalid={!cleared && feedback.kind === 'error'}
              aria-describedby="move-feedback"
            />
            <button className="button primary" type="submit" disabled={cleared}>Run Move</button>
          </div>
          <p className={'feedback ' + shownFeedback.kind} id="move-feedback" role="status">
            {shownFeedback.message}
          </p>
          <div className="attempt-actions">
            {!matched && (next || concepts.length > 0) && (
              <button
                type="button"
                className="button secondary hint-toggle"
                aria-expanded={Boolean(hint)}
                aria-controls="move-hint"
                onClick={() => setHint(hint ? null : 'concept')}
              >
                {hint ? 'Hide Hint' : 'Show Hint'}
              </button>
            )}
            <button
              type="button"
              className={'button submit-level' + (matched ? ' submit-ready' : '')}
              onClick={cleared ? nextLevel ?? (() => clearDialog.current.showModal()) : submitLevel}
            >
              {cleared ? nextLevel ? 'Next Level →' : 'View Result' : 'Submit Level'}
            </button>
          </div>
          {!matched && (next || concepts.length > 0) && (
            <div className="hint-content" id="move-hint" hidden={!hint}>
              <p>{nextConcept?.usedFor ?? 'Use the examples below to choose an operation for the current value.'}</p>
              {next && hint !== 'answer' && (
                <button type="button" className="button secondary" onClick={() => setHint('answer')}>Reveal Exact Move</button>
              )}
              {next && hint === 'answer' && (
                <div className="actions">
                  <code>{next.expression}</code>
                  <button type="button" className="button secondary" onClick={() => insert(next.expression)}>Insert Move</button>
                </div>
              )}
            </div>
          )}
        </form>

        <Trace steps={steps} matched={matched} />
      </section>

      <ConceptCards heading="Concepts for this level" concepts={concepts} onInsert={cleared ? undefined : insert} />
      <LevelClearDialog dialogRef={clearDialog} title={level.title} moves={moves} par={level.par} nextLevel={nextLevel} />
    </>
  )
}

function Game({ pack, dialogRef, completed, onCleared }) {
  const { concepts, levels } = pack
  const firstMove = { kind: 'neutral', message: 'Use the variable on the current state card in your move.' }
  const [index, setIndex] = useState(0)
  const [steps, setSteps] = useState(() => levels.length ? startLevel(levels[0]) : [])
  const [feedback, setFeedback] = useState(firstMove)
  const solvedLevels = completed ?? new Set()
  const level = levels[index]

  function isUnlocked(levelIndex) {
    return levelIndex === 0 || solvedLevels.has(levelIndex - 1)
  }

  function selectLevel(next) {
    if (next === index || !levels[next] || !isUnlocked(next)) return
    setIndex(next)
    setSteps(startLevel(levels[next]))
    setFeedback(firstMove)
  }

  return (
    <>
      <div className="level-selector">
        <div className="selector-heading">
          <h2>Levels</h2>
          <p className="progress">{solvedLevels.size} / {levels.length} solved</p>
        </div>
        {levels.length > 0 && (
          <nav className="level-buttons" aria-label="Level selector">
            {levels.map((entry, levelIndex) => {
              const locked = !isUnlocked(levelIndex)
              const solved = solvedLevels.has(levelIndex)
              const unlockHint = 'Clear level ' + levelIndex + ' to unlock.'
              const status = locked ? ', locked. ' + unlockHint : solved ? ', solved' : ''
              return (
                <button
                  key={levelIndex}
                  type="button"
                  className={solved ? 'level-button solved' : 'level-button'}
                  aria-current={levelIndex === index ? 'step' : undefined}
                  aria-label={'Level ' + (levelIndex + 1) + status}
                  title={locked ? unlockHint : entry.title}
                  disabled={locked}
                  onClick={() => selectLevel(levelIndex)}
                >
                  {levelIndex + 1}
                  {locked && <span aria-hidden="true"> 🔒</span>}
                  {solved && <span aria-hidden="true"> ✓</span>}
                </button>
              )
            })}
          </nav>
        )}
      </div>
      {level ? (
        <LevelBoard
          key={index}
          level={level}
          steps={steps}
          setSteps={setSteps}
          feedback={feedback}
          setFeedback={setFeedback}
          pack={pack}
          firstMove={firstMove}
          onCleared={() => onCleared(index)}
          nextLevel={index < levels.length - 1 ? () => selectLevel(index + 1) : undefined}
        />
      ) : (
        <>
          <p className="board">This pack has no levels.</p>
          <ConceptCards heading="Concepts in this pack" concepts={concepts} />
        </>
      )}
      <ConceptReference concepts={concepts} dialogRef={dialogRef} />
    </>
  )
}

export default function App() {
  const [pastedPacks, setPastedPacks] = useState([])
  const [completed, setCompleted] = useState({})
  const [selected, setSelected] = useState(
    builtInPacks.find(({ id }) => id === defaultPackId)?.id ?? builtInPacks[0]?.id ?? '',
  )
  const referenceDialog = useRef(null)
  const packDialog = useRef(null)
  const nextPackId = useRef(0)
  const packs = [...builtInPacks, ...pastedPacks]
  const active = packs.find(({ id }) => id === selected)

  function loadPastedPack(pack) {
    const entry = { id: 'pasted-' + ++nextPackId.current, pack }
    setPastedPacks((previous) => [...previous, entry])
    setSelected(entry.id)
  }

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>PyBasic <span>Tactics</span></h1>
          <p className="muted">Learn Python one transformation at a time.</p>
        </div>
        <div className="pack-controls">
          {packs.length > 0 && (
            <div className="pack-label">
              <label htmlFor="concept-pack">Concept pack</label>
              <select id="concept-pack" value={selected} onChange={(event) => setSelected(event.target.value)}>
                {packs.map(({ id, pack }) => <option key={id} value={id}>{pack.title}</option>)}
              </select>
            </div>
          )}
          <button className="button primary" onClick={() => packDialog.current.showModal()}>Paste JSON</button>
          <button className="button secondary" onClick={() => referenceDialog.current?.showModal()} disabled={!active}>Concept Reference</button>
        </div>
      </header>

      <main>
        {packErrors.map((error) => <p className="feedback error load-error" key={error}>{error}</p>)}
        {active ? (
          <Game
            key={selected}
            pack={active.pack}
            dialogRef={referenceDialog}
            completed={completed[selected]}
            onCleared={(index) => setCompleted((previous) => ({
              ...previous,
              [selected]: new Set(previous[selected]).add(index),
            }))}
          />
        ) : <p className="board">Paste a JSON concept pack to play.</p>}
      </main>
      <PackDialog dialogRef={packDialog} onLoad={loadPastedPack} />
    </div>
  )
}
