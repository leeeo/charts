// 0.9.0 stage layout (layout: "stages"): headed stage columns, one straight lane, side nodes below it, labels that
// never meet, and the same structure turned top to bottom under 520px. Without "layout" the output does not change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChartSpecError, renderChart } from '../src/index.ts';
import { type SankeySpec, stageGeo } from '../src/charts/sankey.ts';
import type { Box } from '../src/charts/sankey-stages.ts';

const stages = [{ id: 'rev', label: '매출' }, { id: 'gross', label: '매출총이익' }, { id: 'op', label: '영업이익' }, { id: 'pretax', label: '세전이익' }, { id: 'net', label: '순이익' }];
const base = { type: 'sankey' as const, layout: 'stages' as const, title: 'flow', id: 'stg', computedNote: '공시 수치 간 차액', unit: { suffix: '억원', decimals: 2 } };
// Profit all the way, with a non-operating gain joining before pretax income.
const profit: SankeySpec = { ...base, stages,
  nodes: [
    { id: 'revenue', label: '매출', tone: 'revenue', stage: 'rev', lane: 'main' },
    { id: 'cogs', label: '매출원가', tone: 'cost', stage: 'gross' },
    { id: 'gross', label: '매출총이익', tone: 'profit', computed: true, stage: 'gross', lane: 'main', note: '매출총이익률 48.8%' },
    { id: 'sga', label: '판매비와관리비', tone: 'cost', stage: 'op' },
    { id: 'rnd', label: '연구개발비', tone: 'cost', stage: 'op' },
    { id: 'other', label: '기타 영업비용', tone: 'cost', computed: true, stage: 'op' },
    { id: 'op', label: '영업이익', tone: 'profit', stage: 'op', lane: 'main', note: '영업이익률 30.9%' },
    { id: 'nonop', label: '영업외 순증가', tone: 'profit', computed: true, stage: 'pretax' },
    { id: 'pretax', label: '세전이익', tone: 'profit', stage: 'pretax', lane: 'main' },
    { id: 'tax', label: '법인세비용', tone: 'cost', stage: 'net' },
    { id: 'net', label: '순이익', tone: 'profit', stage: 'net', lane: 'main', note: '순이익률 25.5%' },
  ],
  links: [
    { source: 'revenue', target: 'cogs', value: 245.23 }, { source: 'revenue', target: 'gross', value: 233.6 },
    { source: 'gross', target: 'sga', value: 45.77 }, { source: 'gross', target: 'rnd', value: 29.77 }, { source: 'gross', target: 'other', value: 10 },
    { source: 'gross', target: 'op', value: 148.06 }, { source: 'op', target: 'pretax', value: 148.06 }, { source: 'nonop', target: 'pretax', value: 1.17 },
    { source: 'pretax', target: 'tax', value: 27.06 }, { source: 'pretax', target: 'net', value: 122.17 },
  ] };
// Four disclosed figures and losses all the way: the gross-profit stage has no node, every lane node is a shortfall.
const loss: SankeySpec = { ...base, stages: stages.map((s) => (s.id === 'gross' ? { ...s, note: '공시에 없음' } : s)),
  nodes: [
    { id: 'revenue', label: '매출', tone: 'revenue', stage: 'rev', lane: 'main' },
    { id: 'opcost', label: '영업비용 등 순차액', tone: 'cost', computed: true, stage: 'op' },
    { id: 'op', label: '영업손실', tone: 'cost', stage: 'op', lane: 'main', note: '이익률 −0.6%' },
    { id: 'nonop', label: '영업외 순감소', tone: 'cost', computed: true, stage: 'pretax' },
    { id: 'pretax', label: '세전손실', tone: 'cost', stage: 'pretax', lane: 'main' },
    { id: 'tax', label: '세후 순감소', tone: 'cost', computed: true, stage: 'net' },
    { id: 'net', label: '순손실', tone: 'cost', stage: 'net', lane: 'main', note: '이익률 −3.3%' },
  ],
  links: [
    { source: 'revenue', target: 'opcost', value: 293.6 }, { source: 'op', target: 'opcost', value: 1.71 },
    { source: 'pretax', target: 'op', value: 1.71 }, { source: 'pretax', target: 'nonop', value: 7.83 },
    { source: 'net', target: 'pretax', value: 9.54 }, { source: 'net', target: 'tax', value: 0.1 },
  ] };
// An operating loss turned into a profit by a non-operating gain that is larger than the loss.
const turnaround: SankeySpec = { ...base, stages: stages.filter((s) => s.id !== 'gross'),
  nodes: [
    { id: 'revenue', label: '매출', tone: 'revenue', stage: 'rev', lane: 'main' },
    { id: 'opcost', label: '영업비용 등 순차액', tone: 'cost', computed: true, stage: 'op' },
    { id: 'op', label: '영업손실', tone: 'cost', stage: 'op', lane: 'main' },
    { id: 'nonop', label: '영업외 순증가', tone: 'profit', computed: true, stage: 'pretax' },
    { id: 'pretax', label: '세전이익', tone: 'profit', stage: 'pretax', lane: 'main' },
    { id: 'tax', label: '법인세비용', tone: 'cost', stage: 'net' },
    { id: 'net', label: '순이익', tone: 'profit', stage: 'net', lane: 'main' },
  ],
  links: [
    { source: 'revenue', target: 'opcost', value: 1440.17 }, { source: 'op', target: 'opcost', value: 44.68 },
    { source: 'nonop', target: 'op', value: 44.68 }, { source: 'nonop', target: 'pretax', value: 250 },
    { source: 'pretax', target: 'tax', value: 95.78 }, { source: 'pretax', target: 'net', value: 154.22 },
  ] };
const groupedProfit: SankeySpec = { ...profit, stages: stages.map((s) => s.id === 'pretax' ? { ...s, column: 'net' } : s) };
const groupedLoss: SankeySpec = { ...loss, stages: loss.stages?.map((s) => s.id === 'pretax' ? { ...s, column: 'net' } : s) };
const CASES = { profit, loss, turnaround, groupedProfit, groupedLoss };
const WIDE = [520, 560, 700, 1078, 1440];
const TALL = [300, 320, 350, 390, 519];
const meets = (a: Box, b: Box): boolean => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
const pathOf = (input: object): string => {
  try { renderChart(input); } catch (e) { assert.ok(e instanceof ChartSpecError); return e.path; }
  throw new Error('expected failure');
};

test('stages: every node sits inside its stage column, at every width', () => {
  for (const [name, spec] of Object.entries(CASES)) for (const w of [...WIDE, ...TALL]) {
    const geo = stageGeo(spec, w);
    const stageIdx = new Map((spec.stages ?? []).map((s, i) => [s.id, i]));
    geo.nodes.forEach((b, i) => {
      if (!b) return;
      const p = geo.panels[stageIdx.get(spec.nodes[i]?.stage as string) as number] as Box;
      assert.ok(b[0] >= p[0] - 0.01 && b[2] <= p[2] + 0.01 && b[1] >= p[1] - 0.01 && b[3] <= p[3] + 0.01, name + ' ' + w + ': node ' + spec.nodes[i]?.id + ' outside its column');
    });
    assert.equal(geo.vertical, w < (spec === groupedProfit || spec === groupedLoss ? 800 : 520));
    for (const b of [...geo.nodes.filter((x): x is Box => !!x), ...geo.texts.map((t) => t.box)]) {
      assert.ok(b[0] >= -0.01 && b[2] <= w + 0.01 && b[3] <= geo.H + 0.01, name + ' ' + w + ': a mark or label leaves the canvas');
    }
  }
});

test('stages: the lane is straight - lane nodes share one edge, advance stage by stage, and lane bands do not bend', () => {
  for (const [name, spec] of Object.entries(CASES)) for (const w of [...WIDE, ...TALL]) {
    const geo = stageGeo(spec, w);
    const lane = spec.nodes.map((n, i) => ({ n, b: geo.nodes[i] })).filter((x): x is { n: SankeySpec['nodes'][number]; b: Box } => x.n.lane === 'main' && !!x.b);
    const across = geo.vertical ? 0 : 1; const along = geo.vertical ? 1 : 0;
    assert.equal(new Set(lane.map((x) => x.b[across])).size, 1, name + ' ' + w + ': lane nodes are aligned');
    for (let j = 1; j < lane.length; j++) assert.ok((lane[j] as (typeof lane)[number]).b[along] > (lane[j - 1] as (typeof lane)[number]).b[along], name + ' ' + w + ': the lane advances');
    spec.links.forEach((l, i) => {
      const a = spec.nodes.find((n) => n.id === l.source); const b = spec.nodes.find((n) => n.id === l.target);
      if (a?.lane !== 'main' || b?.lane !== 'main') return;
      const nums = ((geo.bands.find((x) => x.i === i) as { d: string }).d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
      // M a L lead C c1 c2 end: the start and the end share the across-axis coordinate.
      assert.equal(nums[across], nums[8 + across], name + ' ' + w + ': lane band ' + l.source + '-' + l.target + ' bends');
    });
  }
});

test('stages: no label meets another label or a node, at every width', () => {
  for (const [name, spec] of Object.entries(CASES)) for (const w of [...WIDE, ...TALL]) {
    const geo = stageGeo(spec, w);
    const bars = geo.nodes.filter((x): x is Box => !!x);
    geo.texts.forEach((t, a) => {
      for (const b of bars) assert.ok(!meets(t.box, b), name + ' ' + w + ': label ' + t.lines[0]?.text + ' on a node');
      geo.texts.slice(a + 1).forEach((u) => assert.ok(!meets(t.box, u.box), name + ' ' + w + ': ' + t.lines[0]?.text + ' on ' + u.lines[0]?.text));
    });
    if (geo.vertical && spec === profit) {
      const gain = geo.texts.find((t) => t.node === spec.nodes.findIndex((n) => n.id === 'nonop'));
      const result = geo.nodes[spec.nodes.findIndex((n) => n.id === 'pretax')] as Box;
      assert.ok(gain && gain.box[0] >= result[2], `gain label stays outside the profit band at ${w}`);
    }
    assert.equal(geo.texts.filter((t) => t.lane).length, (spec.stages ?? []).length, 'one header block per stage');
  }
});

test('stages: side nodes keep the spec order with one gap between them (wide)', () => {
  const geo = stageGeo(profit, 1078);
  const slot = (id: string): Box => {
    const i = profit.nodes.findIndex((n) => n.id === id);
    const b = geo.nodes[i] as Box; const t = (geo.texts.find((x) => x.node === i) as { box: Box }).box;
    return [Math.min(b[0], t[0]), Math.min(b[1], t[1]), Math.max(b[2], t[2]), Math.max(b[3], t[3])];
  };
  const [sga, rnd, other] = [slot('sga'), slot('rnd'), slot('other')];
  assert.ok(sga[1] < rnd[1] && rnd[1] < other[1], 'largest first, as in the spec');
  assert.ok(Math.abs((rnd[1] - sga[3]) - (other[1] - rnd[3])) < 0.01, 'equal gaps');
  const op = geo.nodes[profit.nodes.findIndex((n) => n.id === 'op')] as Box;
  assert.ok(sga[1] > op[3], 'costs sit below the lane node of their stage');
});

test('stages: headers, values, notes and the computed mark are in the labels; an empty stage says why', () => {
  const html = renderChart(profit, { width: 1078 });
  assert.match(html, /<tspan class="lc-sk-head"[^>]*>매출총이익\*<\/tspan><tspan class="lc-node-val lc-sk-val"[^>]*>233\.60억원<\/tspan><tspan class="lc-sk-note"[^>]*>매출총이익률 48\.8%<\/tspan>/);
  assert.match(html, /<rect class="lc-mark lc-node lc-tone-profit" data-i="6"[^>]*data-stage="2" data-lane="main"/);
  assert.match(html, /<rect class="lc-mark lc-node lc-tone-cost" data-i="3"[^>]*data-stage="2" data-lane="side"/);
  assert.equal((html.match(/<rect class="lc-sk-panel/g) ?? []).length, 5);
  assert.match(html, /class="lc-node-lbls lc-sk-wide"/);
  assert.match(html, /aria-label="매출 → 매출원가: 245\.23억원/);
  assert.ok(!/style=/.test(html), 'no style attribute (CSP style-src-attr)');
  const lossHtml = renderChart(loss, { width: 390 });
  assert.match(lossHtml, /class="lc-node-lbls lc-sk-tall"/);
  assert.match(lossHtml, /<tspan class="lc-sk-head"[^>]*>매출총이익<\/tspan><tspan class="lc-sk-note"[^>]*>공시에 없음<\/tspan>/);
  assert.match(lossHtml, /<tspan class="lc-sk-head"[^>]*>영업이익<\/tspan><tspan class="lc-sk-name"[^>]*>영업손실<\/tspan>/);
  assert.match(lossHtml, /lc-sk-hatch/, 'losses keep the hatch');
  for (const width of TALL) {
    const geometry = stageGeo(profit, width);
    for (const [i, node] of profit.nodes.entries()) {
      if (node.lane !== 'main' || !node.note) continue;
      const label = geometry.texts.find((t) => t.node === i);
      const note = label?.lines.filter((l) => l.role === 'note').map((l) => l.text).join('').replaceAll(' ', '');
      assert.equal(note, node.note.replaceAll(' ', ''), `complete margin at ${width}: ${node.id}`);
    }
  }
});

test('stages: the canvas height follows the content', () => {
  for (const w of [350, 1078]) {
    const html = renderChart(profit, { width: w });
    assert.equal(Number(/<svg[^>]* height="([\d.]+)"/.exec(html)?.[1]), stageGeo(profit, w).H);
  }
});

test('stages: adjacent accounting steps share four visual columns without changing amounts or the lane', () => {
  for (const width of [316, 1078]) {
    const html = renderChart(groupedProfit, { width });
    const geometry = stageGeo(groupedProfit, width);
    assert.deepEqual(geometry.columns, [0, 1, 2, 3, 3]);
    assert.equal((html.match(/<rect class="lc-sk-panel/g) ?? []).length, 4);
    const headers = [...html.matchAll(/<tspan class="lc-sk-head"[^>]*>(.*?)<\/tspan>/g)].map((m) => m[1]);
    assert.deepEqual(headers, ['매출', '매출총이익*', '영업이익', '순이익']);
    assert.match(html, /<tspan class="lc-sk-name"[^>]*>세전이익<\/tspan>/);
    const values = (markup: string) => [...markup.matchAll(/data-v="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(values(html), values(renderChart(profit, { width })));
    assert.deepEqual(geometry.panels[3], geometry.panels[4]);
    if (width >= 800) {
      const slot = (id: string): Box => {
        const index = groupedProfit.nodes.findIndex((n) => n.id === id);
        const bar = geometry.nodes[index] as Box;
        const label = geometry.texts.find((t) => t.node === index)?.box as Box;
        return [Math.min(bar[0], label[0]), Math.min(bar[1], label[1]),
          Math.max(bar[2], label[2]), Math.max(bar[3], label[3])];
      };
      const tax = slot('tax'); const nonop = slot('nonop');
      assert.ok(tax[3] < nonop[1], 'shared column stacks the larger adjustment first');
      assert.equal(Math.round(nonop[1] - tax[3]), 12);
    }
  }
});

test('stages: opt-in - stage hints without layout change nothing', () => {
  const { layout: _layout, stages: _stages, ...flow } = profit;
  const plain = { ...flow, nodes: flow.nodes.map(({ stage: _s, lane: _l, note: _n, ...n }) => n) };
  assert.equal(renderChart(flow, { width: 720 }), renderChart(plain, { width: 720 }));
  assert.ok(!renderChart(flow, { width: 720 }).includes('lc-sk-panel'));
});

test('stages: the spec is checked with paths', () => {
  const { stages: _stages, ...noStages } = profit;
  assert.equal(pathOf(noStages), 'stages');
  assert.equal(pathOf({ ...profit, nodes: profit.nodes.map((n) => (n.id === 'tax' ? { ...n, stage: 'nope' } : n)) }), 'nodes[9].stage');
  assert.equal(pathOf({ ...profit, nodes: profit.nodes.map((n) => (n.id === 'tax' ? { ...n, lane: 'main' } : n)) }), 'nodes[10].lane');
  assert.equal(pathOf({ ...profit, links: [...profit.links, { source: 'sga', target: 'rnd', value: 1 }] }), 'links[10]');
  assert.equal(pathOf({ ...profit, links: [...profit.links, { source: 'net', target: 'cogs', value: 1 }] }), 'links[10]');
  assert.equal(pathOf({ ...profit, layout: 'columns' }), 'layout');
  assert.equal(pathOf({ ...profit, stages: stages.map((s) => s.id === 'gross' || s.id === 'net' ? { ...s, column: 'repeat' } : s) }), 'stages[4].column');
});
