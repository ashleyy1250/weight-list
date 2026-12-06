// Runs the in-app pose analysis (beta) on a local clip and prints the result.
// Usage: node scripts/pose-check.mjs <video> <move> [exerciseSearch]
import puppeteer from 'puppeteer-core';
const [file, move = 'squat', search = 'goblet'] = process.argv.slice(2);
const base = process.env.URL || 'http://127.0.0.1:4174';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader'], defaultViewport: { width: 390, height: 844 } });
const page = await browser.newPage();
page.setDefaultTimeout(180000);
await page.goto(base + '?tab=library', { waitUntil: 'networkidle0' });
await page.type('.search', search);
await page.click('.lib-list li');
await page.waitForSelector('.refs');
await page.evaluate(() => [...document.querySelectorAll('.section-head button')].find((b) => b.textContent.includes('Record form')).click());
const input = await page.waitForSelector('.recorder input[type=file]');
await input.uploadFile(file);
await page.waitForSelector('.player video');
await page.evaluate(() => [...document.querySelectorAll('.player .toggle')][0].click());
await page.waitForSelector('.player select');
await page.select('.player select', move);
await page.evaluate(() => [...document.querySelectorAll('.player button')].find((b) => /Analyze/.test(b.textContent)).click());
await page.waitForFunction(() => document.querySelector('.pose-result') || /failed/.test(document.querySelector('.analyzing')?.textContent || ''));
console.log(JSON.stringify(await page.evaluate(() => ({
  meta: document.querySelector('.pose-result .row span')?.textContent,
  metrics: [...document.querySelectorAll('.pose-result .hist tr')].map((r) => r.textContent),
  feedback: [...document.querySelectorAll('.fb-list li')].map((l) => l.textContent),
  error: document.querySelector('.analyzing')?.textContent,
})), null, 2));
await browser.close();
