import type { RenderOptions } from './render-core.ts';
import { type LiveOptions, createLive } from './relationship-live.ts';
import type { Mounted } from './mount.ts';

/** Enhance an interactive relationship graph already in `el`; `renderChart` draws the specs passed to `update()`. */
export function attachWith(el: HTMLElement, renderChart: (spec: unknown, options?: RenderOptions) => string, options: LiveOptions = {}): Mounted {
  const live = createLive(el, options);
  live.attach();
  return {
    update(next) {
      const width = el.querySelector('svg')?.viewBox.baseVal.width;
      live.show(renderChart(next, width ? { width } : {}), 'update');
    },
    destroy() { live.destroy(); },
  };
}
