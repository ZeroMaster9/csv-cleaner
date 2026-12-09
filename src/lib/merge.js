// Combining a second file: stack its rows under this one with the columns lined
// up by name, or join it on a column both files share. The second file goes
// through the same cleaning as the first before it is combined.

export const COMBINE_MODES = [
  { id: 'stack', label: 'Stack the rows' },
  { id: 'join', label: 'Join on a column' }
];

const cell = (row, index) => (row[index] == null ? '' : String(row[index]));

export function sharedColumns(header, otherHeader) {
  return header.filter((name) => otherHeader.includes(name));
}

export function stackTables(header, rows, other) {
  const columns = [...header];
  for (const name of other.header) if (!columns.includes(name)) columns.push(name);
  const lineUp = (sourceHeader, row) =>
    columns.map((name) => {
      const index = sourceHeader.indexOf(name);
      return index < 0 ? '' : cell(row, index);
    });
  const stacked = [
    ...rows.map((row) => lineUp(header, row)),
    ...other.rows.map((row) => lineUp(other.header, row))
  ];
  return {
    header: columns,
    rows: stacked,
    addedRows: other.rows.length,
    addedColumns: columns.length - header.length
  };
}

export function joinTables(header, rows, other, { key }) {
  const index = header.indexOf(key);
  const otherIndex = other.header.indexOf(key);
  if (index < 0 || otherIndex < 0) return null;
  const extra = other.header.filter((name, position) => position !== otherIndex && !header.includes(name));
  if (!extra.length) return null;

  // The first row for a key wins, so a repeated key in the second file never
  // multiplies the rows of the first.
  const lookup = new Map();
  for (const row of other.rows) {
    const value = cell(row, otherIndex).trim();
    if (value && !lookup.has(value)) lookup.set(value, row);
  }

  const used = new Set();
  let matched = 0;
  let missing = 0;
  const joined = rows.map((row) => {
    const value = cell(row, index).trim();
    const found = value ? lookup.get(value) : undefined;
    if (found) {
      matched += 1;
      used.add(value);
    } else {
      missing += 1;
    }
    return [...row, ...extra.map((name) => (found ? cell(found, other.header.indexOf(name)) : ''))];
  });

  return {
    header: [...header, ...extra],
    rows: joined,
    matched,
    missing,
    addedColumns: extra.length,
    unused: other.rows.length - used.size
  };
}
