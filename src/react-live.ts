'use client';
import { createElement, type ReactElement } from 'react';
import { renderChart } from './render.ts';
import { LiveChartWith, type LiveChartProps } from './live-chart.ts';

export type { LiveChartProps };

/** Client component for an interactive relationship graph, with every chart type registered. See `LiveChartWith`. */
export function LiveChart(props: LiveChartProps): ReactElement {
  return createElement(LiveChartWith, { ...props, renderChart });
}
