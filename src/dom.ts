import { renderChart } from './render.ts';
import { type MountOptions, type Mounted, mountWith } from './mount.ts';
import { type LiveOptions, type RelationshipCenterEvent, createLive } from './relationship-live.ts';

export type { Mounted, LiveOptions, RelationshipCenterEvent };

/**
 * Render `spec` into `el` at the element's width and re-render when the width changes.
 * Browser only; use renderChart() for Node / build-time output.
 * `options` only matter for an interactive relationship graph (`interactive: true`): motion, onCenter.
 */
export function mountChart(el: HTMLElement, spec: unknown, options: LiveOptions = {}): Mounted {
  return mountWith(el, spec, renderChart, { ...options, live: createLive } satisfies MountOptions);
}

/**
 * Enhance an interactive relationship graph that is already in `el` (server render) without drawing it again, so
 * nothing moves on hydration. `update(spec)` renders the next spec at the same width and glides to it.
 */
export function attachChart(el: HTMLElement, options: LiveOptions = {}): Mounted {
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
