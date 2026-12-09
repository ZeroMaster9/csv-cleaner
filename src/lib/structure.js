// Column helpers that run after cleaning: split one column into several, or join
// two of them into a new one. Neither guesses a separator, and both are reported.

export const SPLIT_SEPARATORS = [
  { id: 'comma', label: 'comma', value: ',' },
  { id: 'space', label: 'space', value: ' ' },
  { id: 'semicolon', label: 'semicolon', value: ';' },
  { id: 'dash', label: 'dash', value: '-' },
  { id: 'custom', label: 'other', value: '' }
];

export const MERGE_SEPARATORS = [
  { id: 'space', label: 'a space', value: ' ' },
  { id: 'comma', label: 'a comma and space', value: ', ' },
  { id: 'dash', label: 'a dash', value: ' - ' },
  { id: 'nothing', label: 'nothing', value: '' },
  { id: 'custom', label: 'other', value: '' }
];

export function separatorValue(options, id, custom) {
  const found = options.find((option) => option.id === id);
  if (!found) return '';
  return found.id === 'custom' ? custom : found.value;
}

export function splitColumn(header, rows, { column, separator }) {
  const index = header.indexOf(column);
  if (index < 0 || !separator) return null;
  const parts = rows.map((row) => String(row[index] == null ? '' : row[index]).split(separator));
  const width = parts.reduce((max, part) => Math.max(max, part.length), 0);
  if (width < 2) return { header, rows, labels: [], width: 0 };
  const labels = Array.from({ length: width }, (_, i) => `${column} ${i + 1}`);
  const newHeader = [...header.slice(0, index), ...labels, ...header.slice(index + 1)];
  const newRows = rows.map((row, r) => {
    const values = parts[r].map((part) => part.trim());
    while (values.length < width) values.push('');
    return [...row.slice(0, index), ...values, ...row.slice(index + 1)];
  });
  return { header: newHeader, rows: newRows, labels, width };
}

export function mergeColumns(header, rows, { first, second, separator }) {
  const a = header.indexOf(first);
  const b = header.indexOf(second);
  if (a < 0 || b < 0 || a === b) return null;
  const wanted = `${first} and ${second}`;
  const label = header.includes(wanted) ? `${wanted} (merged)` : wanted;
  const newHeader = [...header, label];
  const newRows = rows.map((row) => {
    const left = String(row[a] == null ? '' : row[a]).trim();
    const right = String(row[b] == null ? '' : row[b]).trim();
    const joined = left && right ? `${left}${separator}${right}` : left || right;
    return [...row, joined];
  });
  return { header: newHeader, rows: newRows, label };
}

// Row order: sort the cleaned rows by one column, read either as numbers or as
// letters, ascending or descending. Blank cells sit at the end either way, and
// rows that are not numbers go after the ones that are.

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

const DIRECTIONS = { asc: 'ascending', desc: 'descending' };

export function directionLabel(kind, direction) {
  if (kind === 'text') return direction === 'desc' ? 'Z to A' : 'A to Z';
  return direction === 'desc' ? 'highest first' : 'lowest first';
}

function numberValue(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return null;
  const direct = Number(text);
  if (Number.isFinite(direct)) return direct;
  const bracketed = /^\(.*\)$/.test(text);
  const digits = text.replace(/[^0-9.+-]/g, '');
  if (!/\d/.test(digits)) return null;
  const parsed = Number(digits);
  if (!Number.isFinite(parsed)) return null;
  return bracketed ? -Math.abs(parsed) : parsed;
}

export function sortRows(header, rows, { column, kind = 'number', direction = 'asc' }) {
  const index = header.indexOf(column);
  if (index < 0) return null;
  const sign = direction === 'desc' ? -1 : 1;
  const asText = kind === 'text';

  const keyed = rows.map((row, position) => {
    const raw = String(row[index] == null ? '' : row[index]).trim();
    return { row, position, raw, value: asText ? raw : numberValue(raw) };
  });

  keyed.sort((a, b) => {
    if (a.raw === '' || b.raw === '') {
      if (a.raw === '' && b.raw === '') return a.position - b.position;
      return a.raw === '' ? 1 : -1;
    }
    if (!asText && (a.value == null || b.value == null)) {
      if (a.value == null && b.value == null) return a.position - b.position;
      return a.value == null ? 1 : -1;
    }
    const order = asText ? collator.compare(a.value, b.value) * sign : (a.value - b.value) * sign;
    return order !== 0 ? order : a.position - b.position;
  });

  const sorted = keyed.map((item) => item.row);
  const moved = sorted.reduce((count, row, i) => count + (row === rows[i] ? 0 : 1), 0);
  return {
    rows: sorted,
    moved,
    kind: asText ? 'text' : 'number',
    direction: direction === 'desc' ? 'desc' : 'asc',
    label: directionLabel(kind, direction),
    reading: DIRECTIONS[direction === 'desc' ? 'desc' : 'asc']
  };
}
