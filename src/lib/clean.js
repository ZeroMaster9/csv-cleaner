// The cleaning pipeline.
//
// Cell work is a list of named steps that run in order, so a new rule is a new
// entry in CELL_STEPS and nothing else has to change. Every step records why it
// touched a cell, and every change is counted per column so the report can show
// what happened and where. Nothing is ever changed without being reported.

import { NUMBER_FIX_LABELS, PLACEHOLDERS, classify, columnDateHint, fixReason, parseDate, parseNumber } from './values.js';

const SEPARATOR = '\u0001';

export const DEFAULT_OPTIONS = {
  trimWhitespace: true,
  normaliseText: true,
  blankPlaceholders: true,
  standardiseCase: true,
  mapCategories: true,
  normaliseDates: true,
  normaliseNumbers: true,
  dropDuplicates: true,
  // Per column choices for empty cells: { 'Column name': { action: 'keep'|'drop'|'fill', value } }
  missing: {}
};

// Values that differ only by case are the same value. The spelling used most
// often wins, and a tie goes to the one that appears first in the file.
function buildCaseMap(values) {
  const groups = new Map();
  values.forEach((raw, position) => {
    const value = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    if (!value || !/[A-Za-z]/.test(value)) return;
    const folded = value.toLowerCase();
    if (!groups.has(folded)) groups.set(folded, new Map());
    const variants = groups.get(folded);
    const seen = variants.get(value);
    if (seen) seen.count += 1;
    else variants.set(value, { count: 1, first: position });
  });
  const map = new Map();
  for (const variants of groups.values()) {
    if (variants.size < 2) continue;
    const ranked = [...variants.entries()].sort((a, b) => b[1].count - a[1].count || a[1].first - b[1].first);
    const canonical = ranked[0][0];
    for (const [value, info] of ranked.slice(1)) {
      map.set(value, { canonical, count: info.count });
    }
  }
  return map;
}

function caseVariantReport(header, maps) {
  const out = [];
  maps.forEach((map, c) => {
    if (!map.size) return;
    const byCanonical = new Map();
    for (const [value, info] of map) {
      if (!byCanonical.has(info.canonical)) byCanonical.set(info.canonical, []);
      byCanonical.get(info.canonical).push({ value, count: info.count });
    }
    for (const [canonical, variants] of byCanonical) {
      out.push({
        column: header[c],
        canonical,
        variants,
        merged: variants.reduce((total, variant) => total + variant.count, 0)
      });
    }
  });
  return out;
}

// A column that repeats a handful of values behaves like categories, and there a
// one or two letter value that starts exactly one longer value is that value:
// M next to Male, Y next to Yes. Anything that could mean two things is left
// alone and flagged instead of guessed.
function buildCategoryMap(values) {
  const counts = new Map();
  values.forEach((raw, position) => {
    const value = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    if (!value || !/[A-Za-z]/.test(value)) return;
    const seen = counts.get(value);
    if (seen) seen.count += 1;
    else counts.set(value, { count: 1, first: position });
  });
  const map = new Map();
  const ambiguous = [];
  const distinct = [...counts.keys()];
  const filled = [...counts.values()].reduce((sum, info) => sum + info.count, 0);
  if (distinct.length < 2 || distinct.length > 30 || (filled >= 20 && distinct.length > filled / 2)) {
    return { map, ambiguous };
  }
  for (const short of distinct) {
    if (short.length > 2) continue;
    const candidates = distinct.filter(
      (other) => other.length >= 3 && other.toLowerCase().startsWith(short.toLowerCase())
    );
    if (candidates.length === 1) map.set(short, { to: candidates[0], count: counts.get(short).count });
    else if (candidates.length > 1) {
      ambiguous.push({ value: short, options: candidates, first: counts.get(short).first });
    }
  }
  return { map, ambiguous };
}

// Empty cells are the one thing the cleaner cannot decide alone, so the choice
// comes from the user per column: keep them, drop the row, or fill with a value.
function applyMissingPolicies(header, entries, policies) {
  const active = policies
    .map(([column, policy]) => ({ column, policy, index: header.indexOf(column) }))
    .filter((item) => item.index >= 0 && item.policy && item.policy.action && item.policy.action !== 'keep');
  const actions = [];
  if (!active.length) return { entries, actions, filled: 0 };
  const kept = [];
  const counts = new Map(active.map((item) => [item.column, { drop: 0, fill: 0 }]));
  let filled = 0;
  for (const entry of entries) {
    let drop = false;
    for (const { column, policy, index } of active) {
      if (entry.cells[index] !== '') continue;
      if (policy.action === 'drop') {
        counts.get(column).drop += 1;
        drop = true;
      } else if (policy.action === 'fill') {
        const fill = String(policy.value == null ? '' : policy.value);
        if (!fill) continue;
        entry.cells[index] = fill;
        counts.get(column).fill += 1;
        filled += 1;
      }
    }
    if (!drop) kept.push(entry);
  }
  for (const { column, policy } of active) {
    const counted = counts.get(column);
    if (policy.action === 'drop' && counted.drop) {
      actions.push({ column, action: 'drop', count: counted.drop });
    }
    if (policy.action === 'fill' && counted.fill) {
      actions.push({ column, action: 'fill', count: counted.fill, value: String(policy.value) });
    }
  }
  return { entries: kept, actions, filled };
}

export const CELL_STEPS = [
  {
    id: 'trim',
    label: 'Trimmed spaces',
    why: 'leading, trailing or doubled spaces',
    enabled: (options) => options.trimWhitespace,
    run: (value) => ({
      value: value.replace(/\u00a0/g, ' ').trim().replace(/[ \t]{2,}/g, ' ')
    })
  },
  {
    id: 'text',
    label: 'Cleaned text',
    why: 'hidden or non-standard characters',
    enabled: (options) => options.normaliseText,
    run: (value) => ({
      value: value.normalize('NFC').replace(/[\u200b-\u200d\ufeff\u0000-\u001f\u007f]/g, '')
    })
  },
  {
    id: 'placeholder',
    label: 'Blanked placeholders',
    why: 'placeholder such as N/A, null or a lone dash',
    enabled: (options) => options.blankPlaceholders,
    run: (value) => (PLACEHOLDERS.has(value.toLowerCase()) ? { value: '' } : { value })
  },
  {
    id: 'case',
    label: 'Standardised value case',
    why: 'the same value written in another case',
    enabled: (options) => options.standardiseCase,
    run: (value, context) => {
      const match = context.caseMap && context.caseMap.get(value);
      if (!match) return { value };
      return { value: match.canonical, why: `same value as ${match.canonical}` };
    }
  },
  {
    id: 'category',
    label: 'Mapped short category forms',
    why: 'a short form of a value already in that column',
    enabled: (options) => options.mapCategories,
    run: (value, context) => {
      const match = context.categoryMap && context.categoryMap.get(value);
      if (!match) return { value };
      return { value: match.to, why: `short form of ${match.to}` };
    }
  },
  {
    id: 'date',
    label: 'Rewrote dates as YYYY-MM-DD',
    why: 'date written in another format',
    enabled: (options) => options.normaliseDates,
    run: (value, context) => {
      const date = parseDate(value, context.hint);
      if (date.ok) return { value: date.text };
      if (date.ambiguous || date.invalid) return { value, flag: date.reason };
      return { value };
    }
  },
  {
    id: 'number',
    label: 'Tidied numbers',
    why: 'a number written with decoration',
    enabled: (options) => options.normaliseNumbers,
    run: (value) => {
      const number = parseNumber(value);
      if (number.ambiguous) return { value, flag: number.reason };
      if (!number.ok) return { value };
      // A plain number that is already plain stays exactly as it arrived: no
      // rounding, no reformatting, nothing to report.
      if (number.text === value) return { value };
      return { value: number.text, fixes: number.fixes, why: fixReason(number.fixes) };
    }
  }
];

export const CHANGE_LABELS = Object.fromEntries(CELL_STEPS.map((step) => [step.id, step.label]));

// Whole numbers and decimals are the same thing to a reader of the report.
function family(kind) {
  return kind === 'integer' || kind === 'decimal' ? 'number' : kind;
}

// The type a column reads as, ignoring empty cells. A column where fewer than
// four out of five values agree counts as mixed.
function dominant(types) {
  const merged = {};
  for (const [kind, count] of Object.entries(types)) {
    const key = family(kind);
    merged[key] = (merged[key] || 0) + count;
  }
  const filled = Object.entries(merged).filter(([kind]) => kind !== 'empty');
  const total = filled.reduce((sum, [, n]) => sum + n, 0);
  if (!total) return { type: 'empty', match: 0 };
  const [kind, count] = filled.sort((a, b) => b[1] - a[1])[0];
  return { type: count / total >= 0.8 ? kind : 'mixed', match: count / total };
}

function cleanCell(raw, context) {
  const original = String(raw == null ? '' : raw);
  let value = original;
  const applied = [];
  const reasons = [];
  let fixes = null;
  let flag = null;

  for (const step of context.steps) {
    if (flag) break; // once a value is unresolved, leave it alone
    const result = step.run(value, context);
    if (result.value !== value) {
      applied.push(step.id);
      reasons.push(result.why || step.why);
      value = result.value;
      if (result.fixes) fixes = { ...(fixes || {}), ...result.fixes };
    }
    if (result.flag) flag = result.flag;
  }

  return { value, applied, reasons, fixes, flag, changed: value !== original };
}

export function cleanTable(
  rawRows,
  { hasHeader = true, options = DEFAULT_OPTIONS, delimiter = ',', hadBom = false, dedupeKey = [] } = {}
) {
  const steps = CELL_STEPS.filter((step) => step.enabled(options));

  const report = {
    rowsIn: 0,
    rowsOut: 0,
    duplicates: 0,
    duplicatesByKey: { columns: [], removed: 0 },
    cellsChanged: 0,
    columns: [],
    flags: [],
    changes: Object.fromEntries(CELL_STEPS.map((step) => [step.id, 0])),
    numberFixes: Object.fromEntries(Object.keys(NUMBER_FIX_LABELS).map((key) => [key, 0])),
    fixes: [],
    caseVariants: [],
    categoryMaps: [],
    categoryAmbiguous: [],
    missingActions: [],
    steps: steps.map((step) => ({ id: step.id, label: step.label })),
    ragged: [],
    delimiter,
    hadBom,
    headerDetected: hasHeader,
    extraColumns: 0,
    missingBefore: 0,
    missingAfter: 0,
    typeChanges: []
  };

  if (!rawRows.length) return { header: [], rows: [], entries: [], report };

  const width = rawRows.reduce((max, row) => Math.max(max, row.length), 0);
  const headerWidth = hasHeader ? rawRows[0].length : width;
  rawRows.forEach((row, index) => {
    if (row.length !== headerWidth) {
      report.ragged.push({ row: index + 1, expected: headerWidth, found: row.length });
    }
  });
  report.extraColumns = Math.max(0, width - headerWidth);

  const headerRow = hasHeader ? rawRows[0] : [];
  const dataRows = hasHeader ? rawRows.slice(1) : rawRows;

  const header = [];
  const usedNames = new Map();
  for (let c = 0; c < width; c++) {
    let name = String(headerRow[c] == null ? '' : headerRow[c]).trim().replace(/\s+/g, ' ');
    if (!name) name = `Column ${c + 1}`;
    const key = name.toLowerCase();
    const seen = usedNames.get(key) || 0;
    usedNames.set(key, seen + 1);
    if (seen) name = `${name} (${seen + 1})`;
    header.push(name);
  }

  const hints = header.map((_, c) => columnDateHint(dataRows.map((row) => (row[c] == null ? '' : row[c]))));
  const stats = header.map((name, index) => ({
    name,
    index,
    typeBefore: 'empty',
    typeAfter: 'empty',
    matchBefore: 0,
    matchAfter: 0,
    missingBefore: 0,
    missingAfter: 0,
    changed: 0,
    flagged: 0,
    changes: Object.fromEntries(CELL_STEPS.map((step) => [step.id, 0])),
    numberFixes: Object.fromEntries(Object.keys(NUMBER_FIX_LABELS).map((key) => [key, 0])),
    examples: [],
    rows: dataRows.length
  }));

  const typesBefore = header.map(() => ({}));
  const typesAfter = header.map(() => ({}));
  const flags = [];
  const entries = [];
  let cellsChanged = 0;

  // Case variants and short category forms are column decisions, so they are
  // worked out once per column before any cell is touched.
  const caseMaps = header.map(() => new Map());
  const categoryMaps = header.map(() => new Map());
  const categoryAmbiguous = [];
  header.forEach((name, c) => {
    const values = dataRows.map((row) => (row[c] == null ? '' : row[c]));
    if (options.standardiseCase) caseMaps[c] = buildCaseMap(values);
    if (options.mapCategories) {
      // Categories are read after the case step, so the map is built on the
      // spellings the column will actually hold by then.
      const asCleaned = values.map((raw) => {
        const value = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
        const match = caseMaps[c].get(value);
        return match ? match.canonical : value;
      });
      const built = buildCategoryMap(asCleaned);
      categoryMaps[c] = built.map;
      for (const item of built.ambiguous) categoryAmbiguous.push({ ...item, column: name });
    }
  });
  report.caseVariants = caseVariantReport(header, caseMaps);
  categoryMaps.forEach((map, c) => {
    for (const [from, info] of map) {
      report.categoryMaps.push({ column: header[c], from, to: info.to, count: info.count });
    }
  });
  report.categoryAmbiguous = categoryAmbiguous.map((item) => ({
    column: item.column,
    value: item.value,
    options: item.options
  }));
  for (const item of categoryAmbiguous) {
    flags.push({
      row: hasHeader ? item.first + 2 : item.first + 1,
      column: item.column,
      value: item.value,
      reason: `could stand for ${item.options.join(' or ')}, left as it is`
    });
  }

  dataRows.forEach((row, rowIndex) => {
    const fileRow = rowIndex + (hasHeader ? 2 : 1);
    const padded = Array.from({ length: width }, (_, c) => String(row[c] == null ? '' : row[c]));
    const cells = [];

    for (let c = 0; c < width; c++) {
      const raw = padded[c];
      const stat = stats[c];

      const beforeType = classify(raw);
      typesBefore[c][beforeType] = (typesBefore[c][beforeType] || 0) + 1;
      if (beforeType === 'empty') stat.missingBefore += 1;

      const result = cleanCell(raw, { hint: hints[c], steps, caseMap: caseMaps[c], categoryMap: categoryMaps[c] });
      if (result.changed) {
        cellsChanged += 1;
        stat.changed += 1;
      }
      for (const id of result.applied) {
        report.changes[id] += 1;
        stat.changes[id] += 1;
      }
      if (result.applied.length && stat.examples.length < 3) {
        stat.examples.push({ before: raw, after: result.value, why: result.reasons.join(', ') });
      }
      if (result.fixes) {
        for (const [key, on] of Object.entries(result.fixes)) {
          if (!on) continue;
          report.numberFixes[key] += 1;
          stat.numberFixes[key] += 1;
        }
      }
      if (result.flag) {
        flags.push({ row: fileRow, column: header[c], value: raw, reason: result.flag });
        stat.flagged += 1;
      }
      if (result.value === '') stat.missingAfter += 1;

      const afterType = classify(result.value, hints[c]);
      typesAfter[c][afterType] = (typesAfter[c][afterType] || 0) + 1;
      cells.push(result.value);
    }

    entries.push({ fileRow, raw: padded, cells });
  });

  stats.forEach((stat, c) => {
    const before = dominant(typesBefore[c]);
    const after = dominant(typesAfter[c]);
    stat.typeBefore = before.type;
    stat.typeAfter = after.type;
    stat.matchBefore = before.match;
    stat.matchAfter = after.match;
  });

  // Text sitting in a column that is otherwise numbers is worth a look.
  stats.forEach((stat, c) => {
    const after = typesAfter[c];
    const filled = Object.entries(after).reduce((sum, [kind, n]) => (kind === 'empty' ? sum : sum + n), 0);
    const numbers = (after.integer || 0) + (after.decimal || 0);
    if (!filled || numbers / filled < 0.6) return;
    for (const entry of entries) {
      const value = entry.cells[c];
      if (!value) continue;
      if (classify(value, hints[c]) !== 'text') continue;
      // A number the parser refused to settle already has its own reason listed.
      if (parseNumber(value).ambiguous) continue;
      flags.push({
        row: entry.fileRow,
        column: header[c],
        value: entry.raw[c],
        reason: 'not a number in a column of numbers, left as it is'
      });
      stat.flagged += 1;
    }
  });

  let kept = entries;
  let duplicates = 0;
  if (options.dropDuplicates) {
    const seen = new Set();
    kept = [];
    for (const entry of entries) {
      const key = entry.cells.join(SEPARATOR);
      if (seen.has(key)) {
        duplicates += 1;
        continue;
      }
      seen.add(key);
      kept.push(entry);
    }
  }

  const keyIndexes = dedupeKey
    .map((name) => header.indexOf(name))
    .filter((index) => index >= 0);

  if (keyIndexes.length) {
    const seenKeys = new Set();
    const before = kept.length;
    const filtered = [];
    for (const entry of kept) {
      // Matching ignores case and surrounding spaces, so AHMED@Example.COM and
      // ahmed@example.com count as the same key.
      const key = keyIndexes.map((index) => entry.cells[index].trim().toLowerCase()).join(SEPARATOR);
      const empty = keyIndexes.every((index) => entry.cells[index] === '');
      if (!empty && seenKeys.has(key)) continue;
      seenKeys.add(key);
      filtered.push(entry);
    }
    report.duplicatesByKey = { columns: keyIndexes.map((index) => header[index]), removed: before - filtered.length };
    kept = filtered;
  }

  const policyEntries = Object.entries(options.missing || {});
  const appliedMissing = applyMissingPolicies(header, kept, policyEntries);
  if (appliedMissing.actions.length) {
    kept = appliedMissing.entries;
    report.missingActions = appliedMissing.actions;
    cellsChanged += appliedMissing.filled;
    // The row set changed, so the per column missing counts have to be recounted.
    stats.forEach((stat, c) => {
      stat.rows = kept.length;
      stat.missingAfter = kept.reduce((total, entry) => total + (entry.cells[c] === '' ? 1 : 0), 0);
    });
  }

  report.rowsIn = dataRows.length;
  report.rowsOut = kept.length;
  report.duplicates = duplicates;
  report.cellsChanged = cellsChanged;
  report.columns = stats;
  report.flags = flags.sort((a, b) => a.row - b.row || a.column.localeCompare(b.column));
  report.missingBefore = stats.reduce((sum, stat) => sum + stat.missingBefore, 0);
  report.missingAfter = stats.reduce((sum, stat) => sum + stat.missingAfter, 0);
  report.typeChanges = stats.filter((stat) => stat.typeBefore !== stat.typeAfter);

  // What was fixed, in the words that match what actually happened. The number
  // step is split by reason, so a plain decimal is never called a currency fix.
  report.fixes = [];
  for (const step of CELL_STEPS) {
    if (step.id === 'number') {
      for (const [key, label] of Object.entries(NUMBER_FIX_LABELS)) {
        if (report.numberFixes[key]) {
          report.fixes.push({ id: `number-${key}`, label, count: report.numberFixes[key] });
        }
      }
    } else if (report.changes[step.id]) {
      report.fixes.push({ id: step.id, label: step.label, count: report.changes[step.id] });
    }
  }

  return { header, rows: kept.map((entry) => entry.cells), entries: kept, report };
}
