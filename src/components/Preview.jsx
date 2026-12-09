import { useState } from 'react';

export default function Preview({ header, entries, rows }) {
  const [view, setView] = useState('after');
  // Splitting or merging columns happens after cleaning, so there is no single
  // "before" cell to compare those columns with. Then the table shows the result.
  const plain = !entries;
  const count = plain ? (rows ? rows.length : 0) : entries.length;
  const shown = plain ? (rows || []).slice(0, 10) : entries.slice(0, 10);

  return (
    <section className="card">
      <div className="preview-head">
        <div>
          <h2>Preview</h2>
          <p className="muted small">
            First {shown.length} of {count} rows.{' '}
            {plain
              ? 'These are the cleaned values after the column changes below.'
              : 'Highlighted cells are the ones cleaning changed.'}
          </p>
        </div>
        {!plain && (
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
        )}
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
            {shown.map((row, index) => {
              const cells = plain ? row : view === 'after' ? row.cells : row.raw;
              const before = plain ? row : row.raw;
              return (
                <tr key={plain ? index : row.fileRow}>
                  <td className="rownum">{plain ? index + 1 : row.fileRow}</td>
                  {header.map((name, column) => {
                    const value = cells[column] == null ? '' : cells[column];
                    const changed = !plain && view === 'after' && cells[column] !== before[column];
                    return (
                      <td
                        key={name}
                        className={`${changed ? 'changed' : ''} ${value === '' ? 'blank-cell' : ''}`}
                        title={changed ? `was: ${before[column] || '(blank)'}` : undefined}
                      >
                        {value === '' ? '·' : value}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
