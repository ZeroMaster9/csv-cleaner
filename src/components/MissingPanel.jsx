// Per column choices for empty cells. Nothing is filled or dropped until the
// user picks it and presses Apply, and the report says how many cells each
// choice touched.

export default function MissingPanel({ columns, policies, onChange, onApply, pending }) {
  if (!columns.length) return null;

  return (
    <section className="card panel">
      <h2>Empty cells</h2>
      <p className="muted small">
        Blanks are left alone unless you choose here. Filling or dropping is counted and listed like every other
        change. Nothing changes until you press Apply.
      </p>
      <div className="panel-rows">
        {columns.map((column) => {
          const policy = policies[column.name] || { action: 'keep', value: '' };
          return (
            <div className="panel-row" key={column.name}>
              <span className="panel-name">{column.name}</span>
              <span className="muted small">{column.missingAfter} empty</span>
              <select
                aria-label={`Empty cells in ${column.name}`}
                value={policy.action}
                onChange={(event) => onChange(column.name, { ...policy, action: event.target.value })}
              >
                <option value="keep">Keep them empty</option>
                <option value="drop">Drop those rows</option>
                <option value="fill">Fill them with</option>
              </select>
              {policy.action === 'fill' && (
                <input
                  type="text"
                  aria-label={`Value to fill ${column.name} with`}
                  placeholder="value"
                  value={policy.value}
                  onChange={(event) => onChange(column.name, { ...policy, value: event.target.value })}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="panel-actions">
        <span className="muted small">{pending ? 'Choices not applied yet' : ''}</span>
        <button className="btn primary small" type="button" onClick={onApply} disabled={!pending} aria-label="Apply empty cell changes">
          Apply
        </button>
      </div>
    </section>
  );
}
