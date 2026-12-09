// The plain text summary, written to be pasted into a message or a report.

import { DELIMITER_NAMES } from './csv.js';
import { TYPE_LABELS } from './values.js';

export function flagGroups(report) {
  const groups = new Map();
  for (const flag of report.flags) groups.set(flag.reason, (groups.get(flag.reason) || 0) + 1);
  return [...groups.entries()].sort((a, b) => b[1] - a[1]);
}

const num = (value) => new Intl.NumberFormat('en-US').format(value);
const cells = (count) => `${num(count)} ${count === 1 ? 'cell' : 'cells'}`;

export function summaryText(
  report,
  fileName = 'file.csv',
  profile = null,
  structure = [],
  sort = null,
  combine = null,
  filter = null
) {
  const lines = [];

  lines.push(`${fileName} cleaned`);
  lines.push(
    `${num(report.rowsIn)} rows read, ${num(report.rowsOut)} kept, ${num(report.columns.length)} columns. ` +
      `${num(report.duplicates)} exact duplicate rows removed, ${cells(report.cellsChanged)} changed, ` +
      `${num(report.flags.length)} values left as they were.`
  );
  lines.push('');

  lines.push('File');
  lines.push(`- Delimiter: ${DELIMITER_NAMES[report.delimiter] || report.delimiter}`);
  lines.push(`- Header row: ${report.headerDetected ? 'first row' : 'none, column names added'}`);
  lines.push(`- Byte order mark: ${report.hadBom ? 'removed' : 'none'}`);
  if (report.ragged.length) lines.push(`- Rows with the wrong number of cells: ${report.ragged.length}`);
  if (report.duplicatesByKey.removed) {
    lines.push(`- Rows repeating a key in ${report.duplicatesByKey.columns.join(', ')}: ${report.duplicatesByKey.removed} removed`);
  }
  lines.push('');

  const fixed = report.fixes || [];
  if (fixed.length) {
    lines.push('What was fixed');
    for (const fix of fixed) lines.push(`- ${fix.label}: ${cells(fix.count)}`);
    lines.push('');
  }

  if (report.caseVariants.length || report.categoryMaps.length) {
    lines.push('Values merged');
    for (const item of report.caseVariants) {
      const variants = item.variants.map((variant) => `"${variant.value}" (${variant.count})`).join(', ');
      lines.push(`- ${item.column}: ${cells(item.merged)} written as "${item.canonical}" instead of ${variants}`);
    }
    for (const item of report.categoryMaps) {
      lines.push(`- ${item.column}: "${item.from}" read as "${item.to}", ${cells(item.count)}`);
    }
    lines.push('');
  }

  if (report.missingActions.length) {
    lines.push('Empty cells');
    for (const action of report.missingActions) {
      lines.push(
        action.action === 'drop'
          ? `- ${num(action.count)} rows dropped for an empty ${action.column}`
          : `- ${cells(action.count)} in ${action.column} filled with "${action.value}"`
      );
    }
    lines.push('');
  }

  if (structure.length) {
    lines.push('Columns changed after cleaning');
    for (const item of structure) lines.push(`- ${item.label}${item.detail ? `: ${item.detail}` : ''}`);
    lines.push('');
  }

  if (combine) {
    lines.push('Second file');
    lines.push(`- ${combine.label}${combine.detail ? `: ${combine.detail}` : ''}`);
    lines.push('');
  }

  if (filter) {
    lines.push('Rows kept');
    lines.push(`- ${filter.label}: ${filter.detail}`);
    if (filter.unread) {
      const values = filter.unreadValues.map((value) => `"${value}"`).join(', ');
      const reads = filter.condition === 'before' || filter.condition === 'after' ? 'date' : 'number';
      lines.push(
        `- ${num(filter.unread)} rows left out because ${filter.column} is not a ${reads} there` +
          (values ? `: ${values}` : '')
      );
    }
    lines.push('');
  }

  if (sort) {
    lines.push('Row order');
    lines.push(
      `- Sorted by ${sort.column}, read as ${sort.kind === 'text' ? 'letters' : 'numbers'}, ${sort.label}: ` +
        `${num(sort.moved)} ${sort.moved === 1 ? 'row' : 'rows'} moved`
    );
    lines.push('');
  }

  lines.push('Columns');
  for (const column of report.columns) {
    const type = column.typeBefore === column.typeAfter
      ? TYPE_LABELS[column.typeAfter] || column.typeAfter
      : `${TYPE_LABELS[column.typeBefore] || column.typeBefore} to ${TYPE_LABELS[column.typeAfter] || column.typeAfter}`;
    lines.push(
      `- ${column.name}: ${type}, ${num(column.missingAfter)} missing, ${cells(column.changed)} changed` +
        (column.flagged ? `, ${column.flagged} flagged` : '')
    );
  }
  lines.push('');

  if (profile && profile.issues.length) {
    lines.push('Issues, worst first');
    profile.issues.forEach((issue, index) => {
      lines.push(`${index + 1}. [${issue.severity}] ${issue.title}`);
      lines.push(`   ${issue.detail}`);
    });
    lines.push('');
  }

  if (report.flags.length) {
    lines.push('Left as they were');
    for (const [reason, count] of flagGroups(report)) lines.push(`- ${count} x ${reason}`);
    for (const flag of report.flags.slice(0, 20)) {
      lines.push(`- row ${flag.row}, ${flag.column}: "${flag.value}" (${flag.reason})`);
    }
    if (report.flags.length > 20) lines.push(`- and ${report.flags.length - 20} more`);
  } else {
    lines.push('Left as they were: nothing, every value could be settled');
  }

  lines.push('');
  lines.push('Cleaned in the browser with CSV Cleaner. The file was never uploaded.');
  return lines.join('\n');
}
