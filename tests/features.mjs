// Checks for the column level work: value case, short category forms, empty
// cells, and the split and merge helpers. No browser needed.

import { DEFAULT_OPTIONS, cleanTable } from '../src/lib/clean.js';
import { mergeColumns, sortRows, splitColumn } from '../src/lib/structure.js';

let failures = 0;

function eq(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${label}: ${a}`);
    return;
  }
  failures += 1;
  console.log(`FAIL ${label}: got ${a}, expected ${e}`);
}

const withOptions = (extra) => ({ ...DEFAULT_OPTIONS, ...extra });

// Values that differ only by case become one spelling: the one used most often.
const caseRun = cleanTable(
  [
    ['City', 'n'],
    ['Cairo', '1'],
    ['cairo', '2'],
    ['Cairo', '3'],
    ['CAIRO', '4'],
    ['Giza', '5']
  ],
  { hasHeader: true }
);
eq('case: cells rewritten', caseRun.report.changes.case, 2);
eq('case: column now reads one way', caseRun.rows.map((row) => row[0]), ['Cairo', 'Cairo', 'Cairo', 'Cairo', 'Giza']);
eq('case: one merged group', caseRun.report.caseVariants.length, 1);
eq('case: the variants it merged', caseRun.report.caseVariants[0].variants.map((item) => item.value).sort(), ['CAIRO', 'cairo']);
eq('case: the spelling kept', caseRun.report.caseVariants[0].canonical, 'Cairo');

// A short form of a category becomes the category, when there is only one candidate.
const categoryRun = cleanTable(
  [
    ['Sex', 'n'],
    ['Male', '1'],
    ['Male', '2'],
    ['Male', '3'],
    ['M', '4'],
    ['Female', '5'],
    ['Female', '6'],
    ['F', '7']
  ],
  { hasHeader: true }
);
eq('category: short forms mapped', categoryRun.rows.map((row) => row[0]), ['Male', 'Male', 'Male', 'Male', 'Female', 'Female', 'Female']);
eq(
  'category: reported',
  categoryRun.report.categoryMaps.map((item) => `${item.from} to ${item.to}`).sort(),
  ['F to Female', 'M to Male']
);

// A short form that could mean two things is left alone and flagged.
const ambiguousRun = cleanTable(
  [
    ['Status', 'n'],
    ['Active', '1'],
    ['Archived', '2'],
    ['A', '3'],
    ['Active', '4']
  ],
  { hasHeader: true }
);
eq('category: ambiguous short form left alone', ambiguousRun.rows[2][0], 'A');
eq('category: ambiguous short form flagged', ambiguousRun.report.flags.some((flag) => flag.value === 'A'), true);

// Empty cells stay empty unless the user picks otherwise.
const missRows = [
  ['Name', 'Score'],
  ['Ali', ''],
  ['Sara', '5'],
  ['', '7']
];
const kept = cleanTable(missRows, { hasHeader: true });
eq('empty: kept by default', kept.report.rowsOut, 3);
eq('empty: nothing reported', kept.report.missingActions.length, 0);

const filled = cleanTable(missRows, { hasHeader: true, options: withOptions({ missing: { Score: { action: 'fill', value: '0' } } }) });
eq('empty: filled value', filled.rows[0][1], '0');
eq('empty: filled count', filled.report.missingActions[0].count, 1);
eq('empty: fill reported with its value', filled.report.missingActions[0].value, '0');
eq('empty: missing recounted', filled.report.columns.find((column) => column.name === 'Score').missingAfter, 0);

const dropped = cleanTable(missRows, { hasHeader: true, options: withOptions({ missing: { Name: { action: 'drop' } } }) });
eq('empty: rows dropped', dropped.report.rowsOut, 2);
eq('empty: drop reported', dropped.report.missingActions[0].action, 'drop');
eq('empty: missing recounted after drop', dropped.report.columns.find((column) => column.name === 'Name').missingAfter, 0);

// Splitting and merging columns.
const header = ['Name', 'City'];
const rows = [
  ['Ali Hassan', 'Cairo'],
  ['Sara Nabil', 'Giza']
];
const split = splitColumn(header, rows, { column: 'Name', separator: ' ' });
eq('split: header', split.header, ['Name 1', 'Name 2', 'City']);
eq('split: rows', split.rows, [['Ali', 'Hassan', 'Cairo'], ['Sara', 'Nabil', 'Giza']]);

const merged = mergeColumns(header, rows, { first: 'Name', second: 'City', separator: ', ' });
eq('merge: header', merged.header, ['Name', 'City', 'Name and City']);
eq('merge: row', merged.rows[0], ['Ali Hassan', 'Cairo', 'Ali Hassan, Cairo']);
eq('merge: a blank side does not leave a stray separator', mergeColumns(header, [['Ali', '']], { first: 'Name', second: 'City', separator: ', ' }).rows[0][2], 'Ali');

// Sorting rows by one column, as numbers or as letters.
const sortHeader = ['Name', 'Total'];
const sortRowsIn = [
  ['Sara', '120'],
  ['Ali', '9'],
  ['', '5'],
  ['nour', ''],
  ['Mona', '1000'],
  ['Hany', 'n/a']
];

const byNumber = sortRows(sortHeader, sortRowsIn, { column: 'Total', kind: 'number', direction: 'asc' });
eq('sort numbers: ascending', byNumber.rows.map((row) => row[1]), ['5', '9', '120', '1000', 'n/a', '']);
eq('sort numbers: blanks last and non numbers after the numbers', byNumber.rows.slice(4).map((row) => row[0]), ['Hany', 'nour']);
eq('sort numbers: rows moved counted ascending', byNumber.moved, 5);
eq('sort numbers: lowest first', byNumber.label, 'lowest first');

const byNumberDesc = sortRows(sortHeader, sortRowsIn, { column: 'Total', kind: 'number', direction: 'desc' });
eq('sort numbers: descending', byNumberDesc.rows.map((row) => row[1]), ['1000', '120', '9', '5', 'n/a', '']);
eq('sort numbers: highest first', byNumberDesc.label, 'highest first');
eq('sort numbers: rows moved counted descending', byNumberDesc.moved, 6);

const byLetters = sortRows(sortHeader, sortRowsIn, { column: 'Name', kind: 'text', direction: 'asc' });
eq('sort letters: ascending ignores case', byLetters.rows.map((row) => row[0]), ['Ali', 'Hany', 'Mona', 'nour', 'Sara', '']);
eq('sort letters: A to Z', byLetters.label, 'A to Z');

const byLettersDesc = sortRows(sortHeader, sortRowsIn, { column: 'Name', kind: 'text', direction: 'desc' });
eq('sort letters: descending', byLettersDesc.rows.map((row) => row[0]), ['Sara', 'nour', 'Mona', 'Hany', 'Ali', '']);
eq('sort letters: blanks last either way', byLettersDesc.rows[5][0], '');
eq('sort: a column that is not there does nothing', sortRows(sortHeader, sortRowsIn, { column: 'Gone', kind: 'text' }), null);

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nall feature checks passed');
