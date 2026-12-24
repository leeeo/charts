// Pure parts of the relationship graph's optional motion: which marks are emphasised, the order and timing of the
// entrance, which marks stay / enter / leave when the centre changes, and the detail text. No DOM here, so the
// server render (initial detail text) and the browser binding (relationship-live.ts) share one source.
import type { RelationshipSpec } from './relationship.ts';
import { esc, makeFmt } from '../format.ts';

export type Kind = 'ownership' | 'supply' | 'industry';
export const KINDS: readonly Kind[] = ['ownership', 'supply', 'industry'];

/** Milliseconds. The whole entrance ends within `enterMax`; a centre change takes `move` + `label`. */
export const TIMING = { enterMax: 1100, edge: 380, move: 360, label: 140, ghost: 160 } as const;

/** Stable identity of a link across two specs (industry links have no direction). */
export const edgeKey = (kind: Kind, source: string, target: string): string =>
  [kind, ...(kind === 'industry' ? [source, target].sort() : [source, target])].join('|');

export type Target = { node: string } | { edge: number } | null;

export interface Emphasis { active: boolean; nodes: Set<string>; edges: Set<number> }

/**
 * What stays strong when one mark is hovered, focused or tapped: a company keeps its own links and the companies
 * at their other ends; a link keeps itself and its two ends. No target means nothing is dimmed.
 */
export function emphasize(spec: { links: readonly { source: string; target: string }[] }, target: Target): Emphasis {
  const nodes = new Set<string>(), edges = new Set<number>();
  if (!target) return { active: false, nodes, edges };
  if ('node' in target) {
    nodes.add(target.node);
    spec.links.forEach((e, i) => {
      if (e.source !== target.node && e.target !== target.node) return;
      edges.add(i); nodes.add(e.source); nodes.add(e.target);
    });
  } else {
    const e = spec.links[target.edge];
    if (e) { edges.add(target.edge); nodes.add(e.source); nodes.add(e.target); }
  }
  return { active: true, nodes, edges };
}

export interface Step { delay: number; duration: number }

/**
 * Entrance schedule per link (same order as `kinds`): ownership first, then supply, then industry, each kind in
 * spec order. Every step ends by `total`, however many links there are.
 */
export function entrancePlan(kinds: readonly Kind[], total: number = TIMING.enterMax): Step[] {
  const order = kinds.map((k, i) => i).sort((a, b) => KINDS.indexOf(kinds[a]!) - KINDS.indexOf(kinds[b]!) || a - b);
  const duration = Math.min(TIMING.edge, total);
  const stride = order.length > 1 ? Math.min(80, (total - duration) / (order.length - 1)) : 0;
  const out: Step[] = new Array(kinds.length);
  order.forEach((index, rank) => { out[index] = { delay: Math.round(rank * stride), duration }; });
  return out;
}

export interface Transition { stay: string[]; enter: string[]; leave: string[] }

/** Which keys survive a change of spec (they glide), appear (they fade in) or disappear (they fade out). */
export function transitionPlan(prev: readonly string[], next: readonly string[]): Transition {
  const before = new Set(prev), after = new Set(next);
  return {
    stay: next.filter(k => before.has(k)),
    enter: next.filter(k => !before.has(k)),
    leave: prev.filter(k => !after.has(k)),
  };
}

/** Motion runs only when it is allowed ('auto') and the reader has not asked for reduced motion. */
export const motionMode = (option: 'auto' | 'off' | undefined, reduced: boolean): 'full' | 'none' =>
  option === 'off' || reduced ? 'none' : 'full';

export interface Detail { title: string; lines: string[] }

const WORDS = {
  ko: { kinds: ['지분', '공급계약', '동종 업종'], none: '이 범위에서 연결된 선이 없습니다', na: '데이터 없음' },
  en: { kinds: ['Ownership', 'Supply contract', 'Same industry'], none: 'No links in this range', na: 'No data' },
} as const;

/** Detail text for a company, a link or (default) the centre. Plain text, escaped by `detailHtml`. */
export function relationshipText(spec: RelationshipSpec, lang: 'ko' | 'en') {
  const w = WORDS[lang];
  const fmt = makeFmt(spec.unit, spec.nodes.map(n => n.size));
  const name = new Map(spec.nodes.map(n => [n.id, n.label]));
  const link = (i: number): string => {
    const e = spec.links[i]!;
    return `${name.get(e.source)} ${e.kind === 'industry' ? '—' : '→'} ${name.get(e.target)} · ${w.kinds[KINDS.indexOf(e.kind)]} · ${e.label}`;
  };
  return {
    link,
    node(id: string): Detail {
      const n = spec.nodes.find(x => x.id === id)!;
      const lines = spec.links.flatMap((e, i) => e.source === id || e.target === id ? [link(i)] : []);
      return { title: `${n.label} · ${spec.sizeLabel}: ${n.size === null ? w.na : fmt(n.size)}`, lines: lines.length ? lines : [w.none] };
    },
    edge(i: number): Detail {
      const e = spec.links[i]!;
      return { title: `${name.get(e.source)} ${e.kind === 'industry' ? '—' : '→'} ${name.get(e.target)}`, lines: [`${w.kinds[KINDS.indexOf(e.kind)]} · ${e.label}`] };
    },
  };
}

/** The "no links" line, for the browser binding that builds detail text from the rendered markup. */
export const noLinks = (lang: string): string => WORDS[lang === 'en' ? 'en' : 'ko'].none;

export const detailHtml = (d: Detail): string =>
  `<p class="lc-rel-dt">${esc(d.title)}</p>${d.lines.length ? `<ul class="lc-rel-dl">${d.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}`;
