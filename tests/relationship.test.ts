import test from 'node:test';
import assert from 'node:assert/strict';
import { renderChart, validateSpec, type RelationshipSpec } from '../src/index.ts';

const spec: RelationshipSpec = {
  type: 'relationship', title: '공시 관계', center: 'a', sizeLabel: '연결 자산총계 (원)', sizeMax: 100,
  nodes: [{ id: 'a', label: '<A>', size: 80 }, { id: 'b', label: 'B', size: 10 }, { id: 'c', label: 'C', size: null }],
  links: [
    { source: 'a', target: 'b', kind: 'ownership', label: '23.7%' },
    { source: 'a', target: 'b', kind: 'supply', label: '공사 계약' },
    { source: 'b', target: 'c', kind: 'industry', label: '12345' },
  ],
};

test('renders stable, labeled SVG, explicit sizes and an alternative table', () => {
  const html = renderChart(spec);
  assert.equal(renderChart(spec), html);
  assert.match(html, /role="img" aria-labelledby=/);
  assert.match(html, /lc-rel-center/);
  assert.match(html, /lc-rel-unknown/);
  assert.equal((html.match(/class="lc-rel-head"/g) ?? []).length, 2);
  assert.match(html, /23\.7%/);
  assert.match(html, /&lt;A&gt;/);
  assert.doesNotMatch(html, /<A>/);
  assert.match(html, /<table/);
  const radii = Array.from(html.matchAll(/<circle[^>]* r="([^"]+)"/g), m => Number(m[1]));
  assert.ok(radii[0]! > radii[1]! && radii[1]! > radii[2]!);
});

test('rejects disconnected nodes, invalid scale and duplicate undirected links', () => {
  assert.throws(() => validateSpec({ ...spec, links: spec.links.slice(0, 2) }), /within two links/);
  assert.throws(() => validateSpec({ ...spec, sizeMax: 20 }), /sizeMax/);
  assert.throws(() => validateSpec({ ...spec, links: [...spec.links, { source: 'c', target: 'b', kind: 'industry', label: '12345' }] }), /duplicate/);
  assert.doesNotThrow(() => validateSpec({ ...spec, nodes: spec.nodes.slice(0, 1), links: [] }));
});
