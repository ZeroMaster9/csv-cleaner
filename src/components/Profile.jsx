const number = (value, digits = 0) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);

const SEVERITY_LABEL = { high: 'High impact', medium: 'Medium impact', low: 'Low impact' };

function Bars({ items, total, label }) {
  const max = Math.max(...items.map((item) => item.count), 1);
  return (
    <div className="bars" role="img" aria-label={label}>
      {items.map((item, index) => (
        <div
          className="bar"
          key={index}
          style={{ height: `${Math.max(3, (item.count / max) * 100)}%` }}
          title={item.title}
        />
      ))}
    </div>
  );
}

export default function Profile({ profile, report }) {
  return (
    <div className="profile">
      <section className="card">
        <h2>Issues, worst first</h2>
        <p className="muted small">
          Ordered by how much each one would distort an average, a total or a model.
        </p>
        {profile.issues.length === 0 ? (
          <p className="muted">No problems found. This file is ready to analyse.</p>
        ) : (
          <ol className="issues">
            {profile.issues.map((issue, index) => (
              <li className={`issue ${issue.severity}`} key={`${issue.title}-${index}`}>
                <span className="issue-rank">{index + 1}</span>
                <div className="issue-body">
                  <div className="issue-title">
                    <strong>{issue.title}</strong>
                    <span className={`severity ${issue.severity}`}>{SEVERITY_LABEL[issue.severity]}</span>
                    {issue.column && <span className="chip">{issue.column}</span>}
                  </div>
                  <p className="muted">{issue.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="card">
        <h2>Shape</h2>
        <div className="shape">
          <div>
            <span className="stat-label">Rows</span>
            <span className="shape-value">{number(profile.rowCount)}</span>
          </div>
          <div>
            <span className="stat-label">Columns</span>
            <span className="shape-value">{number(profile.columns.length)}</span>
          </div>
          <div>
            <span className="stat-label">Cells</span>
            <span className="shape-value">{number(profile.totalCells)}</span>
          </div>
          <div>
            <span className="stat-label">Missing cells</span>
            <span className="shape-value">
              {number(profile.missingCells)}{' '}
              <small>{Math.round((profile.missingCells / Math.max(profile.totalCells, 1)) * 100)}%</small>
            </span>
          </div>
          <div>
            <span className="stat-label">Rows with a gap</span>
            <span className="shape-value">
              {number(profile.rowsWithMissing)}{' '}
              <small>{Math.round((profile.rowsWithMissing / Math.max(profile.rowCount, 1)) * 100)}%</small>
            </span>
          </div>
          <div>
            <span className="stat-label">Exact duplicate rows</span>
            <span className="shape-value">{number(report.duplicates)}</span>
          </div>
        </div>
      </section>

      <section className="card">
        <h2>Column profiles</h2>
        <div className="profile-grid">
          {profile.columns.map((column) => {
            const missingShare = column.rows ? column.missing / column.rows : 0;
            return (
              <div className="profile-card" key={column.name}>
                <div className="profile-head">
                  <h3>{column.name}</h3>
                  <span className="type">{column.type}</span>
                </div>

                <div className="profile-line">
                  <span className="mini-bar wide">
                    <i style={{ width: `${Math.round((1 - missingShare) * 100)}%` }} />
                  </span>
                  <span className="muted small">
                    {number(column.filled)} filled, {number(column.missing)} missing, {number(column.distinct)}{' '}
                    distinct
                  </span>
                </div>

                {column.numeric && (
                  <>
                    <div className="numeric-stats">
                      <div>
                        <span>min</span>
                        <strong>{number(column.numeric.min, 2)}</strong>
                      </div>
                      <div>
                        <span>median</span>
                        <strong>{number(column.numeric.median, 2)}</strong>
                      </div>
                      <div>
                        <span>mean</span>
                        <strong>{number(column.numeric.mean, 2)}</strong>
                      </div>
                      <div>
                        <span>max</span>
                        <strong>{number(column.numeric.max, 2)}</strong>
                      </div>
                    </div>
                    <Bars
                      label={`Distribution of ${column.name}`}
                      items={column.numeric.histogram.map((bucket) => ({
                        count: bucket.count,
                        title: `${number(bucket.from, 2)} to ${number(bucket.to, 2)}: ${bucket.count} values`
                      }))}
                    />
                    {column.numeric.outliers.length > 0 && (
                      <p className="muted small">
                        {column.numeric.outliers.length} outliers outside{' '}
                        {number(column.numeric.lower, 2)} to {number(column.numeric.upper, 2)}. Flagged, kept.
                        First at row {column.numeric.outliers[0].row} ({number(column.numeric.outliers[0].value, 2)}).
                      </p>
                    )}
                  </>
                )}

                {column.dates && (
                  <>
                    <p className="muted small">
                      {column.dates.min} to {column.dates.max}, {number(column.dates.count)} dates
                    </p>
                    <Bars
                      label={`Dates in ${column.name} by month`}
                      items={column.dates.byMonth.map((month) => ({
                        count: month.count,
                        title: `${month.month}: ${month.count}`
                      }))}
                    />
                    <div className="axis">
                      <span>{column.dates.byMonth[0].month}</span>
                      <span>{column.dates.byMonth[column.dates.byMonth.length - 1].month}</span>
                    </div>
                  </>
                )}

                {!column.numeric && !column.dates && column.top.length > 0 && (
                  <div className="values">
                    {column.top.map((entry) => (
                      <div className="value-row" key={entry.value}>
                        <span className="value-label" title={entry.value}>
                          {entry.value === '' ? '(blank)' : entry.value}
                        </span>
                        <span className="value-bar">
                          <i style={{ width: `${Math.round((entry.count / Math.max(column.filled, 1)) * 100)}%` }} />
                        </span>
                        <span className="value-count">{number(entry.count)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
