import { useState } from 'react'
import promptTemplate from '../propmt.txt?raw'
import { validatePackResponse } from './conceptPack.js'
import { fillPackPrompt } from './packPrompt.js'

export default function PackDialog({ dialogRef, onLoad }) {
  const [topics, setTopics] = useState('')
  const [levelCount, setLevelCount] = useState('9')
  const [copyStatus, setCopyStatus] = useState(null)
  const [response, setResponse] = useState('')
  const [result, setResult] = useState(null)

  async function copyPrompt(event) {
    event.preventDefault()
    if (!topics.trim()) {
      setCopyStatus({ message: 'Enter at least one topic.', kind: 'error' })
      return
    }
    const prompt = fillPackPrompt(promptTemplate, topics, levelCount)
    try {
      await navigator.clipboard.writeText(prompt)
      setCopyStatus({ message: 'Prompt copied. Paste it into your AI chat.', kind: 'success' })
    } catch {
      setCopyStatus({ message: 'Copy the generated prompt below.', kind: 'neutral', prompt })
    }
  }

  function validate(event) {
    event.preventDefault()
    setResult(validatePackResponse(response))
  }

  function load() {
    if (!result?.pack) return
    onLoad(result.pack)
    dialogRef.current.close()
  }

  return (
    <dialog
      ref={dialogRef}
      className="reference-dialog"
      aria-labelledby="pack-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="reference-content">
        <div className="reference-heading">
          <h2 id="pack-dialog-title">Paste JSON</h2>
          <form method="dialog">
            <button className="button secondary">Close</button>
          </form>
        </div>

        <form className="pack-form" onSubmit={copyPrompt}>
          <h3>Generate a pack</h3>
          <label className="pack-field">
            Topic or topics
            <textarea
              value={topics}
              onChange={(event) => {
                setTopics(event.target.value)
                setCopyStatus(null)
              }}
              placeholder="e.g. Python lists for text chunking. Practice slicing, sorting, and membership."
              rows={3}
              required
            />
          </label>
          <div className="actions prompt-actions">
            <label className="pack-field">
              Level count
              <input
                type="number"
                min="1"
                step="1"
                value={levelCount}
                onChange={(event) => {
                  setLevelCount(event.target.value)
                  setCopyStatus(null)
                }}
                required
              />
            </label>
            <button className="button secondary" type="submit">Copy Prompt</button>
          </div>
          {copyStatus && <p className={'feedback ' + copyStatus.kind} role="status">{copyStatus.message}</p>}
          {copyStatus?.prompt && (
            <label className="pack-field">
              Generated prompt
              <textarea value={copyStatus.prompt} readOnly rows={5} onFocus={(event) => event.target.select()} />
            </label>
          )}
        </form>

        <form className="pack-form response-form" onSubmit={validate}>
          <label className="pack-field">
            AI JSON response
            <textarea
              className="json-response"
              value={response}
              onChange={(event) => {
                setResponse(event.target.value)
                setResult(null)
              }}
              placeholder='{"title":"My Pack","concepts":[...],"levels":[...]}'
              rows={7}
              spellCheck={false}
              aria-invalid={Boolean(result?.errors.length)}
              aria-describedby={result ? 'pack-validation' : undefined}
            />
          </label>
          <div className="actions">
            <button className="button secondary" type="submit">Validate JSON</button>
            <button className="button primary" type="button" onClick={load} disabled={!result?.pack}>Load Pack</button>
          </div>

          {result?.errors.length > 0 && (
            <div className="feedback error" id="pack-validation" role="alert">
              <ul className="validation-errors">{result.errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
            </div>
          )}
          {result?.pack && (
            <p className="feedback success" id="pack-validation" role="status">
              {result.pack.title} is ready. Verified solutions for {result.checkedLevels} of {result.pack.levels.length} levels.
            </p>
          )}
        </form>
      </div>
    </dialog>
  )
}
