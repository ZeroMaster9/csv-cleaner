// Keeping only the rows that match one condition on one column. The condition
// is read on the cleaned values: letters compare without regard to case,
// numbers only when the cell is a plain number, dates only when the cell is a
// real YYYY-MM-DD date. A cell the condition cannot be read on is never forced
// to one side: that row is left out and counted apart, with the values that
// stopped it.

export const FILTER_CONDITIONS = [
  { id: 'is', label: 'is', reads: 'text', needsValue: true },
  { id: 'isNot', label: 'is not', reads: 'text', needsValue: true },
  { id: 'contains', label: 'contains', reads: 'text', needsValue: true },
  { id: 'notContains', label: 'does not contain', reads: 'text', needsValue: true },
  { id: 'empty', label: 'is empty', reads: 'blank', needsValue: false },
  { id: 'notEmpty', label: 'is not empty', reads: 'blank', needsValue: false },
  { id: 'more', label: 'is more than', reads: 'number', needsValue: true },
  { id: 'less', label: 'is less than', reads: 'number', needsValue: true },
  { id: 'before', label: 'is before', reads: 'date', needsValue: true },
  { id: 'after', label: 'is after', reads: 'date', needsValue: true }
];

export function conditionById(id) {
  return FILTER_CONDITIONS.find((option) => option.id === id) || null;
}

const text = (value) => String(value == null ? '' : value).trim();
const lower = (value) => text(value).toLowerCase();
const num = (value) => new Intl.NumberFormat('en-US').format(value);

// A plain number and nothing else. A cell holding "1,299" or "about 40" is not
// read as a number here, it is reported instead.
export function readNumber(value) {
  const clean = text(value).replace(/\s+/g, '');
  if (!/^[-+]?(\d+(\.\d+)?|\.\d+)$/.test(clean)) return null;
  return Number(clean);
}

// A real YYYY-MM-DD date: 2026-02-30 is not one.
export function readDate(value) {
  const clean = text(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return clean;
}

// What the value typed next to the condition has to be for the condition to be
// read at all.
export function valueReads(condition, value) {
  const rule = conditionById(condition);
  if (!rule) return false;
  if (!rule.needsValue) return true;
  const wanted = text(value);
  if (!wanted) return false;
  if (rule.reads === 'number') return readNumber(wanted) != null;
  if (rule.reads === 'date') return readDate(wanted) != null;
  return true;
}

function readsAs(rule, cell) {
  if (rule.reads === 'number') return readNumber(cell);
  if (rule.reads === 'date') return readDate(cell);
  return null;
}

function matchesText(rule, cell, wanted) {
  if (rule.id === 'is') return lower(cell) === lower(wanted);
  if (rule.id === 'isNot') return lower(cell) !== lower(wanted);
  if (rule.id === 'contains') return lower(cell).includes(lower(wanted));
  if (rule.id === 'notContains') return !lower(cell).includes(lower(wanted));
  return false;
}

export function filterRows(header, rows, { column, condition = 'is', value = '' } = {}) {
  const index = header.indexOf(column);
  const rule = conditionById(condition);
  if (index < 0 || !rule || !valueReads(condition, value)) return null;

  const wanted = text(value);
  const target = rule.needsValue ? readsAs(rule, wanted) : null;
  const keptRows = [];
  let removed = 0;
  let blank = 0;
  let unread = 0;
  const unreadValues = [];

  for (const row of rows) {
    const cell = text(row[index]);

    if (rule.reads === 'blank') {
      const isBlank = cell === '';
      if (isBlank === (rule.id === 'empty')) keptRows.push(row);
      else removed += 1;
      continue;
    }

    if (rule.reads === 'text') {
      if (matchesText(rule, cell, wanted)) keptRows.push(row);
      else removed += 1;
      continue;
    }

    // A number or a date: an empty cell has nothing to read, and a value that is
    // not one of those cannot be settled either way, so neither is forced.
    if (!cell) {
      blank += 1;
      continue;
    }
    const read = readsAs(rule, cell);
    if (read == null) {
      unread += 1;
      if (unreadValues.length < 3 && !unreadValues.includes(cell)) unreadValues.push(cell);
      continue;
    }
    const ok = rule.id === 'more' || rule.id === 'after' ? read > target : read < target;
    if (ok) keptRows.push(row);
    else removed += 1;
  }

  const parts = [`${num(keptRows.length)} of ${num(rows.length)} rows kept`];
  if (removed) parts.push(`${num(removed)} did not match`);
  if (blank) parts.push(`${num(blank)} had no value`);
  if (unread) parts.push(`${num(unread)} could not be read as a ${rule.reads === 'date' ? 'date' : 'number'}`);

  return {
    rows: keptRows,
    column,
    condition: rule.id,
    conditionLabel: rule.label,
    value: wanted,
    kept: keptRows.length,
    rowsIn: rows.length,
    removed,
    blank,
    unread,
    unreadValues,
    label: `Kept rows where ${column} ${rule.label}${rule.needsValue ? ` ${wanted}` : ''}`,
    detail: parts.join(', ')
  };
}
