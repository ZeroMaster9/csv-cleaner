// Checks the number rewriting on its own, without a browser.
//
// The rule: only the decoration goes (currency symbols, thousands separators,
// brackets, trailing zeros). Every digit the file carried stays, so a value that
// is really a code keeps its places instead of being rounded, and a plain number
// is never touched at all.

import { classify, parseNumber } from '../src/lib/values.js';
import { cleanTable } from '../src/lib/clean.js';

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

function text(raw) {
  const parsed = parseNumber(raw);
  return parsed.ok ? parsed.text : `not a number (${parsed.reason || 'unreadable'})`;
}

function fixes(raw) {
  const parsed = parseNumber(raw);
  return parsed.ok ? Object.keys(parsed.fixes).filter((key) => parsed.fixes[key]) : [];
}

// Long decimals keep every place.
eq('eleven places kept', text('1.23456789012'), '1.23456789012');
eq('sixteen places kept', text('0.0597809849598081'), '0.0597809849598081');
eq('thirteen places kept', text('12.8634618371626'), '12.8634618371626');
eq('nineteen places kept', text('0.1234567890123456789'), '0.1234567890123456789');
eq('thirty digit integer kept', text('123456789012345678901234567890'), '123456789012345678901234567890');
eq('a plain decimal has nothing to fix', fixes('0.0597809849598081'), []);

// The decoration still goes, and each reason is counted separately.
eq('currency and separators', text('EGP 1,299.00'), '1299');
eq('currency and separators reasons', fixes('EGP 1,299.00'), ['currency', 'separators', 'zeros']);
eq('dollar sign', text('$45.678900'), '45.6789');
eq('dollar sign reasons', fixes('$45.678900'), ['currency', 'zeros']);
eq('thousands separator only', text('1,234.56'), '1234.56');
eq('thousands separator reasons', fixes('1,234.56'), ['separators']);
eq('trailing zeros only', text('480.00'), '480');
eq('trailing zeros reasons', fixes('480.00'), ['zeros']);
eq('brackets mean negative', text('(12.50)'), '-12.5');
eq('brackets reasons', fixes('(12.50)'), ['sign', 'zeros']);
eq('trailing minus means negative', text('12.5-'), '-12.5');
eq('decimal comma kept', text('12,75'), '12.75');
eq('thousands comma', text('1,234'), '1234');
eq('thousands comma reasons', fixes('1,234'), ['separators']);
eq('a comma that could be either is refused', text('1,2345'), 'not a number (could be a decimal comma or a thousands separator)');
eq('leading zeros kept', text('007'), '007');

// A leading zero settles the separator question.
eq('0.025 is a decimal', text('0.025'), '0.025');
eq('0.025 is not ambiguous', parseNumber('0.025').ambiguous === true, false);
eq('0.625 is a decimal', text('0.625'), '0.625');
eq('0,025 is a decimal comma', text('0,025'), '0.025');
eq('0.025 reads as a decimal column value', classify('0.025'), 'decimal');

// One dot is a decimal point, so these read as decimals now.
eq('1.234 reads as a decimal', text('1.234'), '1.234');
eq('3.125 reads as a decimal', text('3.125'), '3.125');
eq('1.234.567 is still thousands', text('1.234.567'), '1234567');
eq('1,234 is still thousands', text('1,234'), '1234');
eq('text is not a number', text('2 pcs'), 'not a number (unreadable)');

// End to end through the cleaner.
const rows = [
  ['value', 'label'],
  ['0.0597809849598081', 'plain'],
  ['0.025', 'leading zero'],
  ['3.125', 'ambiguous'],
  ['EGP 1,299.00', 'currency'],
  ['480.00', 'zeros'],
  ['2 pcs', 'text']
];
const { report } = cleanTable(rows, { hasHeader: true });

eq('only the decorated numbers were rewritten', report.changes.number, 2);
eq('no ambiguity flag on 0.025', report.flags.filter((flag) => flag.value === '0.025').length, 0);
eq('3.125 is not flagged at all', report.flags.filter((flag) => flag.value === '3.125').length, 0);
eq('text in a number column is still flagged', report.flags.filter((flag) => flag.value === '2 pcs').length, 1);
eq('currency fix counted', report.numberFixes.currency, 1);
eq('separators fix counted', report.numberFixes.separators, 1);
eq('trailing zeros fix counted', report.numberFixes.zeros, 2);
eq(
  'the fix list names what happened',
  report.fixes.map((fix) => fix.label),
  ['Removed currency symbols', 'Removed thousands separators', 'Dropped trailing zeros']
);

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nall number checks passed');
