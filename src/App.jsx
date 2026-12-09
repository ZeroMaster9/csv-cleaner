import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Dropzone from './components/Dropzone.jsx';
import Progress from './components/Progress.jsx';
import Stats from './components/Stats.jsx';
import QualityReport from './components/QualityReport.jsx';
import Profile from './components/Profile.jsx';
import Preview from './components/Preview.jsx';
import MissingPanel from './components/MissingPanel.jsx';
import ColumnsPanel from './components/ColumnsPanel.jsx';
import SortPanel from './components/SortPanel.jsx';
import FilterPanel from './components/FilterPanel.jsx';
import CombinePanel from './components/CombinePanel.jsx';
import ReportProblem from './components/ReportProblem.jsx';
import { detectDelimiter, detectHeaderRow, parseCsv, toCsv } from './lib/csv.js';
import { DEFAULT_OPTIONS, cleanTable } from './lib/clean.js';
import { profileTable } from './lib/profile.js';
import { summaryText } from './lib/report.js';
import {
  MERGE_SEPARATORS,
  SPLIT_SEPARATORS,
  mergeColumns,
  separatorValue,
  sortRows,
  splitColumn
} from './lib/structure.js';
import { joinTables, stackTables } from './lib/merge.js';
import { filterRows } from './lib/filter.js';

const MAX_BYTES = 25 * 1024 * 1024;
const READ_MS = 2000;
const CLEAN_MS = 2000;
const SAMPLE_URL = `${import.meta.env.BASE_URL}sample/messy-orders.csv`;
const TABS = [
  { id: 'report', label: 'Quality report' },
  { id: 'profile', label: 'Profile' },
  { id: 'preview', label: 'Preview' }
];

function cleanedName(fileName) {
  return `${fileName.replace(/\.(csv|txt)$/i, '')}-cleaned.csv`;
}

function summaryName(fileName) {
  return `${fileName.replace(/\.(csv|txt)$/i, '')}-summary.txt`;
}

function columnsName(fileName) {
  return `${fileName.replace(/\.(csv|txt)$/i, '')}-cleaned-columns.csv`;
}

function combinedName(fileName) {
  return `${fileName.replace(/\.(csv|txt)$/i, '')}-combined.csv`;
}

const EMPTY_SPLIT = { column: '', separator: 'comma', custom: '' };
const EMPTY_MERGE = { first: '', second: '', separator: 'space', custom: '' };
const EMPTY_SORT = { column: '', kind: 'number', direction: 'asc' };
const EMPTY_FILTER = { column: '', condition: 'is', value: '' };
const EMPTY_COMBINE = { mode: 'stack', key: '', other: null };

function buildResult(
  text,
  {
    dedupeKey = '',
    missing = {},
    split = EMPTY_SPLIT,
    merge = EMPTY_MERGE,
    sort = EMPTY_SORT,
    filter = EMPTY_FILTER,
    combine = EMPTY_COMBINE
  } = {}
) {
  const delimiter = detectDelimiter(text);
  const parsed = parseCsv(text, delimiter);
  if (!parsed.rows.length) throw new Error('No rows found in that file.');
  const hasHeader = detectHeaderRow(parsed.rows);
  const cleaned = cleanTable(parsed.rows, {
    hasHeader,
    options: { ...DEFAULT_OPTIONS, missing },
    delimiter,
    hadBom: parsed.hadBom,
    dedupeKey: dedupeKey ? [dedupeKey] : []
  });

  let { header, rows, entries } = cleaned;
  const structure = [];

  const splitSeparator = separatorValue(SPLIT_SEPARATORS, split.separator, split.custom);
  if (split.column && splitSeparator) {
    const splitDone = splitColumn(header, rows, { column: split.column, separator: splitSeparator });
    if (splitDone && splitDone.width > 1) {
      header = splitDone.header;
      rows = splitDone.rows;
      entries = null;
      structure.push({
        id: 'split',
        label: `Split ${split.column} into ${splitDone.width} columns`,
        detail: splitDone.labels.join(', ')
      });
    }
  }

  const mergeSeparator = separatorValue(MERGE_SEPARATORS, merge.separator, merge.custom);
  if (merge.first && merge.second && merge.first !== merge.second) {
    const merged = mergeColumns(header, rows, { first: merge.first, second: merge.second, separator: mergeSeparator });
    if (merged) {
      header = merged.header;
      rows = merged.rows;
      entries = null;
      structure.push({
        id: 'merge',
        label: `Added ${merged.label}`,
        detail: `${merge.first} joined with ${merge.second}`
      });
    }
  }

  // A second file comes in after the column changes: either its rows are
  // stacked under these, lined up by column name, or its other columns are
  // joined onto the rows that share a key.
  let combined = null;
  if (combine.other) {
    if (combine.mode === 'stack') {
      const stacked = stackTables(header, rows, combine.other);
      header = stacked.header;
      rows = stacked.rows;
      entries = null;
      combined = {
        id: 'combine',
        label: `Stacked ${combine.other.name} under this file`,
        detail: `${stacked.addedRows} rows added, ${stacked.addedColumns} new ${
          stacked.addedColumns === 1 ? 'column' : 'columns'
        }`
      };
    } else if (combine.key) {
      const joined = joinTables(header, rows, combine.other, { key: combine.key });
      if (joined) {
        header = joined.header;
        rows = joined.rows;
        entries = null;
        combined = {
          id: 'combine',
          label: `Joined ${combine.other.name} on ${combine.key}`,
          detail: `${joined.matched} rows matched, ${joined.missing} with no match, ${joined.addedColumns} new ${
            joined.addedColumns === 1 ? 'column' : 'columns'
          }, ${joined.unused} rows in the other file not used`
        };
      }
    }
  }

  // Filtering comes next: only the rows that match one condition on one column
  // are kept, so the second file's rows can be filtered too.
  let filtered = null;
  if (filter.column) {
    const filteredRun = filterRows(header, rows, filter);
    if (filteredRun) {
      rows = filteredRun.rows;
      entries = null;
      filtered = filteredRun;
    }
  }

  // Sorting runs last, on the rows that are left, so the new columns can be
  // sorted on too.
  let order = null;
  if (sort.column) {
    const sorted = sortRows(header, rows, sort);
    if (sorted) {
      rows = sorted.rows;
      entries = null;
      order = { ...sorted, column: sort.column };
    }
  }

  return { ...cleaned, header, rows, entries, structure, combine: combined, filter: filtered, sort: order };
}

export default function App() {
  const [input, setInput] = useState(null);
  const [dedupeKey, setDedupeKey] = useState('');
  // The choices below are staged in a draft. Only what has been applied feeds
  // the result, so picking a column or a separator changes nothing until the
  // Apply button is pressed.
  const [missing, setMissing] = useState({});
  const [missingDraft, setMissingDraft] = useState({});
  const [split, setSplit] = useState(EMPTY_SPLIT);
  const [splitDraft, setSplitDraft] = useState(EMPTY_SPLIT);
  const [merge, setMerge] = useState(EMPTY_MERGE);
  const [mergeDraft, setMergeDraft] = useState(EMPTY_MERGE);
  const [sort, setSort] = useState(EMPTY_SORT);
  const [sortDraft, setSortDraft] = useState(EMPTY_SORT);
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [filterDraft, setFilterDraft] = useState(EMPTY_FILTER);
  const [combine, setCombine] = useState(EMPTY_COMBINE);
  const [combineDraft, setCombineDraft] = useState(EMPTY_COMBINE);
  const otherId = useRef(0);
  const [problem, setProblem] = useState('');
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState('report');
  const [stage, setStage] = useState('');
  const [stageName, setStageName] = useState('');
  const timers = useRef([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // The panels list columns from the file as cleaned, before any of the choices
  // below are applied, so a column does not vanish from the list under the cursor.
  const base = useMemo(() => {
    if (!input) return null;
    try {
      return { result: buildResult(input.text, { dedupeKey }) };
    } catch (error) {
      return { error: error.message };
    }
  }, [input, dedupeKey]);

  const outcome = useMemo(() => {
    if (!input) return null;
    try {
      return { result: buildResult(input.text, { dedupeKey, missing, split, merge, sort, filter, combine }) };
    } catch (error) {
      return { error: error.message };
    }
  }, [input, dedupeKey, missing, split, merge, sort, filter, combine]);

  const controlColumns = (base && base.result ? base.result.header : null) || (outcome && outcome.result ? outcome.result.header : []);
  const missingColumns =
    base && base.result ? base.result.report.columns.filter((column) => column.missingAfter > 0) : [];

  // Values already in the column chosen for the filter, offered as suggestions,
  // but only when the column holds few enough of them to list.
  const filterValues = useMemo(() => {
    const source = base && base.result;
    if (!source || !filterDraft.column) return [];
    const index = source.header.indexOf(filterDraft.column);
    if (index < 0) return [];
    const seen = new Set();
    for (const row of source.rows) {
      const value = String(row[index] == null ? '' : row[index]).trim();
      if (!value) continue;
      seen.add(value);
      if (seen.size > 50) return [];
    }
    return [...seen].sort((a, b) => a.localeCompare(b));
  }, [base, filterDraft.column]);

  // A panel's Apply button is live only while its draft differs from what is
  // already applied.
  const missingPending = JSON.stringify(missingDraft) !== JSON.stringify(missing);
  const columnsPending =
    JSON.stringify(splitDraft) !== JSON.stringify(split) || JSON.stringify(mergeDraft) !== JSON.stringify(merge);
  const sortPending = JSON.stringify(sortDraft) !== JSON.stringify(sort);
  const filterPending = JSON.stringify(filterDraft) !== JSON.stringify(filter);
  const combinePending =
    Boolean(combineDraft.other) &&
    (combineDraft.mode !== combine.mode ||
      combineDraft.key !== combine.key ||
      combineDraft.other.id !== (combine.other ? combine.other.id : null));

  const result = outcome && outcome.result;

  // The cleaned file on its own, without the split or merged columns. When no
  // column changes are applied this is the same result, so it is not built twice.
  const cleanedOnly = useMemo(() => {
    if (!input) return null;
    if (outcome && outcome.result && outcome.result.structure.length === 0 && !outcome.result.combine) {
      return outcome;
    }
    try {
      return { result: buildResult(input.text, { dedupeKey, missing, sort, filter }) };
    } catch (error) {
      return { error: error.message };
    }
  }, [input, dedupeKey, missing, sort, filter, outcome]);
  const profile = useMemo(
    () => (result ? profileTable(result.header, result.rows, result.report) : null),
    [result]
  );

  const load = useCallback(
    (text, name, from) => {
      if (!text || !text.trim()) {
        setProblem('That file is empty.');
        return;
      }
      // Show the work as it happens: reading the file, then cleaning it, then the results.
      clearTimers();
      setProblem('');
      setInput(null);
      setDedupeKey('');
      setMissing({});
      setMissingDraft({});
      setSplit(EMPTY_SPLIT);
      setSplitDraft(EMPTY_SPLIT);
      setMerge(EMPTY_MERGE);
      setMergeDraft(EMPTY_MERGE);
      setSort(EMPTY_SORT);
      setSortDraft(EMPTY_SORT);
      setFilter(EMPTY_FILTER);
      setFilterDraft(EMPTY_FILTER);
      setCombine(EMPTY_COMBINE);
      setCombineDraft(EMPTY_COMBINE);
      setTab('report');
      setStageName(name);
      setStage('reading');
      timers.current = [
        setTimeout(() => setStage('cleaning'), READ_MS),
        setTimeout(() => {
          setInput({ text, name, from });
          setStage('');
        }, READ_MS + CLEAN_MS)
      ];
    },
    [clearTimers]
  );

  const handleFiles = useCallback(
    async (fileList) => {
      const file = fileList && fileList[0];
      if (!file) return;
      if (file.size > MAX_BYTES) {
        setProblem('That file is over 25 MB. This tool is meant for files a person can look at.');
        return;
      }
      load(await file.text(), file.name, 'file');
    },
    [load]
  );

  // The second file is cleaned the same way as the first as soon as it is
  // picked, so stacking and joining compare cleaned values. Nothing is combined
  // until Apply.
  const pickOther = useCallback(async (fileList) => {
    const file = fileList && fileList[0];
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setProblem('That file is over 25 MB. This tool is meant for files a person can look at.');
      return;
    }
    try {
      const text = await file.text();
      const delimiter = detectDelimiter(text);
      const parsed = parseCsv(text, delimiter);
      if (!parsed.rows.length) throw new Error('No rows found in that file.');
      const hasHeader = detectHeaderRow(parsed.rows);
      const cleaned = cleanTable(parsed.rows, {
        hasHeader,
        options: DEFAULT_OPTIONS,
        delimiter,
        hadBom: parsed.hadBom,
        dedupeKey: []
      });
      otherId.current += 1;
      setProblem('');
      setCombineDraft((current) => ({
        ...current,
        other: {
          id: otherId.current,
          name: file.name,
          header: cleaned.header,
          rows: cleaned.rows
        }
      }));
    } catch (error) {
      setProblem(error.message);
    }
  }, []);

  const loadSample = useCallback(async () => {
    try {
      const response = await fetch(SAMPLE_URL);
      if (!response.ok) throw new Error('missing');
      load(await response.text(), 'messy-orders.csv', 'sample');
    } catch {
      setProblem('Could not load the sample file. Upload your own CSV instead.');
    }
  }, [load]);

  useEffect(() => {
    const onDragOver = (event) => {
      event.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (event) => {
      if (!event.relatedTarget) setDragging(false);
    };
    const onDrop = (event) => {
      event.preventDefault();
      setDragging(false);
      handleFiles(event.dataTransfer && event.dataTransfer.files);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFiles]);

  const saveCsv = (file, name) => {
    const csv = toCsv([file.header, ...file.rows], file.report.delimiter);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  // The cleaned file, with nothing added: the split and merged columns are not in it.
  const download = () => {
    const file = cleanedOnly && cleanedOnly.result;
    if (!file) return;
    saveCsv(file, cleanedName(input.name));
  };

  // The cleaned file with the split and merged columns in it.
  const downloadWithColumns = () => {
    if (!result) return;
    saveCsv(result, columnsName(input.name));
  };

  // One extra download for everything beyond cleaning: the split and merged
  // columns, and the other file when one is combined in.
  const hasExtra = Boolean(result) && (result.structure.length > 0 || Boolean(result.combine));

  const downloadExtra = () => {
    if (!result) return;
    if (result.combine) saveCsv(result, combinedName(input.name));
    else saveCsv(result, columnsName(input.name));
  };

  const downloadSummary = () => {
    if (!result) return;
    const text = summaryText(
      result.report,
      input.name,
      profile,
      result.structure,
      result.sort,
      result.combine,
      result.filter
    );
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = summaryName(input.name);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const copySummary = async () => {
    if (!result) return;
    const text = summaryText(
      result.report,
      input.name,
      profile,
      result.structure,
      result.sort,
      result.combine,
      result.filter
    );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const shownError = problem || (outcome && outcome.error);

  return (
    <div className="app">
      <header className="site-header">
        <div className="shell header-inner">
          <span className="brand">
            <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#4338ca" />
              <path d="M9 12h14M9 17h9M9 22h6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M19 22.5l2.4 2.4L26 20" stroke="#a5b4fc" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            CSV Cleaner
          </span>
          <nav className="header-nav">
            <span className="badge">Runs in your browser</span>
            <a className="gh-link" href="https://github.com/ZeroMaster9/csv-cleaner" target="_blank" rel="noreferrer">
              GitHub
            </a>
          </nav>
        </div>
      </header>

      <main className="shell">
        <section className="hero">
          <h1>Clean a messy CSV and see what was wrong with it</h1>
          <p className="lede">
            Drop an order export in and get three things back: a cleaned file, a report of every change, and a
            profile of the data. Duplicate rows, mixed dates, currency symbols, stray spaces and empty cells are
            handled. Anything that cannot be settled is flagged, never guessed.
          </p>
          <p className="privacy">
            <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 2l7 3v6c0 4.5-3 8-7 11-4-3-7-6.5-7-11V5l7-3z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
            Your file never leaves this tab. No upload, no server, no account.
          </p>
        </section>

        {shownError && (
          <div className="alert" role="alert">
            {shownError}
          </div>
        )}

        {!result && stage && <Progress stage={stage} fileName={stageName} />}

        {!result && !stage && (
          <Dropzone
            onFiles={handleFiles}
            onPasteText={(text) => load(text, 'pasted.csv', 'paste')}
            onLoadSample={loadSample}
            dragging={dragging}
          />
        )}

        {result && (
          <>
            <section className="result-bar">
              <div className="result-title">
                <h2>{input.name}</h2>
                <p className="muted">
                  {input.from === 'sample' ? 'Bundled sample file. ' : ''}
                  {result.report.rowsIn} rows read, {result.report.columns.length} columns
                  {result.report.hadBom ? ', byte order mark removed' : ''}.
                  {result.combine && combine.other
                    ? ` Combined with ${combine.other.name}: ${result.rows.length} rows, ${result.header.length} columns in total.`
                    : ''}
                  {result.filter
                    ? ` Filtered on ${result.filter.column}: ${result.filter.kept} of ${result.filter.rowsIn} rows kept.`
                    : ''}
                </p>
              </div>
              <div className="result-actions">
                <button className="btn primary" type="button" onClick={download}>
                  Download cleaned CSV
                </button>
                {hasExtra && (
                  <button
                    className="btn"
                    type="button"
                    onClick={downloadExtra}
                    title={
                      result.combine
                        ? 'The cleaned file with the other file combined in'
                        : 'The cleaned file with the split and merged columns added'
                    }
                  >
                    {result.combine ? 'Download combined CSV' : 'Download with new columns'}
                  </button>
                )}
                <button className="btn" type="button" onClick={downloadSummary}>
                  Download summary
                </button>
                <button className="btn" type="button" onClick={copySummary}>
                  {copied ? 'Copied' : 'Copy summary'}
                </button>
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() => {
                    clearTimers();
                    setStage('');
                    setInput(null);
                    setProblem('');
                  }}
                >
                  New file
                </button>
              </div>
            </section>

            <div className="controls">
              <label htmlFor="dedupe-key">Drop rows repeating one column</label>
              <select id="dedupe-key" value={dedupeKey} onChange={(event) => setDedupeKey(event.target.value)}>
                <option value="">Off, exact rows only</option>
                {controlColumns.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <span className="muted small">
                {dedupeKey
                  ? `${result.report.duplicatesByKey.removed} rows removed on ${dedupeKey}, first one kept`
                  : 'Keeps the first row of each set of identical rows'}
              </span>
            </div>

            <div className="panels">
              <MissingPanel
                columns={missingColumns}
                policies={missingDraft}
                onChange={(name, policy) => setMissingDraft((current) => ({ ...current, [name]: policy }))}
                onApply={() => setMissing(missingDraft)}
                pending={missingPending}
              />
              <ColumnsPanel
                header={controlColumns}
                split={splitDraft}
                merge={mergeDraft}
                onSplit={setSplitDraft}
                onMerge={setMergeDraft}
                onApply={() => {
                  setSplit(splitDraft);
                  setMerge(mergeDraft);
                }}
                onReset={() => {
                  setSplit(EMPTY_SPLIT);
                  setSplitDraft(EMPTY_SPLIT);
                  setMerge(EMPTY_MERGE);
                  setMergeDraft(EMPTY_MERGE);
                }}
                pending={columnsPending}
                applied={result.structure}
              />
              <FilterPanel
                header={result.header}
                filter={filterDraft}
                onChange={setFilterDraft}
                onApply={() => setFilter(filterDraft)}
                onReset={() => {
                  setFilter(EMPTY_FILTER);
                  setFilterDraft(EMPTY_FILTER);
                }}
                pending={filterPending}
                applied={result.filter}
                suggestions={filterValues}
              />
              <SortPanel
                header={result.header}
                sort={sortDraft}
                onSort={setSortDraft}
                onApply={() => setSort(sortDraft)}
                onReset={() => {
                  setSort(EMPTY_SORT);
                  setSortDraft(EMPTY_SORT);
                }}
                pending={sortPending}
                applied={result.sort}
              />
              <CombinePanel
                header={result.header}
                combine={combineDraft}
                onPick={pickOther}
                onChange={setCombineDraft}
                onApply={() => setCombine(combineDraft)}
                onReset={() => {
                  setCombine(EMPTY_COMBINE);
                  setCombineDraft(EMPTY_COMBINE);
                }}
                pending={combinePending}
                applied={result.combine}
              />
            </div>

            <Stats report={result.report} />

            <div className="tabs" role="tablist">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={tab === item.id ? 'active' : ''}
                  onClick={() => setTab(item.id)}
                >
                  {item.label}
                  {item.id === 'profile' && profile && profile.issues.length > 0 && (
                    <span className="tab-count">{profile.issues.length}</span>
                  )}
                </button>
              ))}
            </div>

            {tab === 'report' && <QualityReport report={result.report} />}
            {tab === 'profile' && profile && <Profile profile={profile} report={result.report} />}
            {tab === 'preview' && <Preview header={result.header} entries={result.entries} rows={result.rows} />}
          </>
        )}

        <section className="how">
          <h2>What it does</h2>
          <div className="how-grid">
            <div className="how-card">
              <h3>Reads the file properly</h3>
              <p>
                Works out the delimiter and whether the first row is a header. Quoted fields, commas inside a
                field, line breaks inside a field and a byte order mark are all handled.
              </p>
            </div>
            <div className="how-card">
              <h3>Cleans what is certain</h3>
              <p>
                Trims spaces, drops duplicate rows, writes dates as YYYY-MM-DD, turns &ldquo;EGP 1,299.00&rdquo;
                into 1299, writes values that differ only by case one way, and blanks placeholders such as N/A, null or a
                lone dash.
              </p>
            </div>
            <div className="how-card">
              <h3>Flags what is not</h3>
              <p>
                A date that could be 5 April or 4 May, a short form that could mean two things, text sitting in a column of numbers:
                left exactly as they are and listed, with the reason, so you decide.
              </p>
            </div>
            <div className="how-card">
              <h3>Profiles the result</h3>
              <p>
                Types, missing values, distributions, common values and outliers, plus a ranked list of the
                problems that would hurt an analysis most.
              </p>
            </div>
          </div>
        </section>

        <ReportProblem />
      </main>

      <footer className="site-footer">
        <div className="shell footer-inner">
          <span>CSV Cleaner</span>
          <a href="https://github.com/ZeroMaster9/csv-cleaner" target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
        </div>
      </footer>

      {dragging && (
        <div className="drop-overlay">
          <div className="drop-overlay-inner">Drop the CSV to clean it</div>
        </div>
      )}
    </div>
  );
}
