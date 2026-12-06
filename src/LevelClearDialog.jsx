const sparkColors = ['#b4f67b', '#f0d575', '#69e9da', '#efffa3']
const sparks = Array.from({ length: 24 }, (_, index) => {
  const angle = index * Math.PI / 12
  const distance = 92 + (index % 5) * 16
  return {
    '--spark-x': Math.round(Math.cos(angle) * distance) + 'px',
    '--spark-y': Math.round(Math.sin(angle) * distance) + 'px',
    '--spark-turn': (angle * 180 / Math.PI + 110) + 'deg',
    '--spark-color': sparkColors[index % sparkColors.length],
  }
})

export default function LevelClearDialog({ dialogRef, title, moves, par, nextLevel }) {
  const performance = par === undefined || moves > par
    ? 'Target matched'
    : moves === par ? 'On par' : (par - moves) + ' under par'

  function advance() {
    dialogRef.current.close()
    nextLevel()
  }

  return (
    <dialog className="clear-dialog" ref={dialogRef} aria-labelledby="clear-title" aria-describedby="clear-level-name">
      <div className="clear-content">
        <div className="clear-emblem" aria-hidden="true">
          <div className="clear-ring" />
          <div className="clear-sparks">
            {sparks.map((style, index) => <span key={index} style={style} />)}
          </div>
          <div className="clear-medal"><span>✓</span></div>
        </div>
        <h2 className="clear-title" id="clear-title">Level Cleared!</h2>
        <p className="clear-level-name" id="clear-level-name">{title}</p>
        <dl className="clear-stats">
          <div><dt>Moves</dt><dd>{moves}</dd></div>
          {par !== undefined && <div><dt>Par</dt><dd>{par}</dd></div>}
          <div><dt>Result</dt><dd>{performance}</dd></div>
        </dl>
        <form method="dialog" className="clear-actions">
          {nextLevel && (
            <button type="button" className="button clear-primary" onClick={advance}>Next Level <span aria-hidden="true">→</span></button>
          )}
          <button className={'button ' + (nextLevel ? 'secondary' : 'clear-primary')}>Review Moves</button>
        </form>
      </div>
    </dialog>
  )
}
