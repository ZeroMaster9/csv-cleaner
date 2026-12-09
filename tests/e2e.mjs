import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const url = process.env.URL || 'http://localhost:4173';
const out = process.env.OUT || '/downloads';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type()==='error' && errs.push(m.text()));
await p.goto(url); await p.waitForTimeout(1000);

// A fresh open is the empty dropzone, with no file loaded and no results on screen.
await p.getByRole('heading', { name: 'Drop your CSV here' }).waitFor({ timeout: 5000 });
if (await p.getByRole('button', { name: /download/i }).count()) throw new Error('a result is on screen before any file was chosen');
await p.screenshot({ path: `${out}/0-empty.png`, fullPage: true });

// The way to report a problem sits at the bottom of the page, on the empty page too.
const reportBox = p.locator('.report-box');
await reportBox.waitFor({ timeout: 5000 });
const reportControl = reportBox.locator('a, button').first();
if (!(await reportControl.count())) throw new Error('the report a problem box has no button');
if (!/report a problem/i.test(await reportControl.innerText())) throw new Error('the report box button is not named Report a problem');
const reportHref = await reportControl.getAttribute('href');
if (reportHref !== null && !/^https?:/i.test(reportHref)) throw new Error('the report button points at ' + reportHref);
await p.locator('.report-box').scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/0b-report.png` });

// Loading a file shows the two stages before the results.
await p.getByRole('button', { name: /load the sample file/i }).click();
await p.getByRole('heading', { name: 'Reading the file' }).waitFor({ timeout: 3000 });
await p.screenshot({ path: `${out}/1-reading.png`, fullPage: true });
await p.getByRole('heading', { name: 'Cleaning the file' }).waitFor({ timeout: 5000 });
await p.screenshot({ path: `${out}/2-cleaning.png`, fullPage: true });

await p.getByRole('button', { name: /download cleaned csv/i }).waitFor({ timeout: 8000 });
await p.waitForTimeout(400);
if (await p.getByRole('button', { name: /download with new columns/i }).count()) throw new Error('a columns download is offered before any column change');
await p.screenshot({ path: `${out}/3-loaded.png`, fullPage: true });

for (const [n, t] of [['quality','Quality report'],['profile','Profile'],['preview','Preview']]) {
  await p.getByRole('tab', { name: new RegExp('^'+t, 'i') }).click({timeout:5000});
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/4-${n}.png`, fullPage: true });
}

// Empty cells: the choice only stages, Apply drops the rows, and Apply again puts them back.
const rowsOutValue = () => p.locator('.stat', { hasText: 'Rows out' }).locator('.stat-value').innerText();
const beforeDrop = await rowsOutValue();
const emptyApply = p.getByRole('button', { name: 'Apply empty cell changes' });
await p.getByRole('combobox', { name: 'Empty cells in Notes' }).selectOption('drop');
await p.waitForTimeout(400);
if ((await rowsOutValue()) !== beforeDrop) throw new Error('choosing a drop for empty cells applied without pressing Apply');
await emptyApply.click();
await p.waitForTimeout(500);
if ((await rowsOutValue()) === beforeDrop) throw new Error('dropping rows for an empty Notes cell changed nothing');
if (!(await p.getByRole('button', { name: /download summary/i }).isVisible())) throw new Error('results vanished after the empty cell choice');
await p.getByRole('combobox', { name: 'Empty cells in Notes' }).selectOption('keep');
await emptyApply.click();
await p.waitForTimeout(500);
if ((await rowsOutValue()) !== beforeDrop) throw new Error('putting the empty cells back did not restore rows out');

// Splitting a column only stages the choice; Apply adds the columns, and Reset puts them back.
const columnsApply = p.getByRole('button', { name: 'Apply column changes' });
await p.getByRole('combobox', { name: 'Column to split' }).selectOption('Customer');
await p.getByRole('combobox', { name: 'Separator to split on' }).selectOption('space');
await p.waitForTimeout(500);
if (await p.getByRole('columnheader', { name: 'Customer 1' }).count()) throw new Error('picking a split column applied without pressing Apply');
await p.screenshot({ path: `${out}/5-panels.png`, fullPage: true });
await columnsApply.click();
await p.waitForTimeout(500);
if (!(await p.getByRole('columnheader', { name: 'Customer 1' }).count())) throw new Error('splitting Customer added no columns');
if (await columnsApply.isEnabled()) throw new Error('Apply stayed live after the choices were applied');
await p.screenshot({ path: `${out}/5b-applied.png`, fullPage: true });

// Two downloads: the cleaned file on its own, and the cleaned file with the new columns.
const columnsButton = p.getByRole('button', { name: /download with new columns/i });
if (!(await columnsButton.count())) throw new Error('no download offered for the split and merged columns');
const [plain] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download cleaned csv/i }).click()]);
await plain.saveAs(`${out}/plain.csv`);
const [withColumns] = await Promise.all([p.waitForEvent('download'), columnsButton.click()]);
await withColumns.saveAs(`${out}/with-columns.csv`);
const plainHeader = readFileSync(`${out}/plain.csv`, 'utf8').split('\n')[0];
const columnsHeader = readFileSync(`${out}/with-columns.csv`, 'utf8').split('\n')[0];
if (plainHeader.includes('Customer 1')) throw new Error('the cleaned download carries the split columns');
if (!columnsHeader.includes('Customer 1')) throw new Error('the columns download is missing the split columns');
if (!withColumns.suggestedFilename().includes('columns')) throw new Error('unexpected columns filename: ' + withColumns.suggestedFilename());
await p.getByRole('button', { name: /reset columns/i }).click();
await p.waitForTimeout(400);
if (await p.getByRole('columnheader', { name: 'Customer 1' }).count()) throw new Error('reset columns left the split columns behind');
if (await p.getByRole('button', { name: /download with new columns/i }).count()) throw new Error('the columns download stayed after the columns were reset');

// Sorting: its own box and its own Apply. Picking a column stages the choice,
// Apply moves the rows, and Reset order puts them back.
await p.getByRole('tab', { name: /^Preview/i }).click();
await p.waitForTimeout(400);
const totalIndex = (await p.locator('.grid-table.preview thead th').allInnerTexts())
  .map((text) => text.trim().toLowerCase())
  .indexOf('total');
if (totalIndex < 0) throw new Error('the preview has no Total column');
const totalValues = async () =>
  (await p.locator(`.grid-table.preview tbody tr td:nth-child(${totalIndex + 1})`).allInnerTexts())
    .map((text) => text.trim())
    .filter((text) => text && text !== '·');
const firstRow = () => p.locator('.grid-table.preview tbody tr').first().innerText();
const beforeSort = await firstRow();
const sortApply = p.getByRole('button', { name: 'Apply sort' });
if (!(await p.getByRole('heading', { name: 'Sort rows' }).count())) throw new Error('the sort box is missing');
await p.getByRole('combobox', { name: 'Column to sort by' }).selectOption('Total');
await p.getByRole('combobox', { name: 'Sort as numbers or letters' }).selectOption('number');
await p.getByRole('combobox', { name: 'Sort direction' }).selectOption('desc');
await p.waitForTimeout(400);
if ((await firstRow()) !== beforeSort) throw new Error('picking a sort column moved the rows before Apply');
await p.evaluate(() => window.scrollTo(0, 0));
await p.screenshot({ path: `${out}/6-sort-staged.png`, fullPage: true });
await sortApply.click();
await p.waitForTimeout(500);
const sortedTotals = (await totalValues()).map((text) => Number(text.replace(/[^0-9.-]/g, '')));
if (sortedTotals.length < 2) throw new Error('no numbers on screen to check the sort against');
for (let i = 1; i < sortedTotals.length; i += 1) {
  if (sortedTotals[i - 1] < sortedTotals[i]) throw new Error('sorting by Total descending left the rows out of order: ' + sortedTotals.join(', '));
}
if ((await firstRow()) === beforeSort) throw new Error('applying the sort moved nothing');
if (await sortApply.isEnabled()) throw new Error('the sort Apply stayed live after the sort was applied');
await p.evaluate(() => window.scrollTo(0, 0));
await p.screenshot({ path: `${out}/6b-sorted.png`, fullPage: true });

// The cleaned download follows the row order on screen.
const firstOrderId = (await p.locator('.grid-table.preview tbody tr').first().locator('td').nth(1).innerText()).trim();
const [sortedFile] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download cleaned csv/i }).click()]);
await sortedFile.saveAs(`${out}/sorted.csv`);
const sortedLines = readFileSync(`${out}/sorted.csv`, 'utf8').trim().split('\n');
const sortedFirstId = sortedLines[1].split(',')[0].replace(/"/g, '').trim();
if (sortedFirstId !== firstOrderId) throw new Error(`the cleaned download kept the old row order: ${sortedFirstId} instead of ${firstOrderId}`);
await p.getByRole('button', { name: /reset order/i }).click();
await p.waitForTimeout(400);
if ((await firstRow()) !== beforeSort) throw new Error('reset order did not put the rows back');

// Filtering: its own box and its own Apply. Picking a column and a value stages
// the choice, Apply keeps only the matching rows, and Reset filter puts them
// back.
const rowsCount = async () => {
  const text = await p.locator('.preview-head p.muted').innerText();
  const match = text.match(/of (\d+) rows/);
  return match ? Number(match[1]) : -1;
};
if (!(await p.getByRole('heading', { name: 'Filter rows' }).count())) throw new Error('the filter box is missing');
const beforeFilter = await rowsCount();
const filterApply = p.getByRole('button', { name: 'Apply filter' });
if (await filterApply.isEnabled()) throw new Error('the filter Apply is live before a column and a value are chosen');
await p.getByRole('combobox', { name: 'Column to filter on' }).selectOption('Total');
await p.getByRole('combobox', { name: 'Filter condition' }).selectOption('more');
await p.locator('input[aria-label="Value to keep rows on"]').fill('500');
await p.waitForTimeout(400);
if ((await rowsCount()) !== beforeFilter) throw new Error('picking a filter changed the rows before Apply');
await p.evaluate(() => window.scrollTo(0, 0));
await p.screenshot({ path: `${out}/8-filter-staged.png`, fullPage: true });
await filterApply.click();
await p.waitForTimeout(600);
const afterFilter = await rowsCount();
if (!(afterFilter > 0 && afterFilter < beforeFilter)) throw new Error(`filtering kept ${afterFilter} of ${beforeFilter} rows`);
const filterLine = await p.locator('.panel', { hasText: 'Filter rows' }).locator('.applied-list li').innerText();
const keptMatch = filterLine.match(/(\d[\d,]*) of ([\d,]+) rows kept/);
if (!keptMatch) throw new Error('the filter did not say how many rows it kept: ' + filterLine);
if (Number(keptMatch[1].replace(/,/g, '')) !== afterFilter) {
  throw new Error(`the filter counted ${keptMatch[1]} rows kept but the preview shows ${afterFilter}`);
}
if (Number(keptMatch[2].replace(/,/g, '')) !== beforeFilter) throw new Error('the filter did not count the rows it started from');
const filterTotals = (await totalValues()).map((text) => Number(text.replace(/[^0-9.-]/g, '')));
if (!filterTotals.length) throw new Error('no numbers on screen after filtering');
for (const total of filterTotals) {
  if (!(total > 500)) throw new Error('a row below the filter value was kept: ' + total);
}
const barText = await p.locator('.result-title p').innerText();
if (!/Filtered on Total/.test(barText)) throw new Error('the result line does not say the rows are filtered');
const [filteredFile] = await Promise.all([
  p.waitForEvent('download'),
  p.getByRole('button', { name: /download cleaned csv/i }).click()
]);
await filteredFile.saveAs(`${out}/filtered.csv`);
const filteredLines = readFileSync(`${out}/filtered.csv`, 'utf8').trim().split('\n');
if (filteredLines.length - 1 !== afterFilter) {
  throw new Error(`the cleaned download has ${filteredLines.length - 1} rows, the screen shows ${afterFilter}`);
}
await p.evaluate(() => window.scrollTo(0, 0));
await p.screenshot({ path: `${out}/8b-filtered.png`, fullPage: true });
await p.getByRole('button', { name: /reset filter/i }).click();
await p.waitForTimeout(500);
if ((await rowsCount()) !== beforeFilter) throw new Error('reset filter did not put the rows back');

// Combining a second file: its own box, its own Apply. Picking a file stages
// it, Apply stacks its rows, and Reset merge takes them back out.
const beforeCombine = await rowsCount();
const secondFile = `${out}/second.csv`;
writeFileSync(secondFile, 'Order ID,Coupon\nORD-1000,10\nORD-1001,20\nORD-1002,\n');
if (!(await p.getByRole('heading', { name: 'Combine another file' }).count())) throw new Error('the combine box is missing');
await p.locator('input[aria-label="Second CSV file"]').setInputFiles(secondFile);
await p.waitForTimeout(600);
if ((await rowsCount()) !== beforeCombine) throw new Error('picking a second file changed the rows before Apply');
await p.getByRole('button', { name: 'Apply merge' }).click();
await p.waitForTimeout(700);
const stackedRows = await rowsCount();
if (stackedRows !== beforeCombine + 3) throw new Error(`stacking the second file gave ${stackedRows} rows instead of ${beforeCombine + 3}`);
if (!(await p.getByRole('columnheader', { name: 'Coupon' }).count())) throw new Error('the stacked file has no Coupon column');
if (!(await p.getByRole('button', { name: /download combined csv/i }).count())) throw new Error('no download offered for the combined file');
await p.evaluate(() => window.scrollTo(0, 0));
await p.screenshot({ path: `${out}/7-combined.png`, fullPage: true });
await p.getByRole('button', { name: /reset merge/i }).click();
await p.waitForTimeout(500);
if ((await rowsCount()) !== beforeCombine) throw new Error('reset merge left the other rows behind');
if (await p.getByRole('columnheader', { name: 'Coupon' }).count()) throw new Error('reset merge left the Coupon column behind');

// Joining on a shared column adds its columns without adding rows.
await p.locator('input[aria-label="Second CSV file"]').setInputFiles(secondFile);
await p.waitForTimeout(500);
await p.getByRole('combobox', { name: 'How to combine the two files' }).selectOption('join');
await p.getByRole('combobox', { name: 'Column to match rows on' }).selectOption('Order ID');
await p.getByRole('button', { name: 'Apply merge' }).click();
await p.waitForTimeout(700);
if ((await rowsCount()) !== beforeCombine) throw new Error('joining added or dropped rows');
if (!(await p.getByRole('columnheader', { name: 'Coupon' }).count())) throw new Error('joining added no columns');
await p.getByRole('button', { name: /reset merge/i }).click();
await p.waitForTimeout(400);

const [csv] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download cleaned csv/i }).click()]);
await csv.saveAs(`${out}/cleaned.csv`);

const [summary] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download summary/i }).click()]);
await summary.saveAs(`${out}/summary.txt`);

console.log('cleaned', csv.suggestedFilename(), '| summary', summary.suggestedFilename(), '| errors', JSON.stringify(errs));
await b.close();
