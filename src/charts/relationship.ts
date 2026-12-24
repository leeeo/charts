import type { BaseSpec, Value } from '../types.ts';
import { definePlugin } from '../plugin.ts';
import { BASE, base, dict, fail, idList, oneOf, optBool, str, value } from '../check.ts';
import { focusable, frame, legend, table, wrapTable } from '../kit.ts';
import { esc, makeFmt, n2, truncate, tw } from '../format.ts';
import { detailHtml, edgeKey, relationshipText } from './relationship-motion.ts';

const kinds = ['ownership', 'supply', 'industry'] as const;
export interface RelationshipNode { id: string; label: string; size: Value }
export interface RelationshipLink {
  source: string; target: string; kind: typeof kinds[number]; label: string;
}
export interface RelationshipSpec extends BaseSpec {
  type: 'relationship';
  center: string;
  sizeLabel: string;
  /** A fixed reference for comparison across views. Defaults to visible maximum. */
  sizeMax?: number;
  /**
   * Opt in to the interactive figure: hover, focus or tap keeps one company's links strong and shows its detail as
   * text. The static SVG stays complete without JavaScript; the DOM adapters add motion on top.
   */
  interactive?: boolean;
  /** One bounded neighborhood: all nodes must be within two links of center. */
  nodes: RelationshipNode[];
  links: RelationshipLink[];
}

function distances(center: string, links: RelationshipLink[]): Map<string, number> {
  const depth = new Map([[center, 0]]);
  for (const hop of [1, 2]) for (const { source, target } of links) {
    if (depth.get(source) === hop - 1 && !depth.has(target)) depth.set(target, hop);
    if (depth.get(target) === hop - 1 && !depth.has(source)) depth.set(source, hop);
  }
  return depth;
}

type Point = { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };
const LABEL_FONT = 14;
const overlaps = (a: Box, b: Box) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
const boxDistance = (p: Point, b: Box) => Math.hypot(Math.max(b.x - p.x, p.x - b.x - b.w, 0), Math.max(b.y - p.y, p.y - b.y - b.h, 0));
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const bounds = (points: Point[], pad: number): Box => {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 };
};
// A quadratic is contained by its control hull. Subdivision gives tight, conservative
// obstacle boxes without depending on font measurement, browser APIs, or path sampling.
function reserveCurve(a: Point, q: Point, b: Point, boxes: Box[], depth = 5): void {
  if (!depth) { boxes.push(bounds([a, q, b], 3)); return; }
  const left = mid(a, q), right = mid(q, b), m = mid(left, right);
  reserveCurve(a, left, m, boxes, depth - 1);
  reserveCurve(m, right, b, boxes, depth - 1);
}

export const plugin = definePlugin<RelationshipSpec>({
  type: 'relationship',
  names: { ko: '관계 그래프', en: 'Relationship graph' },
  defaultWidth: 840,
  height: (_spec, w) => Math.round(Math.min(520, Math.max(260, w * 0.68))),
  validate(input) {
    const o = dict(input, 'spec', [...BASE, 'center', 'sizeLabel', 'sizeMax', 'interactive', 'nodes', 'links']);
    const out = base(o) as unknown as RelationshipSpec;
    out.type = 'relationship';
    if (optBool(o.interactive, 'interactive')) out.interactive = true;
    out.nodes = idList(o.nodes, 'nodes', ['label', 'size'], 16, (it, p, id) => ({
      id, label: str(it.label, `${p}.label`, 60), size: value(it.size, `${p}.size`, 0),
    }));
    const ids = new Set(out.nodes.map(n => n.id));
    out.center = str(o.center, 'center', 64);
    if (!ids.has(out.center)) fail('center', 'must be the id of a node');
    out.sizeLabel = str(o.sizeLabel, 'sizeLabel', 80);
    if (o.sizeMax !== undefined) {
      const max = value(o.sizeMax, 'sizeMax', 0);
      if (max === null || max <= 0 || out.nodes.some(n => n.size !== null && n.size > max)) fail('sizeMax', 'must be positive and cover all sizes');
      out.sizeMax = max;
    }
    const seen = new Set<string>();
    if (!Array.isArray(o.links) || o.links.length > 48) fail('links', 'must be an array with at most 48 entries');
    out.links = o.links.map((raw, i) => {
      const p = `links[${i}]`;
      const it = dict(raw, p, ['source', 'target', 'kind', 'label']);
      const source = str(it.source, `${p}.source`, 64);
      const target = str(it.target, `${p}.target`, 64);
      if (!ids.has(source)) fail(`${p}.source`, 'must be the id of a node');
      if (!ids.has(target) || target === source) fail(`${p}.target`, 'must be the id of a different node');
      const kind = oneOf(it.kind, `${p}.kind`, kinds) ?? fail(`${p}.kind`, 'is required');
      const key = JSON.stringify([kind, ...(kind === 'industry' ? [source, target].sort() : [source, target])]);
      if (seen.has(key)) fail(p, 'duplicate relationship');
      seen.add(key);
      return { source, target, kind, label: str(it.label, `${p}.label`, 100) };
    });
    if (distances(out.center, out.links).size !== ids.size) fail('nodes', 'must be within two links of center');
    return out;
  },
  render(spec, ctx) {
    const { W, H, t } = ctx;
    const ko = ctx.lang === 'ko';
    const names = ko ? ['지분', '공급계약', '동종 업종'] : ['Ownership', 'Supply contract', 'Same industry'];
    const depth = distances(spec.center, spec.links);
    const max = spec.sizeMax ?? Math.max(1, ...spec.nodes.map(n => n.size ?? 0));
    const fmt = makeFmt(spec.unit, spec.nodes.map(n => n.size));
    const pos = new Map<string, { x: number; y: number; r: number }>();
    const label = new Map(spec.nodes.map(n => [n.id, n.label]));
    const cx = W / 2, cy = H / 2;
    const live = spec.interactive === true;
    const words = relationshipText(spec, ctx.lang);
    const rMax = Math.min(28, W * 0.065, H * 0.065);
    const rMin = Math.min(8, rMax);
    const radius = (n: RelationshipNode) => Math.sqrt(rMin ** 2 + (rMax ** 2 - rMin ** 2) * ((n.size ?? 0) / max));
    for (const hop of [0, 1, 2]) {
      const ring = spec.nodes.filter(n => depth.get(n.id) === hop).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
      const factor = hop === 1 && depth.size !== 1 && [...depth.values()].includes(2) ? 0.55 : 1;
      ring.forEach((n, i) => {
        // On a narrow two-hop chart, place a pair of inner neighbors along the
        // wider axis, leaving room above and below the center for its label.
        const phase = hop === 2 ? Math.PI / 4 : W < 420 && hop === 1 && ring.length === 2 ? Math.PI / 2 : 0;
        const a = (i / ring.length) * 2 * Math.PI + phase;
        pos.set(n.id, {
          x: cx + (hop ? Math.sin(a) * W * 0.35 * factor : 0),
          y: cy - (hop ? Math.cos(a) * H * 0.30 * factor : 0),
          r: radius(n),
        });
      });
    }
    const reserved: Box[] = [...pos.values()].map(p => bounds([p], p.r + 3));
    const edges = spec.links.map((e, li) => {
      const i = kinds.indexOf(e.kind);
      const a = pos.get(e.source)!, b = pos.get(e.target)!;
      const bend = i === 0 ? 0.10 : i === 1 ? 0.19 : 0;
      const qx = (a.x + b.x) / 2 - (b.y - a.y) * bend;
      const qy = (a.y + b.y) / 2 + (b.x - a.x) * bend;
      const len = Math.hypot(b.x - qx, b.y - qy) || 1;
      const ux = (b.x - qx) / len, uy = (b.y - qy) / len;
      const startLen = Math.hypot(qx - a.x, qy - a.y) || 1;
      const start = { x: a.x + (qx - a.x) / startLen * a.r, y: a.y + (qy - a.y) / startLen * a.r };
      const end = { x: b.x - ux * b.r, y: b.y - uy * b.r };
      const q = { x: qx, y: qy };
      reserveCurve(start, q, end, reserved);
      const xy = (p: Point) => `${n2(p.x)} ${n2(p.y)}`;
      let head = '';
      if (e.kind !== 'industry') {
        const left = { x: end.x - 7 * ux - 4 * uy, y: end.y - 7 * uy + 4 * ux };
        const right = { x: end.x - 7 * ux + 4 * uy, y: end.y - 7 * uy - 4 * ux };
        reserved.push(bounds([left, end, right], 3));
        head = `<path class="lc-rel-head" d="M${xy(left)}L${xy(end)}L${xy(right)}"/>`;
      }
      const inner = `<g class="lc-rel-${e.kind}"><path class="lc-rel-line" d="M${xy(start)}Q${xy(q)} ${xy(end)}"/>${head}</g>`;
      const text = `${label.get(e.source)} ${e.kind === 'industry' ? '—' : '→'} ${label.get(e.target)} · ${names[i]} · ${e.label}`;
      // Interactive links are not tab stops: each company lists its links as text, so the tab order stays one stop per company.
      if (live) return `<g class="lc-rel-e" role="img" aria-label="${esc(text)}" data-rel-edge="${li}" data-rel-s="${esc(e.source)}" data-rel-t="${esc(e.target)}" data-rel-key="${esc(edgeKey(e.kind, e.source, e.target))}">${inner}</g>`;
      return spec.nodes.length + spec.links.length <= 32 ? focusable(ctx, 'lc-rel-edge', text, inner, qx, qy) : inner;
    }).join('');
    const labels = new Map<string, string>();
    const directions = Array.from({ length: 24 }, (_, i) => {
      const angle = (i % 2 ? -(i + 1) / 2 : i / 2) * Math.PI / 12;
      return { x: Math.sin(angle), y: Math.cos(angle) };
    });
    const labelOrder = [...spec.nodes].sort((a, b) => depth.get(a.id)! - depth.get(b.id)! || (a.id < b.id ? -1 : 1));
    for (const n of labelOrder) {
      const { x, y, r } = pos.get(n.id)!;
      const text = truncate(n.label, Math.min(148, W * 0.4), LABEL_FONT);
      const chars = [...text];
      const split = Math.ceil(chars.length / 2);
      const forms = [{ lines: [text], font: LABEL_FONT }, ...(chars.length >= 4
        ? [{ lines: [chars.slice(0, split).join(''), chars.slice(split).join('')], font: LABEL_FONT }] : []),
      { lines: [text], font: 12 }];
      // Bound the nearest ink-to-circle gap, not the distance from the label center.
      // Center-based offsets can send a wide label deep into a neighboring node's territory.
      const choices = forms.flatMap(({ lines, font }) => {
        const widths = lines.map(line => Math.max(font, tw(line, font)));
        const w = Math.max(...widths) + 8, lineHeight = font + 2, h = lines.length * lineHeight + 6;
        return [5, 9, 13].flatMap(gap => directions.map(({ x: dx, y: dy }) => {
          const place = (reach: number): Box => ({ x: x - w / 2 + dx * reach, y: y - h / 2 + dy * reach, w, h });
          let lo = 0, hi = r + gap + Math.hypot(w, h) / 2;
          for (let i = 0; i < 12; i++) {
            const m = (lo + hi) / 2;
            if (boxDistance({ x, y }, place(m)) < r + gap) lo = m; else hi = m;
          }
          return { box: place(hi), lines, widths, font, lineHeight };
        }));
      });
      const chosen = choices.find(({ box: b }) => {
        const center = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
        return b.x >= 1 && b.y >= 1 && b.x + b.w <= W - 1 && b.y + b.h <= H - 1
          && !reserved.some(o => overlaps(b, o))
          && [...pos.values()].every(p => (p.x === x && p.y === y) || (
            boxDistance(p, b) > boxDistance({ x, y }, b) + 2
            && Math.hypot(p.x - center.x, p.y - center.y) > Math.hypot(x - center.x, y - center.y) + 2
          ));
      });
      // In a very dense/small view the full name is still present on the node and in the table.
      if (!chosen) continue;
      const { box, lines, widths, font, lineHeight } = chosen;
      reserved.push(box);
      const tx = n2(box.x + box.w / 2);
      labels.set(n.id, `<text aria-hidden="true" class="lc-rel-label" text-anchor="middle" font-size="${font}">${lines.map((line, i) =>
        `<tspan font-size="${font}" x="${tx}" y="${n2(box.y + font + 2 + i * lineHeight)}" textLength="${n2(widths[i]!)}" lengthAdjust="spacingAndGlyphs">${esc(line)}</tspan>`).join('')}</text>`);
    }
    const nodes = spec.nodes.map(n => {
      const { x, y, r } = pos.get(n.id)!;
      const inner = `${live ? `<circle class="lc-hit" cx="${n2(x)}" cy="${n2(y)}" r="${n2(Math.max(r + 6, 22))}"/>` : ''}<circle class="lc-rel-node${n.id === spec.center ? ' lc-rel-center' : ''}${n.size === null ? ' lc-rel-unknown' : ''}" cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}"/>${labels.get(n.id) ?? ''}`;
      return focusable(ctx, 'lc-rel-point', `${n.label} · ${spec.sizeLabel}: ${n.size === null ? t.na : fmt(n.size)}`, inner, x, y - r, live ? ` role="button" aria-pressed="false" data-rel-id="${esc(n.id)}"` : '');
    }).join('');
    const nodeTable = table(t, spec.sizeLabel, [ko ? '회사' : 'Entity', spec.sizeLabel], spec.nodes.map(n => ({ th: n.label, cells: [n.size === null ? null : fmt(n.size)] })));
    const edgeTable = table(t, spec.title, [t.from, t.to, ko ? '관계' : 'Relation', ko ? '내용' : 'Detail'], spec.links.map(e => ({ th: label.get(e.source)!, cells: [label.get(e.target)!, names[kinds.indexOf(e.kind)]!, e.label] })));
    const description = `${label.get(spec.center)} · ${ko ? '관계' : 'Relationships'} ${spec.links.length} · ${spec.sizeLabel}`;
    const figure = frame(ctx, spec, edges + nodes, description,
      spec.legend === false ? '' : legend(names.flatMap((name, i) => spec.links.some(e => e.kind === kinds[i]) ? [{ name, idx: i }] : [])),
      wrapTable(spec.table ?? 'details', t, edgeTable + nodeTable), live ? { cls: 'lc-rel-i' } : {});
    if (!live) return figure;
    const detail = `<div class="lc-rel-dwrap"><div class="lc-rel-detail" aria-live="polite" aria-atomic="true">${detailHtml(words.node(spec.center))}</div></div>`;
    return figure.replace(' role="img" aria-labelledby=', () => ' role="group" aria-labelledby=').replace('</svg>', () => `</svg>${detail}`);
  },
});
