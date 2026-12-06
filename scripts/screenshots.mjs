// Drives the built app in headless Chrome at 390×844 and saves screenshots.
// Usage: npm run build && npx vite preview --port 4174 & node scripts/screenshots.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const shotDir = path.join(root, 'screenshots');
const fixtures = path.join(root, 'scripts', 'fixtures');
const base = process.env.URL || 'http://127.0.0.1:4174';
await mkdir(shotDir, { recursive: true });
const VIEW = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { errors: [], notes: [] };

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader'],
  defaultViewport: VIEW,
});

async function newPageAt(iso) {
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  await page.evaluateOnNewDocument((fixed) => {
    const FIXED = new Date(fixed).getTime();
    const RealDate = Date;
    const t0 = RealDate.now();
    class MockDate extends RealDate {
      constructor(...a) { if (a.length) super(...a); else super(FIXED + (RealDate.now() - t0)); }
      static now() { return FIXED + (RealDate.now() - t0); }
    }
    window.Date = MockDate;
  }, iso);
  page.on('pageerror', (e) => report.errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push('console: ' + m.text()); });
  await page.goto(base, { waitUntil: 'networkidle0' });
  return page;
}

const clickText = (page, sel, text) =>
  page.evaluate((sel, text) => {
    const els = [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed');
    const el = els.find((e) => e.textContent.trim() === text) || els.find((e) => e.textContent.includes(text));
    if (!el) throw new Error(`No ${sel} with text "${text}"`);
    el.click();
  }, sel, text);

async function shot(page, name, { tall = false } = {}) {
  await sleep(250);
  if (tall) {
    const h = await page.evaluate(() => {
      const overlays = [...document.querySelectorAll('.overlay')].filter((o) => o.style.display !== 'none');
      const top = overlays[overlays.length - 1];
      if (top) {
        const body = top.querySelector('.sheet-body');
        const head = top.querySelector('.sheet-head');
        return Math.ceil(body.scrollHeight + head.offsetHeight + 4);
      }
      return Math.ceil(document.documentElement.scrollHeight);
    });
    await page.setViewport({ ...VIEW, height: Math.max(844, Math.min(h, 6000)) });
    await sleep(250);
  }
  await page.screenshot({ path: path.join(shotDir, name) });
  if (tall) await page.setViewport(VIEW);
  console.log('wrote', name);
}

const back = (page) => page.evaluate(() => { const o = [...document.querySelectorAll('.overlay')].filter((x) => x.style.display !== 'none').pop(); o.querySelector('.sheet-head .icon-btn').click(); });

async function buildPlan(page, { target, freqDelta = 0, gym = false, bw }) {
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /Build your first plan|New plan|^\s*Plan$/.test(b.textContent))?.click());
  await page.waitForSelector('.builder');
  await clickText(page, '.builder .chip', target);
  for (let i = 0; i < Math.abs(freqDelta); i++) await page.click(`.builder [aria-label="${freqDelta < 0 ? 'decrease' : 'increase'} frequency"]`);
  if (gym) await clickText(page, '.builder .chip', 'Full gym');
  if (bw) { await page.click('.builder input[placeholder="e.g. 140"]', { clickCount: 3 }); await page.type('.builder input[placeholder="e.g. 140"]', String(bw)); }
}

try {
  // ── Day 1: Monday Nov 16, 2026 ──────────────────────────────
  let page = await newPageAt('2026-11-16T09:30:00');
  await shot(page, '00-empty-today.png');

  await buildPlan(page, { target: 'Glutes', gym: true, bw: 140 });
  await page.evaluate(() => document.querySelector('.overlay .sheet-body').scrollTo(0, 0));
  await shot(page, '01-plan-builder.png');
  await shot(page, '01b-plan-builder-full.png', { tall: true });
  await clickText(page, '.builder button', 'Generate plan');
  await page.waitForSelector('.ex-lines');
  await shot(page, '02-generated-plan.png', { tall: true });
  await clickText(page, '.sticky-actions button', 'Save plan');
  await page.waitForSelector('.plan-hero');
  await shot(page, '02b-plan-sessions-editable.png');
  // open one exercise editor
  await page.click('.el-row');
  await shot(page, '02c-edit-exercise.png', { tall: true });
  await clickText(page, '.seg button', 'Week by week');
  await page.waitForSelector('.wgrid');
  await shot(page, '03-week-by-week-progression.png', { tall: true });
  await back(page);

  // abs 2x (Tue/Thu) and cardio 1x (Mon)
  await page.click('[data-tab=today]');
  await buildPlan(page, { target: 'Abs / core', freqDelta: -1 });
  await clickText(page, '.builder button', 'Generate plan');
  await page.waitForSelector('.ex-lines');
  await clickText(page, '.sticky-actions button', 'Save plan');
  await page.waitForSelector('.plan-hero');
  await back(page);
  await buildPlan(page, { target: 'Cardio', freqDelta: -2 });
  await clickText(page, '.builder button', 'Generate plan');
  await page.waitForSelector('.ex-lines');
  await clickText(page, '.sticky-actions button', 'Save plan');
  await page.waitForSelector('.plan-hero');
  await back(page);
  await sleep(200);
  const due = await page.$$eval('.due-card', (els) => els.length);
  report.notes.push(`Today (Mon) shows ${due} plan sessions`);
  await shot(page, '04-today-multiple-plans.png', { tall: true });
  await page.click('[data-tab=plans]');
  await shot(page, '04b-plans-list.png');

  // log Day A: hit everything except exercise #2 (missed reps)
  await page.click('[data-tab=today]');
  await clickText(page, '.due-card button', 'Start & log workout');
  await page.waitForSelector('.log-card');
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.log-card')];
    const setVal = (input, v) => {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      proto.set.call(input, v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    cards[1].querySelectorAll('input[aria-label^="Reps"]').forEach((i, idx) => setVal(i, String(Math.max(1, Number(i.value) - (idx + 1)))));
  });
  await sleep(100);
  await page.evaluate(() => document.querySelectorAll('.setcheck').forEach((b) => b.click()));
  await sleep(200);
  await shot(page, '05a-logging-day1.png');
  await clickText(page, '.log button', 'Save workout');
  await sleep(300);

  // limitations → library filtering
  await page.click('[data-tab=me]');
  await clickText(page, '.toggle', 'Bad knees');
  await clickText(page, '.toggle', 'No jumping / high impact');
  await shot(page, '06a-limitations.png');
  await page.click('[data-tab=library]');
  await page.select('select[aria-label=Area]', 'lower');
  await page.type('.search', 'squat');
  await shot(page, '06b-library-filtered-by-limitations.png');
  await page.click('.limit-bar .toggle');
  await sleep(200);
  await shot(page, '06c-library-hidden-with-reasons.png');
  await page.click('.limit-bar .toggle');
  await page.select('select[aria-label=Area]', 'all');
  await page.click('.search', { clickCount: 3 });
  await page.keyboard.press('Backspace');

  // exercise detail with references
  await page.type('.search', 'goblet');
  await page.click('.lib-list li');
  await page.waitForSelector('.refs');
  await page.type('.add-ref input[placeholder^="Paste"]', 'https://www.youtube.com/watch?v=MeIiIdhvXT4');
  await page.type('.add-ref input[placeholder^="Label"]', 'Goblet squat tutorial');
  await clickText(page, '.add-ref button', 'Add link');
  const photoInput = await page.$('.add-ref input[type=file][accept="image/*"]');
  await photoInput.uploadFile(path.join(fixtures, 'ref-photo.jpg'));
  await page.waitForSelector('.ref-item img', { timeout: 10000 }).catch(() => report.notes.push('photo ref did not render'));
  await shot(page, '07-exercise-references.png', { tall: true });

  // form studio: upload a real squat clip (CC BY 3.0, Wikimedia Commons)
  await clickText(page, '.section-head button', 'Record form');
  await page.waitForSelector('.recorder');
  const vidInput = await page.$('.recorder input[type=file]');
  await vidInput.uploadFile(path.join(fixtures, 'squat-demo.webm'));
  await page.waitForSelector('.player video', { timeout: 15000 });
  await sleep(800);
  await page.evaluate(() => { const v = document.querySelector('.player video'); v.currentTime = 2.2; });
  await page.evaluate(() => {
    const items = [...document.querySelectorAll('.checklist li')];
    [0, 1, 2].forEach((i) => items[i]?.click());
    document.querySelectorAll('.checklist.mistakes li')[0]?.click();
  });
  await page.type('.player textarea', 'Depth good, chest dropped on rep 3. Brace harder.');
  await clickText(page, '.speed button', '0.25x');
  await shot(page, '08-form-video-checklist.png', { tall: true });

  // pose beta
  await clickText(page, '.player .toggle', 'On-device pose analysis');
  await clickText(page, '.player button', 'Analyze this video');
  const poseOk = await page
    .waitForFunction(() => document.querySelector('.pose-result') || /failed/.test(document.querySelector('.analyzing')?.textContent || ''), { timeout: 180000 })
    .then(() => page.evaluate(() => (document.querySelector('.pose-result') ? 'ok' : document.querySelector('.analyzing').textContent)))
    .catch((e) => 'timeout: ' + e.message);
  report.notes.push('pose analysis: ' + poseOk);
  if (poseOk === 'ok') {
    report.pose = await page.evaluate(() => ({ metrics: [...document.querySelectorAll('.pose-result .hist tr')].map((r) => r.textContent), feedback: [...document.querySelectorAll('.fb-list li')].map((l) => l.textContent), meta: document.querySelector('.pose-result .row span')?.textContent }));
    await sleep(1200);
    await page.evaluate(() => document.querySelector('.pose-result').scrollIntoView());
    await shot(page, '09-pose-analysis-beta.png');
  }

  // in-app camera recording (Chrome fake camera)
  await clickText(page, '.recorder button', 'Open camera');
  await page.waitForSelector('.cam.live', { timeout: 10000 }).catch(() => report.notes.push('camera did not go live'));
  await clickText(page, '.recorder button', 'Record').catch((e) => report.notes.push('record btn: ' + e.message));
  await sleep(2500);
  await page.evaluate(() => document.querySelector('.cam')?.scrollIntoView());
  await shot(page, '10-in-app-recording.png');
  await clickText(page, '.recorder button', 'Stop & save').catch((e) => report.notes.push('stop btn: ' + e.message));
  await sleep(1500);
  const vids = await page.$$eval('.vids .chip', (e) => e.length);
  report.notes.push(`form videos after in-app recording: ${vids}`);
  await page.close();

  // ── Day 8: Monday Nov 23 — next Day A shows last time + suggestions ──
  page = await newPageAt('2026-11-23T09:30:00');
  await clickText(page, '.due-card button', 'Start & log workout');
  await page.waitForSelector('.log-card');
  await shot(page, '11-set-logging-with-suggestions.png', { tall: true });
  report.suggestions = await page.$$eval('.sug span', (els) => els.map((e) => e.textContent));
  await page.evaluate(() => document.querySelectorAll('.setcheck').forEach((b) => b.click()));
  await clickText(page, '.log button', 'Save workout');
  await sleep(300);
  await page.click('[data-tab=progress]');
  await shot(page, '12-progress-history.png', { tall: true });
  await page.close();
} catch (err) {
  report.errors.push('script: ' + err.stack);
  const pages = await browser.pages();
  await pages[pages.length - 1].screenshot({ path: path.join(shotDir, 'error.png') }).catch(() => {});
} finally {
  await browser.close();
  await writeFile(path.join(root, 'scripts', 'screenshot-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
