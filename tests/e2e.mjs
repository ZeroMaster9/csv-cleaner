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
await p.getByRole('heading', { name: 'Reading your CSV' }).waitFor({ timeout: 3000 });
await p.screenshot({ path: `${out}/1-reading.png`, fullPage: true });
await p.getByRole('heading', { name: 'Cleaning your CSV' }).waitFor({ timeout: 5000 });
await p.screenshot({ path: `${out}/2-cleaning.png`, fullPage: true });

await p.getByRole('button', { name: /download cleaned csv/i }).waitFor({ timeout: 8000 });
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/3-loaded.png`, fullPage: true });

for (const [n, t] of [['quality','Quality report'],['profile','Profile'],['preview','Preview']]) {
  await p.getByRole('tab', { name: new RegExp('^'+t, 'i') }).click({timeout:5000});
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/4-${n}.png`, fullPage: true });
}

const [csv] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download cleaned csv/i }).click()]);
await csv.saveAs(`${out}/cleaned.csv`);

const [summary] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download summary/i }).click()]);
await summary.saveAs(`${out}/summary.txt`);

console.log('cleaned', csv.suggestedFilename(), '| summary', summary.suggestedFilename(), '| errors', JSON.stringify(errs));
await b.close();
