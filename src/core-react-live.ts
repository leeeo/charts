'use client';
// `LiveChart` for pages that register only the chart types they use (the counterpart of `./react-live`):
//   const charts = createCharts([relationship]);
//   <LiveChart charts={charts} spec={spec} width={840} onCenter={...} />
import { createElement, type ReactElement } from 'react';
import type { Charts } from './core.ts';
import { LiveChartWith, type LiveChartProps } from './live-chart.ts';

export interface CoreLiveChartProps extends LiveChartProps {
  /** The renderer made by `createCharts([...])`. Create it once at module level. */
  charts: Pick<Charts, 'renderChart'>;
}

export function LiveChart({ charts, ...props }: CoreLiveChartProps): ReactElement {
  return createElement(LiveChartWith, { ...props, renderChart: charts.renderChart });
}
