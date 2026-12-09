// Combining a second file. Stacking puts its rows under this file's rows with
// the columns lined up by name; joining brings its other columns onto the rows
// that share a key. Picking a file or a mode only stages the choice: nothing is
// combined until Apply is pressed, and Reset merge takes it back out.

import { COMBINE_MODES } from '../lib/merge.js';

export default function CombinePanel({ header, combine, onPick, onChange, onApply, onReset, pending, applied }) {
  const other = combine.other;
  const shared = other ? header.filter((name) => other.header.includes(name)) : [];
  const canApply = Boolean(other) && pending && (combine.mode === 'stack' || Boolean(combine.key));

  return (
    <section className="card panel">
      <h2>Combine another file</h2>
      <p className="muted small">
        Add a second CSV and either stack its rows under this one, lining the columns up by name, or join it on a
        column both files share. The second file is cleaned the same way before it is combined. Nothing is combined
        until you press Apply.
      </p>

      <div className="panel-row">
        <span className="panel-name">Second file</span>
        <input
          type="file"
          accept=".csv,.txt,text/csv"
          aria-label="Second CSV file"
          onChange={(event) => {
            onPick(event.target.files);
            event.target.value = '';
          }}
        />
      </div>

      {other && (
        <p className="muted small">
          {other.name}: {other.rows.length} {other.rows.length === 1 ? 'row' : 'rows'}, {other.header.length}{' '}
          {other.header.length === 1 ? 'column' : 'columns'}.
        </p>
      )}

      <div className="panel-row">
        <span className="panel-name">How</span>
        <select
          aria-label="How to combine the two files"
          value={combine.mode}
          onChange={(event) => onChange({ ...combine, mode: event.target.value })}
        >
          {COMBINE_MODES.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {combine.mode === 'join' && (
          <select
            aria-label="Column to match rows on"
            value={combine.key}
            onChange={(event) => onChange({ ...combine, key: event.target.value })}
          >
            <option value="">No column</option>
            {shared.map((name) => (
              <option key={name} value={name}>
                on {name}
              </option>
            ))}
          </select>
        )}
      </div>

      {combine.mode === 'join' && other && !shared.length && (
        <p className="muted small">No column has the same name in both files, so there is nothing to join on.</p>
      )}

      <div className="panel-actions">
        <span className="muted small">{pending ? 'Choices not applied yet' : ''}</span>
        <button
          className="btn primary small"
          type="button"
          onClick={onApply}
          disabled={!canApply}
          aria-label="Apply merge"
        >
          Apply
        </button>
      </div>

      {applied && (
        <>
          <ul className="applied-list">
            <li>
              <strong>{applied.label}</strong>
              {applied.detail ? `: ${applied.detail}` : ''}
            </li>
          </ul>
          <p className="muted small">The quality report and the profile still describe the first file.</p>
          <button className="btn ghost small" type="button" onClick={onReset}>
            Reset merge
          </button>
        </>
      )}
    </section>
  );
}
