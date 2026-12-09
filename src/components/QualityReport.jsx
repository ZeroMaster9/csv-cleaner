import { CHANGE_LABELS } from '../lib/clean.js';
import { NUMBER_FIX_LABELS, TYPE_LABELS } from '../lib/values.js';
import { flagGroups } from '../lib/report.js';

const number = (value) => new Intl.NumberFormat('en-US').format(value);

function typeLabel(kind) {
  return TYPE_LABELS[kind] || kind;
}

export default function QualityReport({ report }) {
  const fixed = report.fixes || [];

  const touched = report.columns.filter((column) => column.changed > 0 || column.flagged > 0);

  return (
    <div className="report">
      <div className="report-grid">
        <section className="card">
          <h2>File</h2>
          <dl className="kv">
            <div>
              <dt>Delimiter</dt>
              <dd>{report.delimiter === '\t' ? 'tab' : report.delimiter === ';' ? 'semicolon' : report.delimiter === '|' ? 'pipe' : 'comma'}</dd>
            </div>
            <div>
              <dt>Header row</dt>
              <dd>{report.headerDetected ? 'first row' : 'none, names added'}</dd>
            </div>
            <div>
              <dt>Byte order mark</dt>
              <dd>{report.hadBom ? 'removed' : 'none'}</dd>
            </div>
            <div>
              <dt>Rows</dt>
              <dd>
                {number(report.rowsIn)} in, {number(report.rowsOut)} out
              </dd>
            </div>
            <div>
              <dt>Columns</dt>
              <dd>{number(report.columns.length)}</dd>
            </div>
            <div>
              <dt>Cells changed</dt>
              <dd>{number(report.cellsChanged)}</dd>
            </div>
          </dl>
          {report.ragged.length > 0 && (
            <p className="note">
              {report.ragged.length} row{report.ragged.length > 1 ? 's' : ''} had a different number of cells
              (rows {report.ragged.slice(0, 4).map((item) => item.row).join(', ')}
              {report.ragged.length > 4 ? '...' : ''}). Short rows were padded so nothing shifts sideways.
            </p>
          )}
        </section>

        <section className="card">
          <h2>What was fixed</h2>
          {fixed.length === 0 && report.duplicates === 0 ? (
            <p className="muted">Nothing needed changing. The file was already tidy.</p>
          ) : (
            <ul className="fix-list">
              {fixed.map((fix) => (
                <li key={fix.id}>
                  <span className="fix-count">{number(fix.count)}</span>
                  <span>{fix.label}</span>
                </li>
              ))}
              {report.duplicates > 0 && (
                <li>
                  <span className="fix-count">{number(report.duplicates)}</span>
                  <span>Exact duplicate rows removed</span>
                </li>
              )}
              {report.duplicatesByKey.removed > 0 && (
                <li>
                  <span className="fix-count">{number(report.duplicatesByKey.removed)}</span>
                  <span>Rows repeating a key in {report.duplicatesByKey.columns.join(', ')} removed</span>
                </li>
              )}
              {report.missingActions.map((action) => (
                <li key={`${action.column}-${action.action}`}>
                  <span className="fix-count">{number(action.count)}</span>
                  <span>
                    {action.action === 'drop'
                      ? `rows dropped for an empty ${action.column}`
                      : `empty ${action.column} cells filled with "${action.value}"`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {report.typeChanges.length > 0 && (
            <p className="note">
              Type settled for {report.typeChanges.map((column) => column.name).join(', ')}. Each of those
              columns now reads as one type from top to bottom.
            </p>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Columns</h2>
        <div className="table-wrap">
          <table className="grid-table">
            <thead>
              <tr>
                <th>Column</th>
                <th>Type</th>
                <th>Consistency</th>
                <th className="num">Missing before</th>
                <th className="num">Missing after</th>
                <th className="num">Changed</th>
                <th className="num">Flagged</th>
              </tr>
            </thead>
            <tbody>
              {report.columns.map((column) => (
                <tr key={column.name}>
                  <td className="strong">{column.name}</td>
                  <td>
                    {column.typeBefore === column.typeAfter ? (
                      <span className="type">{typeLabel(column.typeAfter)}</span>
                    ) : (
                      <span className="type-change">
                        <span className="from">{typeLabel(column.typeBefore)}</span>
                        <span className="arrow">→</span>
                        <span className="to">{typeLabel(column.typeAfter)}</span>
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="mini-bar" title={`${Math.round(column.matchAfter * 100)}% of values share one type`}>
                      <i style={{ width: `${Math.round(column.matchAfter * 100)}%` }} />
                    </span>
                    <span className="mini-bar-label">
                      {Math.round(column.matchBefore * 100)}% → {Math.round(column.matchAfter * 100)}%
                    </span>
                  </td>
                  <td className="num">{number(column.missingBefore)}</td>
                  <td className="num">{number(column.missingAfter)}</td>
                  <td className="num">{number(column.changed)}</td>
                  <td className="num">{column.flagged ? <span className="pill warn">{number(column.flagged)}</span> : '0'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {(report.caseVariants.length > 0 || report.categoryMaps.length > 0) && (
        <section className="card">
          <h2>Values that were merged</h2>
          <p className="muted small">
            Values that only differed by case or by a short form were written one way. Every group is listed, so a
            merge you disagree with is easy to spot.
          </p>
          <ul className="merge-list">
            {report.caseVariants.map((item) => (
              <li key={`${item.column}-${item.canonical}`}>
                <strong>{item.column}</strong>: {number(item.merged)} cells written as <code>{item.canonical}</code>{' '}
                instead of {item.variants.map((variant) => `${variant.value} (${variant.count})`).join(', ')}
              </li>
            ))}
            {report.categoryMaps.map((item) => (
              <li key={`${item.column}-${item.from}`}>
                <strong>{item.column}</strong>: <code>{item.from}</code> read as <code>{item.to}</code>,{' '}
                {number(item.count)} {item.count === 1 ? 'cell' : 'cells'}
              </li>
            ))}
          </ul>
        </section>
      )}

      {touched.length > 0 && (
        <section className="card">
          <h2>Column by column</h2>
          <p className="muted small">What changed in each column, and an example of each change.</p>
          <div className="column-detail">
            {touched.map((column) => {
              const chips = [];
              for (const [id, count] of Object.entries(column.changes)) {
                if (!count) continue;
                if (id === 'number') {
                  for (const [key, label] of Object.entries(NUMBER_FIX_LABELS)) {
                    if (column.numberFixes[key]) {
                      chips.push({ key: `number-${key}`, count: column.numberFixes[key], label: label.toLowerCase() });
                    }
                  }
                } else {
                  chips.push({ key: id, count, label: (CHANGE_LABELS[id] || id).toLowerCase() });
                }
              }
              return (
                <div className="detail-card" key={column.name}>
                  <div className="detail-head">
                    <h3>{column.name}</h3>
                    {column.flagged > 0 && <span className="pill warn">{column.flagged} flagged</span>}
                  </div>
                  <div className="chips">
                    {chips.map((chip) => (
                      <span className="chip" key={chip.key}>
                        {number(chip.count)} {chip.label}
                      </span>
                    ))}
                  </div>
                  {column.examples.length > 0 && (
                    <ul className="examples">
                      {column.examples.map((example, index) => (
                        <li key={index}>
                          <code>{example.before === '' ? '(blank)' : example.before}</code>
                          <span className="arrow">→</span>
                          <code>{example.after === '' ? '(blank)' : example.after}</code>
                          <span className="why">{example.why}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card">
        <h2>Needs a look</h2>
        {report.flags.length === 0 ? (
          <p className="muted">Nothing was left unresolved. Every value could be settled one way.</p>
        ) : (
          <>
            <div className="chips">
              {flagGroups(report).map(([reason, count]) => (
                <span className="chip warn" key={reason}>
                  {count} &times; {reason}
                </span>
              ))}
            </div>
            <p className="muted small">
              These were left exactly as they arrived. A wrong guess here would be worse than a visible gap.
            </p>
            <div className="table-wrap">
              <table className="grid-table">
                <thead>
                  <tr>
                    <th className="num">Row</th>
                    <th>Column</th>
                    <th>Value</th>
                    <th>Why it was left alone</th>
                  </tr>
                </thead>
                <tbody>
                  {report.flags.slice(0, 60).map((flag, index) => (
                    <tr key={`${flag.row}-${flag.column}-${index}`}>
                      <td className="num">{flag.row}</td>
                      <td className="strong">{flag.column}</td>
                      <td>
                        <code>{flag.value === '' ? '(blank)' : flag.value}</code>
                      </td>
                      <td className="muted">{flag.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {report.flags.length > 60 && (
              <p className="note">Showing the first 60 of {report.flags.length}.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
