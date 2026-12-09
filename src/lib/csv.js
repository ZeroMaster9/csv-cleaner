// Reading and writing CSV text: delimiter and header detection, parsing, output.

import { classify } from './values.js';

export const DELIMITERS = [',', ';', '\t', '|'];

export const DELIMITER_NAMES = {
  ',': 'comma',
  ';': 'semicolon',
  '\t': 'tab',
  '|': 'pipe'
};

function countOutsideQuotes(line, delimiter) {
  let inQuotes = false;
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i++;
        continue;
      }
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      count++;
    }
  }
  return count;
}

// The first few lines, ignoring line breaks that sit inside quoted fields.
function firstLines(text, limit = 12) {
  const lines = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < text.length && lines.length < limit; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '""';
        i++;
        continue;
      }
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }
    if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (current.trim()) lines.push(current);
      current = '';
      if (ch === '\r' && text[i + 1] === '\n') i++;
      continue;
    }
    current += ch;
  }
  if (lines.length < limit && current.trim()) lines.push(current);
  return lines;
}

export function detectDelimiter(text) {
  const lines = firstLines(text);
  let best = ',';
  let bestScore = 0;
  for (const delimiter of DELIMITERS) {
    const counts = lines.map((line) => countOutsideQuotes(line, delimiter)).filter((n) => n > 0);
    if (!counts.length) continue;
    const tally = new Map();
    for (const n of counts) tally.set(n, (tally.get(n) ?? 0) + 1);
    const common = [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const consistency = counts.filter((n) => n === common).length / counts.length;
    const coverage = counts.length / Math.max(lines.length, 1);
    const score = common * consistency * coverage;
    if (score > bestScore) {
      bestScore = score;
      best = delimiter;
    }
  }
  return best;
}

export function parseCsv(text, delimiter = ',') {
  const hadBom = text.charCodeAt(0) === 0xfeff;
  const src = hadBom ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"' && field === '') {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === delimiter) {
      row.push(field);
      field = '';
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  while (rows.length && rows[rows.length - 1].every((cell) => String(cell).trim() === '')) {
    rows.pop();
  }
  return { rows, hadBom, delimiter };
}

export function detectHeaderRow(rows) {
  if (!rows.length) return false;
  const valueLike = (row) =>
    row.filter((cell) => ['integer', 'decimal', 'date'].includes(classify(cell))).length;

  const first = rows[0];
  if (rows.length === 1) return first.every((cell) => classify(cell) === 'text');

  const secondValues = valueLike(rows[1]);
  if (valueLike(first) === 0 && secondValues > 0) return true;

  const allText = first.every((cell) => cell.trim() !== '' && classify(cell) === 'text');
  const unique = new Set(first.map((cell) => cell.trim().toLowerCase())).size === first.length;
  if (allText && unique && secondValues >= Math.ceil(rows[1].length / 2)) return true;
  return false;
}

function formatCell(value, delimiter) {
  const s = value == null ? '' : String(value);
  if (s === '') return '';
  const needsQuotes =
    s.includes(delimiter) || s.includes('"') || /[\r\n]/.test(s) || /^\s|\s$/.test(s);
  return needsQuotes ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows, delimiter = ',') {
  return rows.map((row) => row.map((cell) => formatCell(cell, delimiter)).join(delimiter)).join('\r\n') + '\r\n';
}
