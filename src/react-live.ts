'use client';
import { createElement, useEffect, useRef, type ReactElement } from 'react';
import { renderChart } from './render.ts';
import { attachChart, type LiveOptions } from './dom.ts';
import type { Mounted } from './mount.ts';

export interface LiveChartProps extends LiveOptions {
  /** A spec with `interactive: true` (relationship graph). */
  spec: unknown;
  /** Fixed render width in px; defaults to the spec width. Keep it the same on server and client. */
  width?: number;
  className?: string;
}

/**
 * Client component for an interactive relationship graph. The server markup is the same string `renderChart()`
 * returns, so it is complete without JavaScript and nothing moves on hydration; the browser then adds emphasis,
 * the text detail, the entrance and the change of centre. A new `spec` glides to the new picture. The component
 * never touches the address: change it in `onCenter` and pass the matching spec.
 */
export function LiveChart({ spec, width, className, motion, onCenter }: LiveChartProps): ReactElement {
  const host = useRef<HTMLDivElement>(null);
  const mounted = useRef<Mounted | null>(null);
  const markup = useRef<string | null>(null);
  const shown = useRef(spec);
  // Read at event time, so a new callback each render never re-attaches the binding.
  const options = useRef<LiveOptions>({});
  options.current.motion = motion;
  options.current.onCenter = onCenter;
  markup.current ??= renderChart(spec, width === undefined ? {} : { width });
  useEffect(() => {
    if (!host.current) return undefined;
    const m = attachChart(host.current, options.current);
    mounted.current = m;
    return () => { m.destroy(); mounted.current = null; };
  }, []);
  useEffect(() => {
    if (shown.current === spec) return;
    shown.current = spec;
    mounted.current?.update(spec);
  }, [spec]);
  return createElement('div', { ref: host, className, dangerouslySetInnerHTML: { __html: markup.current } });
}
