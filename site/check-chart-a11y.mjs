// Build first: npm run build && npm run site
// Run: node site/check-chart-a11y.mjs <capture-directory> [edge-executable]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const [out, executablePath] = process.argv.slice(2);
assert(out, 'A capture directory is required');
mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  const file = new URL(`./dist${path === '/' ? '/index.html' : path}`, import.meta.url);
  if (!file.href.startsWith(new URL('./dist/', import.meta.url).href)) return res.writeHead(404).end();
  try {
    const body = readFileSync(file);
    res.writeHead(200, { 'Content-Type': types[extname(fileURLToPath(file))] ?? 'application/octet-stream' }).end(body);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;

function luminance(color) {
  const rgb = color.match(/\d+/g)?.map(Number);
  assert.equal(rgb?.length, 3, color);
  return rgb.reduce((total, value, i) => {
    const ch = value / 255;
    return total + [0.2126, 0.7152, 0.0722][i] * (ch <= 0.04045 ? ch / 12.92 : ((ch + 0.055) / 1.055) ** 2.4);
  }, 0);
}
function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
const background = node => {
  for (let el = node; el; el = el.parentElement) {
    const color = getComputedStyle(el).backgroundColor;
    if (color !== 'rgba(0, 0, 0, 0)') return color;
  }
  return 'rgb(255, 255, 255)';
};

try {
  browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'msedge' }), headless: true });
  for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' });
    try {
      page.setDefaultTimeout(8000);
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      const figure = page.locator('[data-theme-pane="page"] > .lc-t-line');
      const points = figure.locator('.lc-pt');
      const first = points.first();
      const hit = first.locator('.lc-hit');
      await hit.waitFor();
      const count = await points.count();
      assert(count >= 2);
      const readStroke = () => hit.evaluate(el => {
        const style = getComputedStyle(el);
        return [style.stroke, style.strokeWidth, style.vectorEffect];
      });
      assert.equal((await readStroke())[0], 'none');
      let tabSteps = 0;
      while (!await first.evaluate(el => document.activeElement === el) && tabSteps < 20) {
        await page.keyboard.press('Tab');
        tabSteps++;
      }
      assert(await first.evaluate(el => el.matches(':focus-visible')));
      const [stroke, weight, vector] = await readStroke();
      const bg = await figure.evaluate(background);
      const grid = await figure.locator('.lc-grid').first().evaluate(el => getComputedStyle(el).stroke);
      const ringContrast = contrast(stroke, bg);
      const gridContrast = contrast(stroke, grid);
      assert(Number.parseFloat(weight) >= 2 && vector === 'non-scaling-stroke');
      assert(ringContrast >= 3 && gridContrast >= 3);
      assert(await first.locator('.lc-tip').isVisible());
      await figure.screenshot({ path: join(out, `focus-${width}-${theme}.png`) });
      for (let i = 1; i < count; i++) {
        await page.keyboard.press('Tab');
        assert(await points.nth(i).evaluate(el => el.matches(':focus-visible')));
      }
      await page.keyboard.press('Tab');
      assert(await figure.locator('summary').evaluate(el => document.activeElement === el));
      await page.keyboard.press('Shift+Tab');
      assert(await points.last().evaluate(el => el.matches(':focus-visible')));
      const box = await hit.boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      assert(await first.evaluate(el => document.activeElement === el && !el.matches(':focus-visible')));
      assert.equal((await readStroke())[0], 'none');

      await page.locator('#g-map').scrollIntoViewIfNeeded();
      const src = page.locator(`#g-map [data-pane="${theme}"] .lc-src`);
      await src.waitFor();
      const [size, ink] = await src.evaluate(el => {
        const style = getComputedStyle(el);
        return [style.fontSize, style.color];
      });
      const sourceBg = await src.evaluate(background);
      const sourceContrast = contrast(ink, sourceBg);
      assert(Number.parseFloat(size) >= 12 && sourceContrast >= 4.5);
      const map = src.locator('xpath=ancestor::figure');
      await map.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await map.screenshot({ path: join(out, `source-${width}-${theme}.png`) });
      console.log(JSON.stringify({ width, theme, tabSteps, count, weight, vector, stroke, bg, grid,
        ringContrast, gridContrast, size, ink, sourceBg, sourceContrast }));
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
