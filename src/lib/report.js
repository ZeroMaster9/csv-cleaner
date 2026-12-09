// The plain text summary, written to be pasted into a message or a report.

import { DELIMITER_NAMES } from './csv.js';
import { CHANGE_LABELS } from './clean.js';
import { TYPE_LABELS } from './values.js';

export function flagGroups(report) {
  const groups = new Map();
  for (const flag of report.flags) groups.set(flag.reason, (groups.get(flag.reason) || 0) + 1);
  return [...groups.entries()].sort((a, b) => b[1] - a[1]);
}

const num = (value) => new Intl.NumberFormat('en-US').format(value);
const cells = (count) => `${num(count)} ${count === 1 ? 'cell' : 'cells'}`;

export function summaryText(report, fileName = 'file.csv', profile = null) {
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

  const fixed = report.steps
    .map((step) => ({ label: CHANGE_LABELS[step.id] || step.label, count: report.changes[step.id] || 0 }))
    .filter((step) => step.count > 0);
  if (fixed.length) {
    lines.push('What was fixed');
    for (const step of fixed) lines.push(`- ${step.label}: ${cells(step.count)}`);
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
