const format = (value) => new Intl.NumberFormat('en-US').format(value);

export default function Stats({ report }) {
  const items = [
    { label: 'Rows in', value: report.rowsIn },
    {
      label: 'Rows out',
      value: report.rowsOut,
      note:
        report.rowsIn > report.rowsOut
          ? `${format(report.rowsIn - report.rowsOut)} duplicate ${report.rowsIn - report.rowsOut === 1 ? 'row' : 'rows'} removed`
          : 'no duplicates found'
    },
    { label: 'Cells changed', value: report.cellsChanged },
    {
      label: 'Missing cells',
      value: report.missingAfter,
      note: `${format(report.missingBefore)} before cleaning`
    },
    {
      label: 'Needs a look',
      value: report.flags.length,
      note: report.flags.length ? 'left as they are, listed below' : 'nothing left open',
      tone: report.flags.length ? 'warn' : 'good'
    }
  ];

  return (
    <div className="stats">
      {items.map((item) => (
        <div className={`stat ${item.tone || ''}`} key={item.label}>
          <span className="stat-label">{item.label}</span>
          <span className="stat-value">{format(item.value)}</span>
          {item.note && <span className="stat-note">{item.note}</span>}
        </div>
      ))}
    </div>
  );
}
