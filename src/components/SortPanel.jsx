// Row order: sort the cleaned rows by one column, read as numbers or as
// letters, ascending or descending. Like the other panels, picking a column
// only stages the choice: nothing moves until Apply is pressed, and Reset puts
// the rows back in the order the file had.

export default function SortPanel({ header, sort, onSort, onApply, onReset, pending, applied }) {
  return (
    <section className="card panel">
      <h2>Sort rows</h2>
      <p className="muted small">
        Puts the cleaned rows in order by one column. Numbers compare by value, letters compare A to Z. Blank cells
        stay at the end either way. Nothing moves until you press Apply.
      </p>

      <div className="panel-row">
        <span className="panel-name">Sort by</span>
        <select
          aria-label="Column to sort by"
          value={sort.column}
          onChange={(event) => onSort({ ...sort, column: event.target.value })}
        >
          <option value="">No column</option>
          {header.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <div className="panel-row">
        <span className="panel-name">Order</span>
        <select
          aria-label="Sort as numbers or letters"
          value={sort.kind}
          onChange={(event) => onSort({ ...sort, kind: event.target.value })}
        >
          <option value="number">Numbers</option>
          <option value="text">Letters</option>
        </select>
        <select
          aria-label="Sort direction"
          value={sort.direction}
          onChange={(event) => onSort({ ...sort, direction: event.target.value })}
        >
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </div>

      <div className="panel-actions">
        <span className="muted small">{pending ? 'Choices not applied yet' : ''}</span>
        <button className="btn primary small" type="button" onClick={onApply} disabled={!pending} aria-label="Apply sort">
          Apply
        </button>
      </div>

      {applied && (
        <>
          <ul className="applied-list">
            <li>
              <strong>Sorted by {applied.column}</strong>
              {`: ${applied.kind === 'text' ? 'letters' : 'numbers'}, ${applied.label}, ${applied.moved} ${
                applied.moved === 1 ? 'row' : 'rows'
              } moved`}
            </li>
          </ul>
          <button className="btn ghost small" type="button" onClick={onReset}>
            Reset order
          </button>
        </>
      )}
    </section>
  );
}
