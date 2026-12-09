const format = (value) => new Intl.NumberFormat('en-US').format(value);

export default function Stats({ report }) {
  const items = [
    { label: 'Rows in', value: report.rowsIn },
    {
      label: 'Rows out',
      value: report.rowsOut,
      note: (() => {
        const dropped = report.rowsIn - report.rowsOut;
        if (!dropped) return 'no rows removed';
        const duplicates = report.duplicates + report.duplicatesByKey.removed;
        const empty = dropped - duplicates;
        if (empty > 0 && duplicates > 0) return `${format(duplicates)} duplicates, ${format(empty)} empty rows removed`;
        if (empty > 0) return `${format(empty)} rows with an empty cell removed`;
        return `${format(duplicates)} duplicate ${duplicates === 1 ? 'row' : 'rows'} removed`;
      })()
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
