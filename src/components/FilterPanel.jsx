// Keeping only the rows that match a condition on one column. Like the other
// panels, picking a column, a condition or a value only stages the choice:
// nothing is filtered until Apply is pressed, and Reset filter puts every row
// back.

import { FILTER_CONDITIONS, conditionById, valueReads } from '../lib/filter.js';

export default function FilterPanel({ header, filter, onChange, onApply, onReset, pending, applied, suggestions }) {
  const rule = conditionById(filter.condition) || FILTER_CONDITIONS[0];
  const ready = Boolean(filter.column) && valueReads(rule.id, filter.value);
  const wrongValue = rule.needsValue && Boolean(filter.value) && !valueReads(rule.id, filter.value);
  const reads = rule.reads === 'date' ? 'date' : rule.reads === 'number' ? 'number' : 'value';

  return (
    <section className="card panel">
      <h2>Filter rows</h2>
      <p className="muted small">
        Keeps only the rows that match one condition on one column. Letters compare without regard to case, numbers
        and dates only when the cell holds one, and a cell that cannot be read that way is left out and counted,
        never forced to one side. Nothing is filtered until you press Apply.
      </p>

      <div className="panel-row">
        <span className="panel-name">Column</span>
        <select
          aria-label="Column to filter on"
          value={filter.column}
          onChange={(event) => onChange({ ...filter, column: event.target.value })}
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
        <span className="panel-name">Keep rows</span>
        <select
          aria-label="Filter condition"
          value={rule.id}
          onChange={(event) => onChange({ ...filter, condition: event.target.value })}
        >
          {FILTER_CONDITIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {rule.needsValue && (
          <input
            type={rule.reads === 'number' ? 'number' : rule.reads === 'date' ? 'date' : 'text'}
            aria-label="Value to keep rows on"
            placeholder={rule.reads === 'date' ? 'YYYY-MM-DD' : rule.reads === 'number' ? 'number' : 'value'}
            list={rule.reads === 'text' && suggestions.length ? 'filter-values' : undefined}
            value={filter.value}
            onChange={(event) => onChange({ ...filter, value: event.target.value })}
          />
        )}
      </div>

      {rule.reads === 'text' && suggestions.length > 0 && (
        <datalist id="filter-values">
          {suggestions.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
      )}

      {wrongValue && (
        <p className="muted small">
          {rule.reads === 'date'
            ? 'Type a date to compare with, as YYYY-MM-DD.'
            : 'Type a number to compare with, with no letters or thousands separators.'}
        </p>
      )}

      <div className="panel-actions">
        <span className="muted small">{pending ? 'Choices not applied yet' : ''}</span>
        <button className="btn primary small" type="button" onClick={onApply} disabled={!ready || !pending} aria-label="Apply filter">
          Apply
        </button>
      </div>

      {applied && (
        <>
          <ul className="applied-list">
            <li>
              <strong>{applied.label}</strong>
              {`: ${applied.detail}`}
            </li>
          </ul>
          {applied.unread > 0 && (
            <p className="muted small">
              {applied.unread} {applied.unread === 1 ? 'row was' : 'rows were'} left out because {applied.column} is
              not a {reads} there
              {applied.unreadValues.length ? `: ${applied.unreadValues.map((value) => `"${value}"`).join(', ')}` : ''}.
            </p>
          )}
          <p className="muted small">
            The quality report, the profile and the stats still describe the cleaned file, not only the rows kept.
          </p>
          <button className="btn ghost small" type="button" onClick={onReset}>
            Reset filter
          </button>
        </>
      )}
    </section>
  );
}
