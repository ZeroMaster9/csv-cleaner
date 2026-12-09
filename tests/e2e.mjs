import { readFileSync } from 'node:fs';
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
const emptyApply = p.locator('section.panel', { hasText: 'Empty cells' }).getByRole('button', { name: 'Apply' });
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
const columnsApply = p.locator('section.panel', { hasText: 'Split or merge columns' }).getByRole('button', { name: 'Apply' });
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

const [csv] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download cleaned csv/i }).click()]);
await csv.saveAs(`${out}/cleaned.csv`);

const [summary] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download summary/i }).click()]);
await summary.saveAs(`${out}/summary.txt`);

console.log('cleaned', csv.suggestedFilename(), '| summary', summary.suggestedFilename(), '| errors', JSON.stringify(errs));
await b.close();
