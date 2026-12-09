import { chromium } from 'playwright-core';
const url = process.env.URL || 'http://localhost:4173';
const out = process.env.OUT || '/downloads';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type()==='error' && errs.push(m.text()));
await p.goto(url); await p.waitForTimeout(1000);
await p.screenshot({ path: `${out}/1-loaded.png`, fullPage: true });
for (const [n, t] of [['quality','Quality report'],['profile','Profile'],['preview','Preview']]) {
  await p.getByRole('tab', { name: new RegExp('^'+t, 'i') }).click({timeout:5000});
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/2-${n}.png`, fullPage: true });
}
const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /download/i }).first().click()]);
await d.saveAs(`${out}/cleaned.csv`);
console.log('download', d.suggestedFilename(), 'errors', JSON.stringify(errs));
await b.close();
