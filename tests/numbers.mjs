// Checks the number rewriting on its own, without a browser.
//
// The rule: only the decoration goes (currency symbols, thousands separators,
// brackets). Every digit the file carried stays, so a value that is really a
// code keeps its places instead of being rounded.

import { parseNumber, classify } from '../src/lib/values.js';

let failures = 0;

function eq(label, actual, expected) {
  if (actual === expected) {
    console.log(`ok   ${label}: ${JSON.stringify(actual)}`);
    return;
  }
  failures += 1;
  console.log(`FAIL ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}

function text(raw) {
  const parsed = parseNumber(raw);
  return parsed.ok ? parsed.text : `not a number (${parsed.reason || 'unreadable'})`;
}

eq('eleven places kept', text('1.23456789012'), '1.23456789012');
eq('seven places kept', text('12.3456789'), '12.3456789');
eq('nineteen places kept', text('0.1234567890123456789'), '0.1234567890123456789');
eq('thirty digit integer kept', text('123456789012345678901234567890'), '123456789012345678901234567890');
eq('currency and separators still go', text('EGP 1,299.00'), '1299');
eq('dollar sign and trailing zeros', text('$45.00'), '45');
eq('thousands separator with decimals', text('1,234.56'), '1234.56');
eq('trailing zeros trimmed', text('480.00'), '480');
eq('brackets mean negative', text('(12.50)'), '-12.5');
eq('trailing minus means negative', text('12.5-'), '-12.5');
eq('decimal comma kept', text('12,75'), '12.75');
eq('ambiguous 1.234 is still left alone', text('1.234'), 'not a number (could be 1.234 or 1234)');
eq('text is not a number', text('2 pcs'), 'not a number (unreadable)');
eq('leading zeros still dropped', text('007'), '7');
eq('long decimal reads as decimal', classify('0.0000001'), 'decimal');
eq('whole value with a zero reads as integer', classify('5.0'), 'integer');

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nall number checks passed');
