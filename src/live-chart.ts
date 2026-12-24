'use client';
import { createElement, useEffect, useLayoutEffect, useRef, type ReactElement } from 'react';
import type { RenderOptions } from './render-core.ts';
import { attachWith } from './attach.ts';
import type { LiveOptions } from './relationship-live.ts';
import type { Mounted } from './mount.ts';

export interface LiveChartProps extends LiveOptions {
  /** A spec with `interactive: true` (relationship graph). */
  spec: unknown;
  /** Fixed render width in px; defaults to the spec width. Keep it the same on server and client. */
  width?: number;
  className?: string;
  /**
   * A name for this chart when the host replaces the whole instance on navigation (the Next.js App Router remounts a
   * page when a route parameter changes). The next instance with the same name starts from the picture the old one
   * left and glides to its own, and focus stays on the chosen company.
   */
  keep?: string;
}

interface Left { html: string; at: number; focus: string | null }
const left = new Map<string, Left>();
const KEEP_MS = 5000;
const beforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * The component behind both `LiveChart` entries; `renderChart` is the renderer of the registry the page chose.
 * Client component for an interactive relationship graph. The server markup is the same string `renderChart()`
 * returns, so it is complete without JavaScript and nothing moves on hydration; the browser then adds emphasis,
 * the text detail and the change of centre. A new `spec` glides to the new picture. The component never touches the
 * address: change it in `onCenter` and pass the matching spec.
 */
export function LiveChartWith({ renderChart, spec, width, className, motion, entrance, onCenter, keep }: LiveChartProps & { renderChart: (spec: unknown, options?: RenderOptions) => string }): ReactElement {
  const host = useRef<HTMLDivElement>(null);
  const mounted = useRef<Mounted | null>(null);
  const markup = useRef<string | null>(null);
  const shown = useRef(spec);
  const chosen = useRef<string | null>(null);
  // Read at event time, so a new callback each render never re-attaches the binding.
  const options = useRef<LiveOptions>({});
  const callback = useRef(onCenter);
  callback.current = onCenter;
  options.current.motion = motion;
  options.current.entrance = entrance;
  options.current.onCenter = onCenter && (event => { chosen.current = event.id; callback.current?.(event); });
  markup.current ??= renderChart(spec, width === undefined ? {} : { width });

  beforePaint(() => {
    const el = host.current;
    if (!el) return undefined;
    const before = keep ? left.get(keep) : undefined;
    if (keep) left.delete(keep);
    const resume = before && Date.now() - before.at < KEEP_MS && before.html !== markup.current && motion !== 'off' ? before : null;
    if (resume) el.innerHTML = resume.html;
    const m = attachWith(el, renderChart, options.current);
    mounted.current = m;
    if (resume) {
      m.update(shown.current);
      const node = Array.from(el.querySelectorAll<SVGGElement>('[data-rel-id]')).find(n => n.dataset.relId === resume.focus);
      node?.focus({ preventScroll: true });
    }
    return () => {
      const svg = el.querySelector('svg');
      if (keep && svg) {
        const active = el.ownerDocument.activeElement;
        const focus = chosen.current ?? (active && el.contains(active) ? active.closest<SVGGElement>('[data-rel-id]')?.dataset.relId ?? null : null);
        left.set(keep, { html: renderChart(shown.current, { width: svg.viewBox.baseVal.width }), at: Date.now(), focus });
      }
      m.destroy();
      mounted.current = null;
    };
  }, []);
  useEffect(() => {
    if (shown.current === spec) return;
    shown.current = spec;
    mounted.current?.update(spec);
  }, [spec]);
  return createElement('div', { ref: host, className, dangerouslySetInnerHTML: { __html: markup.current } });
}
