import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { renderChart, validateSpec, type RelationshipSpec } from '../src/index.ts';
import { TIMING, edgeKey, emphasize, entrancePlan, motionMode, relationshipText, transitionPlan, type Kind } from '../src/charts/relationship-motion.ts';

const spec: RelationshipSpec = {
  type: 'relationship', title: '공시 관계', center: 'a', sizeLabel: '연결 자산총계 (원)', sizeMax: 100,
  nodes: [{ id: 'a', label: 'A', size: 80 }, { id: 'b', label: 'B', size: 10 }, { id: 'c', label: 'C', size: null }, { id: 'd', label: 'D', size: 5 }],
  links: [
    { source: 'a', target: 'b', kind: 'ownership', label: '23.7%' },
    { source: 'a', target: 'c', kind: 'supply', label: '공급계약 공시 10건' },
    { source: 'b', target: 'd', kind: 'industry', label: '12345' },
  ],
};

test('emphasis keeps a company, its links and the companies at their other ends', () => {
  const e = emphasize(spec, { node: 'b' });
  assert.deepEqual([...e.nodes].sort(), ['a', 'b', 'd']);
  assert.deepEqual([...e.edges].sort(), [0, 2]);
  assert.equal(e.active, true);
  const l = emphasize(spec, { edge: 1 });
  assert.deepEqual([...l.nodes].sort(), ['a', 'c']);
  assert.deepEqual([...l.edges], [1]);
  assert.deepEqual(emphasize(spec, null), { active: false, nodes: new Set(), edges: new Set() });
});

test('entrance draws ownership, then supply, then industry, and always ends in time', () => {
  const kinds: Kind[] = ['industry', 'supply', 'ownership', 'supply', 'ownership'];
  const plan = entrancePlan(kinds);
  const byDelay = plan.map((s, i) => ({ i, ...s })).sort((a, b) => a.delay - b.delay || a.i - b.i).map(s => kinds[s.i]);
  assert.deepEqual(byDelay, ['ownership', 'ownership', 'supply', 'supply', 'industry']);
  assert.ok(plan[2]!.delay < plan[4]!.delay, 'same kind keeps spec order');
  for (const n of [1, 2, 6, 48]) {
    const many = entrancePlan(Array.from({ length: n }, () => 'supply' as Kind));
    assert.ok(Math.max(...many.map(s => s.delay + s.duration)) <= TIMING.enterMax, `${n} links`);
  }
  assert.ok(TIMING.enterMax <= 1200);
  assert.deepEqual(entrancePlan([]), []);
});

test('a change of centre splits marks into stay, enter and leave', () => {
  assert.deepEqual(transitionPlan(['a', 'b', 'c'], ['b', 'c', 'd']), { stay: ['b', 'c'], enter: ['d'], leave: ['a'] });
  assert.deepEqual(transitionPlan(['x'], ['x']), { stay: ['x'], enter: [], leave: [] });
  assert.equal(edgeKey('industry', 'b', 'a'), edgeKey('industry', 'a', 'b'));
  assert.notEqual(edgeKey('supply', 'b', 'a'), edgeKey('supply', 'a', 'b'));
});

test('reduced motion or motion "off" removes all movement', () => {
  assert.equal(motionMode(undefined, false), 'full');
  assert.equal(motionMode('auto', false), 'full');
  assert.equal(motionMode('auto', true), 'none');
  assert.equal(motionMode('off', false), 'none');
});

test('detail text names the links of a company, in spec order', () => {
  const t = relationshipText(spec, 'ko');
  assert.deepEqual(t.node('b').lines, ['A → B · 지분 · 23.7%', 'B — D · 동종 업종 · 12345']);
  assert.match(t.node('c').title, /C · 연결 자산총계 \(원\): 데이터 없음/);
  assert.deepEqual(t.node('d').lines, ['B — D · 동종 업종 · 12345']);
  assert.equal(relationshipText({ ...spec, links: [], nodes: spec.nodes.slice(0, 1) }, 'en').node('a').lines[0], 'No links in this range');
});

test('default output is untouched: interactive false or absent is byte-identical, no live hooks', () => {
  const plain = renderChart(spec);
  assert.equal(renderChart({ ...spec, interactive: false }), plain);
  assert.doesNotMatch(plain, /data-rel|lc-rel-i[" ]|lc-rel-detail|aria-pressed|class="lc-hit"/);
  assert.match(plain, /role="img" aria-labelledby/);
});

test('interactive output is complete without JavaScript and ready for the browser binding', () => {
  const html = renderChart({ ...spec, interactive: true });
  assert.match(html, /<figure class="lc lc-t-relationship lc-rel-i"/);
  assert.match(html, /<svg[^>]* role="group" aria-labelledby/);
  assert.equal((html.match(/data-rel-id=/g) ?? []).length, 4);
  assert.equal((html.match(/data-rel-edge=/g) ?? []).length, 3);
  assert.equal((html.match(/data-rel-key=/g) ?? []).length, 3);
  assert.equal((html.match(/class="lc-rel-head"/g) ?? []).length, 2);
  assert.equal((html.match(/tabindex="0"/g) ?? []).length, 4, 'one tab stop per company, none per link');
  assert.equal((html.match(/class="lc-hit"/g) ?? []).length, 4);
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /<div class="lc-rel-dwrap"><div class="lc-rel-detail" aria-live="polite" aria-atomic="true"><p class="lc-rel-dt">A · 연결 자산총계 \(원\): 80<\/p>/);
  assert.match(html, /<li>A → C · 공급계약 · 공급계약 공시 10건<\/li>/);
  assert.doesNotMatch(html, /<[^>]+ style=/, 'no inline style attributes, strict CSP friendly');
  assert.doesNotMatch(html, /<script|javascript:|on[a-z]+=/);
  assert.equal(renderChart({ ...spec, interactive: true }), html);
});

test('detail text is escaped and survives replacement patterns in names', () => {
  const html = renderChart({ ...spec, interactive: true, nodes: [{ id: 'a', label: '<A>$&', size: 80 }, ...spec.nodes.slice(1)] });
  assert.match(html, /&lt;A&gt;\$&amp;/);
  assert.doesNotMatch(html, /<A>/);
  assert.equal((html.match(/<\/svg>/g) ?? []).length, 1);
});

test('interactive must be a boolean', () => {
  assert.throws(() => validateSpec({ ...spec, interactive: 'yes' }), /interactive/);
  assert.equal((validateSpec({ ...spec, interactive: true }) as unknown as RelationshipSpec).interactive, true);
  assert.equal('interactive' in validateSpec({ ...spec, interactive: false }), false);
});

test('the drawing cannot be text-selected by a double click, the text detail still can', () => {
  const css = readFileSync(new URL('../src/charts/relationship.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (selector: string): string => css.split('}').find(block => block.trim().startsWith(selector)) ?? '';
  assert.match(rule('.lc-rel-i .lc-svg'), /user-select:\s*none/);
  assert.match(rule('.lc-rel-i .lc-svg'), /-webkit-user-select:\s*none/);
  assert.doesNotMatch(rule('.lc-rel-detail'), /user-select/);
  assert.doesNotMatch(rule('.lc-rel-dt'), /user-select/);
});
