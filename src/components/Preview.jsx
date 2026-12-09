import { useState } from 'react';

export default function Preview({ header, entries }) {
  const [view, setView] = useState('after');
  const rows = entries.slice(0, 10);

  return (
    <section className="card">
      <div className="preview-head">
        <div>
          <h2>Preview</h2>
          <p className="muted small">
            First {rows.length} of {entries.length} rows. Highlighted cells are the ones cleaning changed.
          </p>
        </div>
        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'before'}
            className={view === 'before' ? 'active' : ''}
            onClick={() => setView('before')}
          >
            Before
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'after'}
            className={view === 'after' ? 'active' : ''}
            onClick={() => setView('after')}
          >
            After
          </button>
        </div>
      </div>

      <div className="table-wrap tall">
        <table className="grid-table preview">
          <thead>
            <tr>
              <th className="rownum">Row</th>
              {header.map((name) => (
                <th key={name}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((entry) => (
              <tr key={entry.fileRow}>
                <td className="rownum">{entry.fileRow}</td>
                {header.map((name, index) => {
                  const value = view === 'after' ? entry.cells[index] : entry.raw[index];
                  const changed = view === 'after' && entry.cells[index] !== entry.raw[index];
                  return (
                    <td
                      key={name}
                      className={`${changed ? 'changed' : ''} ${value === '' ? 'blank-cell' : ''}`}
                      title={view === 'after' ? `was: ${entry.raw[index] || '(blank)'}` : undefined}
                    >
                      {value === '' ? '·' : value}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
