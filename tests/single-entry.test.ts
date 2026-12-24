import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createCharts } from '../src/core.ts';
import { plugin as relationship } from '../src/charts/relationship.ts';
import { LiveChart as CoreLiveChart } from '../src/core-react-live.ts';
import { LiveChart } from '../src/react-live.ts';
import { examples } from '../examples/specs.ts';

const reach = (entry: string): Set<string> => {
  const seen = new Set<string>();
  const walk = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s(?!type\s)[^;]*?from\s+'(\.[^']+)'/gm)) walk(resolve(dirname(file), m[1]!));
  };
  walk(resolve(entry));
  return seen;
};

const spec = examples.map((e) => e.spec as { type: string; interactive?: boolean }).find((s) => s.type === 'relationship' && s.interactive);

test('single-chart entries never reach the full registry', () => {
  for (const entry of ['src/core-dom.ts', 'src/core-react-live.ts']) {
    const files = [...reach(entry)].map((f) => f.replace(/\\/g, '/'));
    assert.deepEqual(files.filter((f) => /\/src\/(render|dom|validate|react-live)\.ts$|\/charts\/index\.ts$/.test(f)), [], entry);
    assert.deepEqual(files.filter((f) => /\/charts\/[^/]+\.ts$/.test(f) && !f.endsWith('relationship-motion.ts')), [], entry);
  }
});

test('core LiveChart server markup equals the full entry and renderChart', () => {
  assert.ok(spec);
  const charts = createCharts([relationship]);
  const html = renderToString(createElement(CoreLiveChart, { charts, spec, width: 480 }));
  assert.ok(html.includes('lc-rel-i'));
  assert.equal(html, renderToString(createElement(LiveChart, { spec, width: 480 })));
});
