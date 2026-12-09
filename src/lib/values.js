// Parsing for single cell values: dates, numbers and placeholder text.
// Nothing here guesses. Where a value could be read two ways the result says so,
// and the cleaner leaves the value alone and flags it.

export const PLACEHOLDERS = new Set([
  'n/a', 'na', 'n.a.', 'n.a', '-', '--', '---', '—', '–', 'null', 'nil', 'none', 'nan',
  '?', '??', 'unknown', 'tbd', 'undefined', '#n/a', 'not available', 'no data', 'n/d'
]);

const CURRENCY_RE = /(?:E£|EGP|LE|ج\.م|USD|SAR|AED|EUR|GBP|ر\.س|د\.إ|\$|€|£)/gi;

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
};

export const TYPE_LABELS = {
  number: 'number',
  integer: 'whole number',
  decimal: 'decimal',
  date: 'date',
  text: 'text',
  empty: 'empty',
  mixed: 'mixed'
};

const pad = (n) => String(n).padStart(2, '0');

// What was taken out of a number, so the report can say what actually changed
// instead of calling every rewrite a currency cleanup.
export const NUMBER_FIX_LABELS = {
  currency: 'Removed currency symbols',
  separators: 'Removed thousands separators',
  sign: 'Wrote a bracketed or trailing minus in front',
  zeros: 'Dropped trailing zeros'
};

const FIX_REASONS = {
  currency: 'currency symbol',
  separators: 'thousands separator or spaces',
  sign: 'brackets or a trailing minus',
  zeros: 'trailing zeros'
};

// The text keeps every digit the file carried, leading zeros included. Only the
// decoration goes: currency symbols, thousands separators and brackets. Trailing
// zeros after the decimal point are dropped because they add nothing, and nothing
// else is touched, so a code like 1.23456789012 keeps all of its places and is
// never rounded.
function formatNumber(normalised, negative) {
  let whole = normalised;
  let fraction = '';
  const dot = normalised.indexOf('.');
  if (dot >= 0) {
    whole = normalised.slice(0, dot);
    fraction = normalised.slice(dot + 1).replace(/0+$/, '');
  }
  const text = fraction ? `${whole}.${fraction}` : whole;
  return negative && /[1-9]/.test(text) ? `-${text}` : text;
}

// A leading zero settles the separator question: nothing is written as 0.025 for
// twenty five, and 0,025 is a decimal comma, not a thousands group.
const onlyZeros = (digits) => /^0+$/.test(digits);

export function parseNumber(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return { ok: false };
  if (/%\s*$/.test(s)) return { ok: false };

  const fixes = { currency: false, separators: false, sign: false, zeros: false };

  let currency = null;
  const found = s.match(CURRENCY_RE);
  if (found) {
    currency = found[0];
    fixes.currency = true;
    s = s.replace(CURRENCY_RE, '').trim();
  }

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    fixes.sign = true;
    s = s.slice(1, -1).trim();
  }
  if (/-$/.test(s)) {
    negative = true;
    fixes.sign = true;
    s = s.slice(0, -1).trim();
  }
  if (/^\+/.test(s)) {
    fixes.sign = true;
    s = s.replace(/^\+/, '');
  }

  if (!s || !/^[0-9][0-9.,'\s]*$/.test(s)) return { ok: false };

  const spaced = s;
  s = s.replace(/[\s']/g, '');
  if (s !== spaced) fixes.separators = true;

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');
  let normalised;

  if (hasComma && hasDot) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      if (s.length - lastComma - 1 === 3) {
        return { ok: false, ambiguous: true, reason: 'could be 1.234,56 or 1,234.56' };
      }
      normalised = s.replace(/\./g, '').replace(',', '.');
    } else {
      if (s.length - lastDot - 1 === 3) {
        return { ok: false, ambiguous: true, reason: 'could be 1,234.567 or 1.234.567' };
      }
      normalised = s.replace(/,/g, '');
    }
    fixes.separators = true;
  } else if (hasComma) {
    const whole = s.slice(0, s.indexOf(','));
    if (/^\d{1,3}(,\d{3})+$/.test(s) && !onlyZeros(whole)) {
      normalised = s.replace(/,/g, '');
      fixes.separators = true;
    } else if (/^\d+,\d{1,2}$/.test(s)) {
      normalised = s.replace(',', '.');
    } else if (/^\d+,\d+$/.test(s)) {
      if (onlyZeros(whole)) normalised = s.replace(',', '.');
      else return { ok: false, ambiguous: true, reason: 'could be a decimal comma or a thousands separator' };
    } else return { ok: false };
  } else if (hasDot) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      const whole = s.slice(0, s.indexOf('.'));
      if (onlyZeros(whole)) {
        normalised = s;
      } else if (s.split('.').length - 1 === 1) {
        return { ok: false, ambiguous: true, reason: 'could be 1.234 or 1234' };
      } else {
        normalised = s.replace(/\./g, '');
        fixes.separators = true;
      }
    } else if (/^\d*\.\d+$/.test(s)) {
      normalised = s;
    } else {
      return { ok: false };
    }
  } else {
    normalised = s;
  }

  if (!/^\d+(\.\d+)?$/.test(normalised)) return { ok: false };
  const magnitude = Number(normalised);
  if (!Number.isFinite(magnitude)) return { ok: false };
  const text = formatNumber(normalised, negative);
  const dot = normalised.indexOf('.');
  if (dot >= 0 && /0$/.test(normalised.slice(dot + 1))) fixes.zeros = true;
  return {
    ok: true,
    value: negative ? -magnitude : magnitude,
    text,
    kind: text.includes('.') ? 'decimal' : 'integer',
    currency,
    fixes
  };
}

export function fixReason(fixes) {
  const reasons = Object.keys(FIX_REASONS)
    .filter((key) => fixes && fixes[key])
    .map((key) => FIX_REASONS[key]);
  return reasons.length ? reasons.join(', ') : 'a number written with decoration';
}

function buildDate(year, month, day, time) {
  if (month < 1 || month > 12) return { ok: false, invalid: true, reason: 'month is out of range' };
  if (day < 1 || day > 31) return { ok: false, invalid: true, reason: 'day is out of range' };
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return { ok: false, invalid: true, reason: 'that day does not exist in that month' };
  }
  let text = `${year}-${pad(month)}-${pad(day)}`;
  if (time) {
    if (time.h > 23 || time.m > 59) return { ok: false, invalid: true, reason: 'time is out of range' };
    text += ` ${pad(time.h)}:${pad(time.m)}`;
  }
  return { ok: true, text };
}

export function parseDate(raw, hint = null) {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false };
  let m;

  m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::\d{2})?)?$/);
  if (m) {
    const time = m[4] !== undefined ? { h: +m[4], m: +m[5] } : null;
    return buildDate(+m[1], +m[2], +m[3], time);
  }

  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::\d{2})?)?$/);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const time = m[4] !== undefined ? { h: +m[4], m: +m[5] } : null;
    let order = null;
    if (a > 12 && b <= 12) order = 'dmy';
    else if (b > 12 && a <= 12) order = 'mdy';
    else if (a > 12 && b > 12) {
      return { ok: false, invalid: true, reason: 'both parts are over 12, so it is not a date' };
    } else if (hint === 'dmy' || hint === 'mdy') order = hint;
    if (!order) return { ok: false, ambiguous: true, reason: 'could be day/month or month/day' };
    const day = order === 'dmy' ? a : b;
    const month = order === 'dmy' ? b : a;
    return buildDate(+m[3], month, day, time);
  }

  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2}$/.test(s)) {
    return { ok: false, ambiguous: true, reason: 'two digit year, could be 19xx or 20xx' };
  }

  m = s.match(/^(\d{1,2})[\s.\-]+([A-Za-z]{3,9})[\s,.\-]+(\d{4})$/);
  if (m) {
    const month = MONTHS[m[2].toLowerCase()];
    if (month) return buildDate(+m[3], month, +m[1], null);
  }

  m = s.match(/^([A-Za-z]{3,9})[\s.\-]+(\d{1,2})(?:st|nd|rd|th)?[\s,.\-]+(\d{4})$/);
  if (m) {
    const month = MONTHS[m[1].toLowerCase()];
    if (month) return buildDate(+m[3], month, +m[2], null);
  }

  return { ok: false };
}

// Works out whether a column is day first or month first from values that can
// only be read one way. 13/04/2026 has to be day first.
export function columnDateHint(values) {
  let dmy = false;
  let mdy = false;
  for (const value of values) {
    const m = String(value ?? '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (!m) continue;
    const a = +m[1];
    const b = +m[2];
    if (a > 12 && b <= 12) dmy = true;
    else if (b > 12 && a <= 12) mdy = true;
  }
  if (dmy && !mdy) return 'dmy';
  if (mdy && !dmy) return 'mdy';
  return null;
}

export function classify(value, hint = null) {
  const s = String(value ?? '').trim();
  if (s === '' || PLACEHOLDERS.has(s.toLowerCase())) return 'empty';
  if (parseDate(s, hint).ok) return 'date';
  const num = parseNumber(s);
  if (num.ok) return num.kind;
  return 'text';
}
