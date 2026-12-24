// Browser binding for the interactive relationship graph without the full chart registry (the counterpart of `./dom`).
//   import { createCharts } from '@leeeo/charts/core';
//   import { plugin as relationship } from '@leeeo/charts/charts/relationship';
//   import { attachChart } from '@leeeo/charts/core-dom';
//   const charts = createCharts([relationship]);
//   attachChart(el, charts, { onCenter });
// A bundler then keeps only the chart types you registered. Behaviour is identical to `attachChart` from `./dom`.
import type { Charts } from './core.ts';
import { attachWith } from './attach.ts';
import type { LiveOptions, RelationshipCenterEvent } from './relationship-live.ts';
import type { Mounted } from './mount.ts';

export type { Mounted, LiveOptions, RelationshipCenterEvent };

/** Enhance an interactive relationship graph already in `el`; `update(spec)` renders with `charts`. */
export function attachChart(el: HTMLElement, charts: Pick<Charts, 'renderChart'>, options: LiveOptions = {}): Mounted {
  return attachWith(el, charts.renderChart, options);
}
