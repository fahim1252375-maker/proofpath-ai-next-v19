import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PHASE3_WEB_BASE ?? 'http://127.0.0.1:4175';
const routes = ['/', '/login', '/register', '/resources', '/privacy', '/terms'];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
const results = [];

for (const route of routes) {
  await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const focused = [];
  for (let index = 0; index < 24; index += 1) {
    await page.keyboard.press('Tab');
    focused.push(await page.evaluate(() => ({ tag: document.activeElement?.tagName ?? null, text: (document.activeElement?.textContent ?? '').trim().slice(0, 80), id: document.activeElement?.id ?? null })));
  }
  results.push({ route, tabStops: focused.length, nonBodyStops: focused.filter(item => item.tag && item.tag !== 'BODY').length, pass: focused.some(item => item.tag && item.tag !== 'BODY') });
}

await page.goto(`${base}/`, { waitUntil: 'networkidle' });
const menu = page.getByRole('button', { name: /open navigation/i }).first();
const menuExists = await menu.count() > 0;
let menuKeyboardPass = false;
if (menuExists) {
  await menu.focus();
  await page.keyboard.press('Enter');
  menuKeyboardPass = await page.locator('.atlas-public-nav.is-open').count() > 0;
  await page.keyboard.press('Escape');
}
const output = { base, status: results.every(item => item.pass) && (!menuExists || menuKeyboardPass) ? 'PASS' : 'REVIEW', routes: results, mobileMenu: { exists: menuExists, keyboardOpen: menuKeyboardPass }, syntheticOnly: true };
await mkdir('artifacts/phase3-final', { recursive: true });
await writeFile('artifacts/phase3-final/keyboard-audit.json', `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify({ status: output.status, routes: results.length, mobileMenu: output.mobileMenu }));
await context.close();
await browser.close();
