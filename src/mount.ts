import type { RenderOptions } from './render-core.ts';
import type { Live, LiveOptions } from './relationship-live.ts';

export interface Mounted {
  update(spec: unknown): void;
  destroy(): void;
}

export interface MountOptions extends LiveOptions {
  /** Browser binding for interactive charts (`createLive` from the DOM entry). Without it every chart is plain markup. */
  live?: (el: HTMLElement, options: LiveOptions) => Live;
}

/**
 * Render `spec` into `el` at the element's width and re-render when the width changes.
 * Browser only; use renderChart() for Node / build-time output.
 */
export function mountWith(el: HTMLElement, spec: unknown, renderChart: (spec: unknown, options?: RenderOptions) => string, options: MountOptions = {}): Mounted {
  let current = spec;
  let lastWidth = -1;
  let frame = 0;
  const live = options.live?.(el, options);
  const draw = (how: 'init' | 'resize' | 'update'): void => {
    const w = Math.round(el.clientWidth);
    if (w < 80 && lastWidth !== -1) return;
    lastWidth = w;
    const html = renderChart(current, w >= 80 ? { width: w } : {});
    if (live) live.show(html, how); else el.innerHTML = html;
  };
  draw('init');
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { if (Math.round(el.clientWidth) !== lastWidth) draw('resize'); });
  });
  ro?.observe(el);
  return {
    update(next) { current = next; lastWidth = -1; draw('update'); },
    destroy() { ro?.disconnect(); cancelAnimationFrame(frame); live?.destroy(); el.innerHTML = ''; },
  };
}
