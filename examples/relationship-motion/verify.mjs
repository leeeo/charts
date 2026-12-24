// Hidden-browser check of the relationship motion prototype (Playwright, Edge, headless).
//   npm run build && node examples/relationship-motion/build.mjs
//   node examples/relationship-motion/verify.mjs [--out DIR] [--only static|matrix|entrance|emphasis|centre|cpu]
// Starts its own server (serve.mjs) with the strict CSP, drives the real page and prints one JSON report.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const out = arg('out', 'relationship-motion-report');
const only = arg('only', '');
const port = Number(arg('port', 4191));
mkdirSync(out, { recursive: true });

const server = spawn(process.execPath, [fileURLToPath(new URL('serve.mjs', import.meta.url)), String(port)], { stdio: 'ignore', windowsHide: true });
await new Promise((r) => setTimeout(r, 800));
const base = `http://127.0.0.1:${port}/examples/relationship-motion/`;
const CODES = ['005930', '006400', '009150', '012450', '013360', '047810', '003070', '277810'];
const NAMES = { '005930': '삼성전자', '006400': '삼성SDI', '009150': '삼성전기', '012450': '한화에어로스페이스', '013360': '일성건설', '047810': '한국항공우주산업', '003070': '코오롱글로벌', '277810': '레인보우로보틱스' };

/** Page-side helpers, injected before any script runs. */
const helpers = () => {
  window.__csp = []; window.__cls = 0;
  addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  const fig = () => [...document.querySelectorAll('figure.lc-rel-i')].find((f) => f.getClientRects().length);
  const eff = (el, stop) => { let o = 1; for (let n = el; n && n !== stop; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const rect = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
  window.__snap = () => {
    const f = fig(), svg = f.querySelector('svg');
    return {
      labels: [...f.querySelectorAll('.lc-rel-label')].map((t) => ({ id: t.closest('[data-rel-id]').dataset.relId, ...rect(t.getBoundingClientRect()), op: eff(t, svg) })),
      nodes: [...f.querySelectorAll('[data-rel-id] .lc-rel-node')].map((c) => ({ id: c.closest('[data-rel-id]').dataset.relId, ...rect(c.getBoundingClientRect()) })),
      svg: rect(svg.getBoundingClientRect()),
    };
  };
  window.__probe = () => {
    const f = fig();
    return {
      center: f.querySelector('.lc-rel-center')?.closest('[data-rel-id]')?.dataset.relId,
      nodes: f.querySelectorAll('[data-rel-id]').length, edges: f.querySelectorAll('[data-rel-edge]').length,
      labels: f.querySelectorAll('.lc-rel-label').length, animations: mine(),
      masks: f.querySelectorAll('[mask]').length, ghosts: f.querySelectorAll('svg > g[aria-hidden]').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, height: document.documentElement.scrollHeight,
      detail: f.querySelector('.lc-rel-detail')?.textContent ?? '', count: document.getElementById('count')?.textContent ?? '',
      focus: document.activeElement?.closest?.('[data-rel-id]')?.dataset.relId ?? (document.activeElement?.className || document.activeElement?.tagName),
    };
  };
  const mine = () => document.getAnimations().filter((a) => a.playState === 'running' && fig()?.contains(a.effect?.target)).length;
  window.__mine = mine;
  window.__idle = () => new Promise((res) => { const t0 = performance.now(); const tick = () => { if (!mine() || performance.now() - t0 > 4000) res(performance.now() - t0); else requestAnimationFrame(tick); }; tick(); });
  window.__frames = (ms, geometry) => new Promise((res) => {
    const frames = [], t0 = performance.now(); let prev = t0;
    const tick = (t) => { frames.push({ t: t - t0, dt: t - prev, a: mine(), ...(geometry ? window.__snap() : {}) }); prev = t; if (t - t0 < ms) requestAnimationFrame(tick); else res(frames); };
    requestAnimationFrame(tick);
  });
  window.__go = (code, hops) => { history.pushState(null, '', `?c=${code}&h=${hops}`); dispatchEvent(new PopStateEvent('popstate')); };
};

const touches = (a, b, pad = 0.5) => a.x < b.x + b.w - pad && a.x + a.w > b.x + pad && a.y < b.y + b.h - pad && a.y + a.h > b.y + pad;
/** Visible-label overlaps in one snapshot: label/label, label/other node, label outside the drawing. */
function overlaps(s, minOpacity = 0.02) {
  const vis = s.labels.filter((l) => l.op > minOpacity);
  let n = 0;
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) if (touches(vis[i], vis[j])) n++;
    for (const c of s.nodes) if (c.id !== vis[i].id && touches(vis[i], c)) n++;
    const l = vis[i];
    if (l.x < s.svg.x - 1 || l.y < s.svg.y - 1 || l.x + l.w > s.svg.x + s.svg.w + 1 || l.y + l.h > s.svg.y + s.svg.h + 1) n++;
  }
  return n;
}
const stat = (frames) => {
  const dts = frames.slice(1).map((f) => f.dt).sort((a, b) => a - b);
  return { frames: frames.length, p50: +dts[Math.floor(dts.length / 2)]?.toFixed(1), p95: +dts[Math.floor(dts.length * 0.95)]?.toFixed(1), max: +dts.at(-1)?.toFixed(1), dropped: dts.filter((d) => d > 50).length };
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const report = { when: new Date().toISOString(), problems: [] };
const problem = (msg) => { report.problems.push(msg); };
const log = (...a) => console.error(...a);
const VIEWS = { 390: { width: 390, height: 844 }, 1440: { width: 1440, height: 900 } };

async function open(width, scheme, motion, url, opts = {}) {
  const ctx = await browser.newContext({ viewport: VIEWS[width], colorScheme: scheme, reducedMotion: motion, hasTouch: !!opts.touch, isMobile: !!opts.touch, javaScriptEnabled: opts.js !== false });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  if (opts.js !== false) await page.addInitScript(helpers);
  await page.goto(base + url, { waitUntil: 'load' });
  if (opts.cpu) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.cpu }); }
  return { ctx, page, errors };
}

// 1. No JavaScript: the server render alone is complete.
if (!only || only === 'static') {
  const { ctx, page } = await open(1440, 'light', 'no-preference', '', { js: false });
  const r = await page.evaluate(() => {
    const f = document.querySelector('#wide figure');
    return { nodes: f.querySelectorAll('.lc-rel-node').length, edges: f.querySelectorAll('.lc-rel-e').length, labels: f.querySelectorAll('.lc-rel-label').length,
      detail: f.querySelector('.lc-rel-detail')?.textContent, masks: f.querySelectorAll('[mask]').length, tabstops: f.querySelectorAll('[tabindex]').length };
  });
  report.static = r;
  if (r.nodes !== 6 || r.edges !== 6 || r.labels !== 6 || r.masks) problem(`static render incomplete ${JSON.stringify(r)}`);
  await ctx.close();
}

// 2. Matrix: every company as centre, 1 and 2 steps, both widths and themes, motion on and off. Final state only.
if (!only || only === 'matrix') {
  report.matrix = [];
  for (const width of [390, 1440]) for (const scheme of ['light', 'dark']) for (const motion of ['no-preference', 'reduce']) {
    const { ctx, page, errors } = await open(width, scheme, motion, '');
    for (const hops of [1, 2]) for (const code of CODES) {
      await page.evaluate(([c, h]) => window.__go(c, h), [code, hops]);
      await page.evaluate(() => window.__idle());
      const p = await page.evaluate(() => ({ ...window.__probe(), snap: window.__snap() }));
      const row = { width, scheme, motion, code, hops, nodes: p.nodes, edges: p.edges, labels: p.labels, center: p.center, overlaps: overlaps(p.snap, 0.99), overflow: p.overflow, anim: p.animations, ghosts: p.ghosts, masks: p.masks };
      report.matrix.push(row);
      if (row.center !== code || row.overlaps || row.overflow > 0 || row.anim || row.ghosts || row.masks) problem(`matrix ${JSON.stringify(row)}`);
    }
    const csp = await page.evaluate(() => window.__csp);
    if (errors.length || csp.length) problem(`matrix ${width}/${scheme}/${motion}: errors ${JSON.stringify(errors)} csp ${JSON.stringify(csp)}`);
    await ctx.close();
  }
  report.matrixSummary = { rows: report.matrix.length, missingLabels: report.matrix.filter((r) => r.labels < r.nodes).length, overlaps: report.matrix.reduce((a, r) => a + r.overlaps, 0) };
}

// 3. Entrance: once, within 1.2 s, names readable from the first frame, no layout shift, never again.
if (!only || only === 'entrance') {
  report.entrance = {};
  for (const motion of ['no-preference', 'reduce']) for (const width of [390, 1440]) {
    const { ctx, page } = await open(width, 'light', motion, '');
    await page.waitForFunction(() => document.querySelector('figure.lc-rel-i [data-rel-edge]'));
    await page.waitForTimeout(400);
    const hidden = await page.evaluate(() => ({ masks: document.querySelectorAll('[mask]').length, running: window.__mine() }));
    const run = await page.evaluate(() => new Promise((res) => {
      const f = [...document.querySelectorAll('figure.lc-rel-i')].find((x) => x.getClientRects().length);
      const t0 = performance.now(); let start = null, minOp = 1;
      const tick = () => {
        const now = performance.now();
        for (const l of f.querySelectorAll('.lc-rel-label')) minOp = Math.min(minOp, Number(getComputedStyle(l).opacity));
        if (window.__mine() > 0 && start === null) start = now;
        if ((start !== null && window.__mine() === 0) || now - t0 > 3000) res({ startedAfterMs: start === null ? null : Math.round(start - t0), durationMs: start === null ? 0 : Math.round(now - start), minLabelOpacity: minOp });
        else requestAnimationFrame(tick);
      };
      f.scrollIntoView({ block: 'center' });
      tick();
    }));
    const p = await page.evaluate(() => ({ ...window.__probe(), cls: window.__cls }));
    // a second scroll away and back must not play it again
    await page.evaluate(() => { window.scrollTo(0, 0); });
    await page.waitForTimeout(150);
    await page.evaluate(() => document.querySelector('figure.lc-rel-i').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(150);
    const again = await page.evaluate(() => window.__mine());
    report.entrance[`${motion}/${width}`] = { beforeVisible: hidden, ...run, cls: p.cls, masksLeft: p.masks, replayed: again };
    const e = report.entrance[`${motion}/${width}`];
    if (motion === 'no-preference' && (!hidden.masks || hidden.running || e.durationMs < 100 || e.durationMs > 1200 || e.minLabelOpacity < 1)) problem(`entrance ${JSON.stringify(e)}`);
    if (motion === 'reduce' && (hidden.masks || e.durationMs)) problem(`entrance under reduced motion ${JSON.stringify(e)}`);
    if (e.cls > 0.001 || e.masksLeft || e.replayed) problem(`entrance cls/mask/replay ${JSON.stringify(e)}`);
    await ctx.close();
  }
}

// 4. Emphasis with mouse, keyboard and touch; dimmed marks keep 3:1 contrast; the detail is text.
if (!only || only === 'emphasis') {
  report.emphasis = {};
  for (const scheme of ['light', 'dark']) {
    const { ctx, page } = await open(1440, scheme, 'no-preference', '');
    await page.evaluate(() => window.__idle());
    const node = page.locator('#wide [data-rel-id="006400"] .lc-rel-node');
    await node.hover();
    await page.waitForTimeout(400);
    const hv = await page.evaluate(() => {
      const f = document.querySelector('#wide figure');
      const dim = f.querySelector('.lc-rel-e.is-dim .lc-rel-line'), strong = f.querySelector('.lc-rel-e.is-strong .lc-rel-line');
      const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const rgb = (s) => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const bg = rgb(getComputedStyle(document.body).backgroundColor);
      const blend = (fg, a) => fg.map((x, i) => x * a + bg[i] * (1 - a));
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const dimEl = dim.closest('.lc-rel-e'), op = Number(getComputedStyle(dimEl).opacity);
      const dimNode = f.querySelector('.lc-rel-point.is-dim .lc-rel-node');
      return {
        strong: f.querySelectorAll('.is-strong').length, dim: f.querySelectorAll('.is-dim').length, on: f.classList.contains('lc-rel-on'),
        strongWidth: getComputedStyle(strong).strokeWidth, dimWidth: getComputedStyle(dim).strokeWidth,
        dimLineContrast: +ratio(blend(rgb(getComputedStyle(dim).stroke), op), bg).toFixed(2),
        dimNodeContrast: +ratio(blend(rgb(getComputedStyle(dimNode).stroke), Number(getComputedStyle(dimNode).opacity)), bg).toFixed(2),
        title: f.querySelector('.lc-rel-dt')?.textContent, lines: [...f.querySelectorAll('.lc-rel-dl li')].map((l) => l.textContent), live: f.querySelector('.lc-rel-detail').getAttribute('aria-live'),
      };
    });
    await page.mouse.move(5, 5);
    const left = await page.evaluate(() => ({ on: document.querySelector('#wide figure').classList.contains('lc-rel-on'), title: document.querySelector('#wide .lc-rel-dt').textContent }));
    // keyboard: Tab reaches a company, focus emphasises it and announces politely
    await page.locator('#wide [data-rel-id="005930"]').focus();
    const kb = await page.evaluate(() => ({ on: document.querySelector('#wide figure').classList.contains('lc-rel-on'), live: document.querySelector('#wide .lc-rel-detail').getAttribute('aria-live'), ring: getComputedStyle(document.activeElement.querySelector('.lc-rel-node')).strokeWidth }));
    report.emphasis[scheme] = { hover: hv, afterLeave: left, focus: kb };
    if (parseFloat(hv.strongWidth) < 3 || parseFloat(hv.dimWidth) > 1.5 || hv.strong < 3 || !hv.dim || !hv.on || hv.dimLineContrast < 3 || hv.dimNodeContrast < 3 || !/삼성SDI/.test(hv.title) || hv.live !== 'off' || left.on || !kb.on || kb.live !== 'polite') problem(`emphasis ${scheme} ${JSON.stringify(report.emphasis[scheme])}`);
    await ctx.close();
  }
  const { ctx, page } = await open(390, 'light', 'no-preference', '', { touch: true });
  await page.evaluate(() => window.__idle());
  await page.locator('#compact [data-rel-id="006400"] .lc-rel-node').tap();
  const tap = await page.evaluate(() => ({ pressed: document.querySelector('#compact [data-rel-id="006400"]').getAttribute('aria-pressed'), on: document.querySelector('#compact figure').classList.contains('lc-rel-on'), go: !!document.querySelector('#compact .lc-rel-go'), goHeight: document.querySelector('#compact .lc-rel-go')?.getBoundingClientRect().height }));
  report.emphasis.touch = tap;
  if (tap.pressed !== 'true' || !tap.on || !tap.go || tap.goHeight < 44) problem(`touch ${JSON.stringify(tap)}`);
  await ctx.close();
}

// 5. Change of centre: frames, overlap during the move, focus, history, shared event.
report.centre = { frames: [], focus: {} };
if (!only || only === 'centre') {
  for (const width of [390, 1440]) for (const scheme of ['light', 'dark']) for (const motion of ['no-preference', 'reduce']) {
    log('centre', width, scheme, motion);
    const { ctx, page } = await open(width, scheme, motion, '');
    await page.evaluate(() => window.__idle());
    let from = '005930', worst = { timing: null, overlap: 0, frames: 0 }, durations = [], hidden = 0;
    for (const hops of [1, 2]) for (const code of [...CODES.slice(1), '005930']) {
      // timing pass: timestamps only
      await page.evaluate(([c, h]) => window.__go(c, h), [code, hops]);
      const timing = await page.evaluate(() => window.__frames(700, false));
      await page.evaluate(() => window.__idle());
      // geometry pass: back to the previous centre, then forward again with rects per frame
      await page.evaluate(([c, h]) => window.__go(c, h), [from, hops]);
      await page.evaluate(() => window.__idle());
      await page.evaluate(([c, h]) => window.__go(c, h), [code, hops]);
      const geo = await page.evaluate(() => window.__frames(700, true));
      await page.evaluate(() => window.__idle());
      const bad = geo.filter((f) => overlaps(f) > 0).length;
      const last = geo.findLast((f) => f.a > 0);
      durations.push(Math.round(last?.t ?? 0));
      hidden += geo.filter((f) => f.labels.every((l) => l.op < 0.5)).length;
      worst.overlap += bad; worst.frames += geo.length;
      const s = stat(timing);
      if (!worst.timing || s.max > worst.timing.max) worst.timing = s;
      from = code;
      log('  ', hops, code, JSON.stringify(s));
    }
    const row = { width, scheme, motion, transitions: 16, overlapFrames: worst.overlap, sampledFrames: worst.frames, worstTiming: worst.timing, maxAnimatedMs: Math.max(...durations), framesWithoutNames: hidden };
    report.centre.frames.push(row);
    if (row.overlapFrames) problem(`centre overlap ${JSON.stringify(row)}`);
    if (motion === 'reduce' && (row.maxAnimatedMs > 0)) problem(`centre moved under reduced motion ${JSON.stringify(row)}`);
    if (motion === 'no-preference' && row.maxAnimatedMs > 650) problem(`centre too slow ${JSON.stringify(row)}`);
    await ctx.close();
  }
}
if (!only || only === 'focus') {
  // focus, shareable address and the shared event, through the real controls
  for (const mode of ['mouse', 'keyboard', 'touch']) {
    log('focus', mode);
    const compact = mode === 'touch';
    const { ctx, page } = await open(compact ? 390 : 1440, 'light', 'no-preference', '', { touch: compact });
    await page.evaluate(() => window.__idle());
    const root = compact ? '#compact' : '#wide';
    await page.evaluate(() => { window.__events = []; document.addEventListener('lc-relationship-center', (e) => window.__events.push(e.detail)); });
    const r = {};
    if (mode === 'keyboard') {
      await page.locator(`${root} [data-rel-id="006400"]`).focus();
      await page.keyboard.press('Enter');
      r.pinned = await page.evaluate(() => ({ pressed: document.activeElement.getAttribute('aria-pressed'), go: !!document.querySelector('#wide .lc-rel-go') }));
      await page.keyboard.press('Enter');
    } else if (mode === 'touch') {
      await page.locator(`${root} [data-rel-id="006400"] .lc-rel-node`).tap();
      await page.locator(`${root} .lc-rel-go`).tap();
    } else {
      await page.locator(`${root} [data-rel-id="006400"] .lc-rel-node`).click();
      await page.locator(`${root} .lc-rel-go`).click();
    }
    await page.evaluate(() => window.__idle());
    r.after = await page.evaluate(() => ({ ...window.__probe(), url: location.search, events: window.__events, hrefs: [...document.querySelectorAll('[data-hops]')].map((a) => a.getAttribute('href')) }));
    await page.goBack();
    await page.evaluate(() => window.__idle());
    r.back = await page.evaluate(() => ({ ...window.__probe(), url: location.search }));
    await page.goForward();
    await page.evaluate(() => window.__idle());
    r.forward = await page.evaluate(() => ({ center: window.__probe().center, url: location.search }));
    report.centre.focus[mode] = r;
    const ok = r.after.center === '006400' && r.after.focus === '006400' && r.after.url === '?c=006400&h=1' && r.after.events.length === 1 && /삼성SDI/.test(r.after.count + r.after.detail) === true
      && r.back.center === '005930' && r.back.url === '' && r.back.focus === '006400' && r.forward.center === '006400' && r.forward.url === '?c=006400&h=1';
    if (!ok) problem(`centre ${mode} ${JSON.stringify(r)}`);
    await ctx.close();
  }
}

// 6. Slow CPU: the same transitions with the CPU throttled.
if (!only || only === 'cpu') {
  report.cpu = [];
  for (const rate of [4, 6]) {
    const { ctx, page } = await open(390, 'light', 'no-preference', '', { cpu: rate });
    await page.evaluate(() => window.__idle());
    let worst = null, shifted = 0;
    for (const [code, hops] of [['006400', 1], ['012450', 1], ['003070', 2], ['005930', 2], ['277810', 1]]) {
      await page.evaluate(([c, h]) => window.__go(c, h), [code, hops]);
      const f = await page.evaluate(() => window.__frames(900, false));
      await page.evaluate(() => window.__idle());
      const s = stat(f);
      if (!worst || s.max > worst.max) worst = s;
    }
    const geo = (await (async () => { await page.evaluate(() => window.__go('005930', 1)); await page.evaluate(() => window.__idle()); await page.evaluate(() => window.__go('012450', 1)); return page.evaluate(() => window.__frames(900, true)); })());
    shifted = geo.filter((f) => overlaps(f) > 0).length;
    report.cpu.push({ rate, worst, overlapFrames: shifted });
    if (shifted) problem(`cpu ${rate} overlap frames ${shifted}`);
    await ctx.close();
  }
}


// 7. Choosing a company must not select its name (double click) and must not move what is below the graph.
if (!only || only === 'shift') {
  report.shift = { selection: {}, rows: 0, worst: { delta: 0 }, cls: 0 };
  for (const width of [390, 1440]) {
    const { ctx, page } = await open(width, 'light', 'no-preference', '');
    const sel = width === 390 ? '#compact' : '#wide';
    await page.evaluate(() => window.__idle());
    // text selection: the drawing resists it, the text detail does not
    const circle = page.locator(sel + ' [data-rel-id="006400"] .lc-rel-node');
    await circle.dblclick();
    const drawing = await page.evaluate(() => ({ text: String(getSelection()), css: getComputedStyle(document.querySelector('figure.lc-rel-i svg')).userSelect }));
    await page.locator(sel + ' .lc-rel-dt').first().dblclick({ position: { x: 8, y: 8 } });
    const detail = await page.evaluate(() => ({ text: String(getSelection()), css: getComputedStyle(document.querySelector('figure.lc-rel-i .lc-rel-detail')).userSelect }));
    report.shift.selection[width] = { drawing, detail };
    if (drawing.text !== '' || drawing.css !== 'none' || !/\S/.test(detail.text) || detail.css === 'none') problem(`selection ${width} ${JSON.stringify({ drawing, detail })}`);
    // layout shift on every company of every view
    const measure = () => page.evaluate(() => ({ h: document.documentElement.scrollHeight, y: document.getElementById('tables').getBoundingClientRect().top + scrollY, cls: window.__cls }));
    for (const hops of [1, 2]) for (const code of CODES) {
      await page.evaluate(([c, h]) => window.__go(c, h), [code, hops]);
      await page.evaluate(() => window.__idle());
      await page.evaluate((s) => document.querySelector(s + ' figure').scrollIntoView({ block: 'center' }), sel);
      const ids = await page.evaluate((s) => Array.from(document.querySelectorAll(s + ' [data-rel-id]'), (n) => n.dataset.relId), sel);
      const base = await measure();
      for (const id of ids) {
        const box = await page.locator(sel + ` [data-rel-id="${id}"] .lc-rel-node`).boundingBox();
        const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        await page.mouse.move(at.x, at.y);
        await page.waitForTimeout(220);
        const hover = await measure();
        await page.mouse.click(at.x, at.y);
        await page.waitForTimeout(220);
        const pinned = await measure();
        await page.keyboard.press('Escape');
        await page.mouse.move(2, 2);
        await page.waitForTimeout(220);
        const back = await measure();
        report.shift.rows++;
        for (const [name, m] of [['hover', hover], ['pinned', pinned], ['released', back]]) {
          const delta = Math.max(Math.abs(m.y - base.y), Math.abs(m.h - base.h));
          if (delta > report.shift.worst.delta) report.shift.worst = { delta: +delta.toFixed(2), width, hops, code, id, state: name };
        }
        report.shift.cls = Math.max(report.shift.cls, hover.cls - base.cls, pinned.cls - base.cls, back.cls - base.cls);
      }
    }
    await ctx.close();
  }
  if (report.shift.worst.delta > 0.5) problem(`layout shift ${JSON.stringify(report.shift.worst)}`);
}

await browser.close();
server.kill();
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ problems: report.problems, shift: report.shift, matrixSummary: report.matrixSummary, entrance: report.entrance, centre: report.centre?.frames, focus: report.centre?.focus && Object.fromEntries(Object.entries(report.centre.focus).map(([k, v]) => [k, v.after?.focus])), cpu: report.cpu }, null, 1));
process.exit(report.problems.length ? 1 : 0);
