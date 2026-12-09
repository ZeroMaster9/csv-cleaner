// Split one column into several, or join two into a new one. Both run on the
// cleaned rows. Picking a column or a separator only stages the choice: nothing
// changes until Apply is pressed. Both are listed under the controls, and both
// can be reset.

import { MERGE_SEPARATORS, SPLIT_SEPARATORS } from '../lib/structure.js';

export default function ColumnsPanel({ header, split, merge, onSplit, onMerge, onApply, onReset, pending, applied }) {
  return (
    <section className="card panel">
      <h2>Split or merge columns</h2>
      <p className="muted small">
        Runs after cleaning, on the cleaned values. Pick a separator; nothing is guessed. Nothing changes until you
        press Apply.
      </p>

      <div className="panel-row">
        <span className="panel-name">Split</span>
        <select
          aria-label="Column to split"
          value={split.column}
          onChange={(event) => onSplit({ ...split, column: event.target.value })}
        >
          <option value="">No column</option>
          {header.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Separator to split on"
          value={split.separator}
          onChange={(event) => onSplit({ ...split, separator: event.target.value })}
        >
          {SPLIT_SEPARATORS.map((option) => (
            <option key={option.id} value={option.id}>
              on {option.label}
            </option>
          ))}
        </select>
        {split.separator === 'custom' && (
          <input
            type="text"
            aria-label="Custom split separator"
            placeholder="separator"
            value={split.custom}
            onChange={(event) => onSplit({ ...split, custom: event.target.value })}
          />
        )}
      </div>

      <div className="panel-row">
        <span className="panel-name">Merge</span>
        <select
          aria-label="First column to merge"
          value={merge.first}
          onChange={(event) => onMerge({ ...merge, first: event.target.value })}
        >
          <option value="">No column</option>
          {header.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Second column to merge"
          value={merge.second}
          onChange={(event) => onMerge({ ...merge, second: event.target.value })}
        >
          <option value="">No column</option>
          {header.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Separator between merged values"
          value={merge.separator}
          onChange={(event) => onMerge({ ...merge, separator: event.target.value })}
        >
          {MERGE_SEPARATORS.map((option) => (
            <option key={option.id} value={option.id}>
              with {option.label}
            </option>
          ))}
        </select>
        {merge.separator === 'custom' && (
          <input
            type="text"
            aria-label="Custom merge separator"
            placeholder="separator"
            value={merge.custom}
            onChange={(event) => onMerge({ ...merge, custom: event.target.value })}
          />
        )}
      </div>

      <div className="panel-actions">
        <span className="muted small">{pending ? 'Choices not applied yet' : ''}</span>
        <button className="btn primary small" type="button" onClick={onApply} disabled={!pending} aria-label="Apply column changes">
          Apply
        </button>
      </div>

      {applied.length > 0 && (
        <>
          <ul className="applied-list">
            {applied.map((item) => (
              <li key={item.id}>
                <strong>{item.label}</strong>
                {item.detail ? `: ${item.detail}` : ''}
              </li>
            ))}
          </ul>
          <button className="btn ghost small" type="button" onClick={onReset}>
            Reset columns
          </button>
        </>
      )}
    </section>
  );
}
