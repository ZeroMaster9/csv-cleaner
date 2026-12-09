// Profiling: what the file looks like now, and which problems would hurt an
// analysis most. Read only. Nothing here changes a value.

import { parseDate, parseNumber } from './values.js';

const SEVERITY_WEIGHT = { high: 3, medium: 2, low: 1 };

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function numbersOf(values) {
  const out = [];
  values.forEach((value, position) => {
    const parsed = parseNumber(value);
    if (parsed.ok) out.push({ value: parsed.value, position });
  });
  return out;
}

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * q;
  const base = Math.floor(position);
  const rest = position - base;
  if (sorted[base + 1] === undefined) return sorted[base];
  return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
}

function numericProfile(values, rowNumbers) {
  const points = numbersOf(values);
  if (!points.length) return null;
  const sorted = points.map((point) => point.value).sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;
  const outliers = points
    .filter((point) => point.value < lower || point.value > upper)
    .map((point) => ({ row: rowNumbers[point.position], value: point.value }));

  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const buckets = 8;
  const span = max - min || 1;
  const histogram = Array.from({ length: buckets }, (_, index) => ({
    from: min + (span / buckets) * index,
    to: min + (span / buckets) * (index + 1),
    count: 0
  }));
  for (const value of sorted) {
    const index = Math.min(buckets - 1, Math.floor(((value - min) / span) * buckets));
    histogram[index].count += 1;
  }

  return {
    count: points.length,
    min,
    max,
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    median: quantile(sorted, 0.5),
    q1,
    q3,
    lower,
    upper,
    outliers,
    histogram
  };
}

function dateProfile(values) {
  const dates = [];
  for (const value of values) {
    const parsed = parseDate(value);
    if (parsed.ok) dates.push(parsed.text.slice(0, 10));
  }
  if (!dates.length) return null;
  const sorted = [...dates].sort();
  const byMonth = new Map();
  for (const date of sorted) {
    const month = date.slice(0, 7);
    byMonth.set(month, (byMonth.get(month) || 0) + 1);
  }
  return {
    count: sorted.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    byMonth: [...byMonth.entries()].sort().map(([month, count]) => ({ month, count }))
  };
}

function buildIssues(profile, report) {
  const issues = [];
  const rowCount = profile.rowCount || 1;

  const add = (issue) => issues.push(issue);

  if (report.duplicates > 0) {
    const share = report.duplicates / rowCount;
    add({
      severity: share > 0.05 ? 'high' : 'medium',
      title: `${plural(report.duplicates, 'duplicate row')}`,
      detail: 'The same order counted twice inflates every total. They were removed.',
      column: null,
      count: report.duplicates
    });
  }

  if (report.duplicatesByKey.removed > 0) {
    add({
      severity: 'medium',
      title: `${plural(report.duplicatesByKey.removed, 'row')} shared a key`,
      detail: `Repeated values in ${report.duplicatesByKey.columns.join(', ')}. They were removed, first one kept.`,
      column: report.duplicatesByKey.columns.join(', '),
      count: report.duplicatesByKey.removed
    });
  }

  for (const column of profile.columns) {
    if (column.filled === 0) continue;
    const share = column.rows ? column.missing / column.rows : 0;
    if (column.missing > 0 && share >= 0.5) {
      add({
        severity: 'high',
        title: `${column.name} is ${Math.round(share * 100)}% empty`,
        detail: 'Too little to group or average on. Treat it as unusable unless the gaps can be filled from elsewhere.',
        column: column.name,
        count: column.missing
      });
    } else if (column.missing > 0 && share >= 0.1) {
      add({
        severity: 'medium',
        title: `${column.name} is ${Math.round(share * 100)}% empty`,
        detail: 'Enough gaps to skew a total or a group average. Check whether the blanks mean zero or unknown.',
        column: column.name,
        count: column.missing
      });
    }

    if (column.filled >= 2 && column.distinct === 1) {
      add({
        severity: 'medium',
        title: `${column.name} holds one value only`,
        detail: 'A column with a single value cannot explain anything. It is safe to drop from an analysis.',
        column: column.name,
        count: column.filled
      });
    }

    if (column.type === 'mixed') {
      add({
        severity: 'high',
        title: `${column.name} mixes types`,
        detail: `Only ${Math.round(column.match * 100)}% of its values agree on a type, so a spreadsheet or a model will read some rows differently from others.`,
        column: column.name,
        count: column.rows - column.missing
      });
    }

    if (column.numeric && column.numeric.outliers.length) {
      add({
        severity: column.numeric.outliers.length > column.rows * 0.05 ? 'medium' : 'low',
        title: `${plural(column.numeric.outliers.length, 'outlier')} in ${column.name}`,
        detail: 'Values outside 1.5 x the interquartile range. Flagged, not removed, because a real large order looks the same as a typo.',
        column: column.name,
        count: column.numeric.outliers.length
      });
    }
  }

  const flaggedColumns = new Map();
  for (const flag of report.flags) {
    flaggedColumns.set(flag.column, (flaggedColumns.get(flag.column) || 0) + 1);
  }
  for (const [column, count] of flaggedColumns) {
    add({
      severity: 'medium',
      title: `${plural(count, 'value')} in ${column} could not be read`,
      detail: 'Left exactly as they were. Look at them before you rely on that column.',
      column,
      count
    });
  }

  if (report.ragged.length) {
    add({
      severity: 'medium',
      title:
        report.ragged.length === 1 ? '1 row does not line up' : `${report.ragged.length} rows do not line up`,
      detail: 'Rows with more or fewer cells than the header. The empty cells were padded so nothing shifts sideways.',
      column: null,
      count: report.ragged.length
    });
  }

  if (report.extraColumns > 0) {
    add({
      severity: 'low',
      title: `${report.extraColumns} extra column${report.extraColumns > 1 ? 's' : ''} appeared`,
      detail: 'A row carried more cells than the header names. The extra values are kept in added columns rather than dropped.',
      column: null,
      count: report.extraColumns
    });
  }

  return issues
    .map((issue) => ({ ...issue, score: SEVERITY_WEIGHT[issue.severity] * 1000 + issue.count }))
    .sort((a, b) => b.score - a.score)
    .map(({ score, ...issue }) => issue);
}

export function profileTable(header, rows, report) {
  const rowCount = rows.length;
  const rowNumbers = rows.map((_, index) => index + 2);
  const columns = header.map((name, index) => {
    const values = rows.map((row) => row[index] || '');
    const filled = values.filter((value) => value !== '');
    const counts = new Map();
    for (const value of filled) counts.set(value, (counts.get(value) || 0) + 1);
    const stat = report.columns[index] || {};

    const column = {
      name,
      index,
      type: stat.typeAfter || 'text',
      match: stat.matchAfter || 0,
      rows: rowCount,
      filled: filled.length,
      missing: rowCount - filled.length,
      distinct: counts.size,
      top: [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([value, count]) => ({ value, count }))
    };

    if (column.type === 'number') column.numeric = numericProfile(values, rowNumbers);
    if (column.type === 'date') column.dates = dateProfile(values);
    return column;
  });

  const profile = {
    rowCount,
    columns,
    missingCells: report.missingAfter,
    totalCells: rowCount * header.length,
    rowsWithMissing: rows.filter((row) => row.some((cell) => cell === '')).length,
    duplicates: report.duplicates
  };
  profile.issues = buildIssues(profile, report);
  return profile;
}
