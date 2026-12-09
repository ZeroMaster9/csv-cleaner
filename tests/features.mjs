// Checks for the column level work: value case, short category forms, empty
// cells, and the split and merge helpers. No browser needed.

import { DEFAULT_OPTIONS, cleanTable } from '../src/lib/clean.js';
import { mergeColumns, sortRows, splitColumn } from '../src/lib/structure.js';
import { joinTables, stackTables } from '../src/lib/merge.js';
import { filterRows, readDate, readNumber } from '../src/lib/filter.js';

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

// Combining a second file: stacking lines the columns up by name, joining adds
// the other file's columns onto the rows that share a key.
const stackHeader = ['Order ID', 'Total'];
const stackRows = [
  ['ORD-1', '10'],
  ['ORD-2', '20']
];
const secondFile = { name: 'more.csv', header: ['Order ID', 'Coupon'], rows: [['ORD-3', 'SAVE'], ['ORD-4', '']] };

const stacked = stackTables(stackHeader, stackRows, secondFile);
eq('stack: header keeps the first file and adds the new column', stacked.header, ['Order ID', 'Total', 'Coupon']);
eq('stack: rows in file order with the columns lined up', stacked.rows, [
  ['ORD-1', '10', ''],
  ['ORD-2', '20', ''],
  ['ORD-3', '', 'SAVE'],
  ['ORD-4', '', '']
]);
eq('stack: rows added', stacked.addedRows, 2);
eq('stack: columns added', stacked.addedColumns, 1);
eq(
  'stack: a column only the other file has leaves the first file rows blank',
  stackTables(stackHeader, stackRows, { header: ['Coupon'], rows: [['SAVE']] }).rows[2],
  ['', '', 'SAVE']
);

const joined = joinTables(
  stackHeader,
  stackRows,
  { header: ['Order ID', 'Coupon'], rows: [['ORD-1', 'SAVE10'], ['ORD-1', 'SAVE99'], ['ORD-9', 'X']] },
  { key: 'Order ID' }
);
eq('join: header adds the other columns', joined.header, ['Order ID', 'Total', 'Coupon']);
eq('join: a matched row gets the value', joined.rows[0][2], 'SAVE10');
eq('join: the first row wins for a repeated key', joined.rows[0][2], 'SAVE10');
eq('join: a row with no match stays blank', joined.rows[1][2], '');
eq('join: rows matched counted', joined.matched, 1);
eq('join: rows with no match counted', joined.missing, 1);
eq('join: rows in the other file not used counted', joined.unused, 2);
eq(
  'join: nothing new to add does nothing',
  joinTables(stackHeader, stackRows, { header: ['Order ID'], rows: [['ORD-1']] }, { key: 'Order ID' }),
  null
);
eq('join: a key missing from one file does nothing', joinTables(stackHeader, stackRows, secondFile, { key: 'Coupon' }), null);

// Filtering rows: one condition on one column, with everything it left out
// counted, and a value the condition cannot be read on reported instead of
// forced to one side.
const filterHeader = ['Name', 'Total', 'Date'];
const filterIn = [
  ['Ali', '120', '2026-10-01'],
  ['Sara', '9', '2026-11-05'],
  ['Mona', '1000', '2026-09-20'],
  ['Hany', 'n/a', '2026-12-01'],
  ['Nour', '', 'not a date']
];

const more = filterRows(filterHeader, filterIn, { column: 'Total', condition: 'more', value: '100' });
eq('filter numbers: rows kept', more.rows.map((row) => row[0]), ['Ali', 'Mona']);
eq('filter numbers: everything left out counted', [more.kept, more.removed, more.blank, more.unread], [2, 1, 1, 1]);
eq('filter numbers: the value that could not be read', more.unreadValues, ['n/a']);
eq('filter numbers: label', more.label, 'Kept rows where Total is more than 100');
eq(
  'filter numbers: detail counted',
  more.detail,
  '2 of 5 rows kept, 1 did not match, 1 had no value, 1 could not be read as a number'
);

eq('filter numbers: less than', filterRows(filterHeader, filterIn, { column: 'Total', condition: 'less', value: '100' }).rows.map((row) => row[0]), ['Sara']);
eq('filter letters: is ignores case', filterRows(filterHeader, filterIn, { column: 'Name', condition: 'is', value: 'sara' }).rows.map((row) => row[0]), ['Sara']);
eq(
  'filter letters: is not',
  filterRows(filterHeader, filterIn, { column: 'Name', condition: 'isNot', value: 'Sara' }).rows.map((row) => row[0]),
  ['Ali', 'Mona', 'Hany', 'Nour']
);
eq(
  'filter letters: contains',
  filterRows(filterHeader, filterIn, { column: 'Name', condition: 'contains', value: 'an' }).rows.map((row) => row[0]),
  ['Hany']
);
eq(
  'filter letters: does not contain',
  filterRows(filterHeader, filterIn, { column: 'Name', condition: 'notContains', value: 'an' }).rows.map((row) => row[0]),
  ['Ali', 'Sara', 'Mona', 'Nour']
);
eq('filter empty: only the rows with nothing there', filterRows(filterHeader, filterIn, { column: 'Total', condition: 'empty' }).rows.map((row) => row[0]), ['Nour']);
eq(
  'filter not empty: the rows with something there',
  filterRows(filterHeader, filterIn, { column: 'Total', condition: 'notEmpty' }).rows.map((row) => row[0]),
  ['Ali', 'Sara', 'Mona', 'Hany']
);

const before = filterRows(filterHeader, filterIn, { column: 'Date', condition: 'before', value: '2026-10-15' });
eq('filter dates: rows before a date', before.rows.map((row) => row[0]), ['Ali', 'Mona']);
eq('filter dates: a value that is not a date counted apart', [before.unread, before.unreadValues], [1, ['not a date']]);
eq('filter dates: detail counted', before.detail, '2 of 5 rows kept, 2 did not match, 1 could not be read as a date');
eq(
  'filter dates: after',
  filterRows(filterHeader, filterIn, { column: 'Date', condition: 'after', value: '2026-10-15' }).rows.map((row) => row[0]),
  ['Sara', 'Hany']
);

eq('filter: a value that is not a number is refused', filterRows(filterHeader, filterIn, { column: 'Total', condition: 'more', value: 'lots' }), null);
eq('filter: a value that is not a date is refused', filterRows(filterHeader, filterIn, { column: 'Date', condition: 'before', value: '5 April' }), null);
eq('filter: no value at all does nothing', filterRows(filterHeader, filterIn, { column: 'Name', condition: 'is', value: '  ' }), null);
eq('filter: a column that is not there does nothing', filterRows(filterHeader, filterIn, { column: 'Gone', condition: 'is', value: 'Ali' }), null);
eq('filter: a date that does not exist is not a date', readDate('2026-02-30'), null);
eq('filter: a thousands separator is not read as a number', readNumber('1,299'), null);
eq('filter: a plain number is read', readNumber('1299.5'), 1299.5);

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nall feature checks passed');
