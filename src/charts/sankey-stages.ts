// Geometry for the sankey's opt-in stage layout (`layout: "stages"`). Every stage is a fixed column with a header.
// The stage's result (`lane: "main"`) sits at the end of its column on one straight lane, all top-aligned, so the
// main path reads left to right without bending; the other nodes of the stage (`lane: "side"`, e.g. the costs taken
// out on the way) drop below the lane inside the same column. Labels live outside the bands: the lane's above it,
// a side node's beside or under it. Below 520px the same structure is turned by 90 degrees (stages top to bottom,
// the lane down the left, labels in a gutter) so a phone never has to scroll sideways.
// Pure numbers in, boxes and path data out; sankey.ts turns them into SVG.
import { clamp, n2, truncate, tw } from '../format.ts';

export type Box = [x0: number, y0: number, x1: number, y1: number];
export interface StageIn {
  W: number;
  stages: { label: string; note?: string; column?: string }[];
  /** A node with v = 0 is not drawn. */
  nodes: { stage: number; main: boolean; v: number; name: string; value: string; note?: string }[];
  /** Drawn links only (v > 0), source and target as node indices. */
  links: { i: number; s: number; t: number; v: number }[];
}
export type StageRole = 'head' | 'name' | 'val' | 'note';
export interface StageText {
  node: number | null; stage: number; lane: boolean; x: number; y: number; anchor: 'start' | 'end';
  /** `inline` continues the previous line (a value after its name). */
  lines: { role: StageRole; text: string; dy: number; inline?: boolean }[]; box: Box;
}
export interface StageGeo {
  H: number; vertical: boolean; panels: Box[]; columns: number[]; nodes: (Box | null)[];
  bands: { i: number; d: string; ax: number; ay: number }[]; texts: StageText[];
}

export const STAGE_VERTICAL_BELOW = 520;
const NODE_W = 12;
const MIN_NODE = 3;
const MIN_BAND = 0.75;
const PAD = 2;
// Font sizes per text role; sankey.css sets the same sizes through .lc-sk-wide / .lc-sk-tall.
const SIZES = {
  wide: { head: 13, name: 13, lane: 16, side: 14, note: 12 },
  tall: { head: 12, name: 12, lane: 14, side: 13, note: 11 },
} as const;
type Sizes = (typeof SIZES)['wide'] | (typeof SIZES)['tall'];
interface Line { role: StageRole; text: string; size: number; inline?: boolean }
const LEAD = 3;
const blockH = (lines: Line[]): number => lines.reduce((a, l) => a + (l.inline ? 0 : l.size + LEAD), 0);
const blockW = (lines: Line[]): number => Math.max(0, ...lines.map((l) => tw(l.text, l.size) * (l.role === 'name' ? 1 : 1.06)));

/** Up to two lines, cut at the space or '·' nearest the middle, else in the middle (a trailing '*' stays with the last letter). */
function wrap2(s: string, room: number, size: number): string[] {
  if (tw(s, size) <= room) return [s];
  const ch = [...s];
  const letters = s.endsWith('*') ? ch.length - 1 : ch.length;
  const breaks = ch.flatMap((c, j) => (c === ' ' ? [j] : c === '·' ? [j + 1] : [])).filter((j) => j > 0 && j < ch.length);
  if (!breaks.length && letters < 4) return [truncate(s, room, size)];
  const mid = letters / 2;
  const cut = breaks.length ? breaks.reduce((a, j) => (Math.abs(j - mid) < Math.abs(a - mid) ? j : a)) : Math.ceil(mid);
  return [truncate(ch.slice(0, cut).join('').trim(), room, size), truncate(ch.slice(cut).join('').trim(), room, size)];
}

export function stageLayout(input: StageIn): StageGeo {
  const { W, stages, nodes, links } = input;
  const S = stages.length;
  const columns = stages.map(() => 0);
  const groups: number[][] = [];
  stages.forEach((st, s) => {
    const previous = stages[s - 1];
    if (!previous || (st.column ?? String(s)) !== (previous.column ?? String(s - 1))) groups.push([]);
    columns[s] = groups.length - 1;
    groups[groups.length - 1]?.push(s);
  });
  const grouped = groups.length < S;
  const vertical = W < (grouped ? 800 : STAGE_VERTICAL_BELOW);
  const sz: Sizes = vertical ? SIZES.tall : SIZES.wide;
  const mainOf = stages.map(() => -1);
  const sidesOf: number[][] = stages.map(() => []);
  const stackIdx = nodes.map(() => 0);
  nodes.forEach((n, i) => {
    if (!(n.v > 0)) return;
    if (n.main) mainOf[n.stage] = i;
    else { stackIdx[i] = (sidesOf[n.stage] as number[]).length; sidesOf[n.stage]?.push(i); }
  });
  // A band always joins an earlier position to a later one, whatever the flow direction of its link: a lane node
  // sits at the end of its column and its side nodes before it, so the order is side(s) < main(s) < side(s + 1).
  const pos = (i: number): number => (nodes[i] as StageIn['nodes'][number]).stage * 2 + ((nodes[i] as StageIn['nodes'][number]).main ? 1 : 0);
  const bands = links.map((l) => (pos(l.s) <= pos(l.t) ? { ...l, left: l.s, right: l.t } : { ...l, left: l.t, right: l.s }));
  const inSum = nodes.map(() => 0); const outSum = nodes.map(() => 0);
  for (const l of links) { outSum[l.s] = (outSum[l.s] as number) + l.v; inSum[l.t] = (inSum[l.t] as number) + l.v; }
  // Where each band meets its two nodes, in value units from the node's lane-side edge. On every edge the lane band
  // comes first, then the side nodes in stack order. A side node that only gives or only takes stacks its far-edge
  // bands after its near-edge ones, so the two never cover the same part of the node.
  const rank = (i: number): number => ((nodes[i] as StageIn['nodes'][number]).main ? -1 : (nodes[i] as StageIn['nodes'][number]).stage * 1000 + (stackIdx[i] as number));
  const offL = new Map<number, number>(); const offR = new Map<number, number>();
  const leftSum = nodes.map(() => 0);
  nodes.forEach((_, n) => {
    let acc = 0;
    for (const b of bands.filter((x) => x.right === n).sort((p, q) => rank(p.left) - rank(q.left) || p.i - q.i)) { offR.set(b.i, acc); acc += b.v; }
    leftSum[n] = acc;
  });
  nodes.forEach((nd, n) => {
    let acc = !nd.main && (inSum[n] === 0 || outSum[n] === 0) ? (leftSum[n] as number) : 0;
    for (const b of bands.filter((x) => x.left === n).sort((p, q) => rank(p.right) - rank(q.right) || p.i - q.i)) { offL.set(b.i, acc); acc += b.v; }
  });
  const vmax = Math.max(1e-9, ...nodes.map((n) => n.v));
  const isMain = (i: number): boolean => (nodes[i] as StageIn['nodes'][number]).main;
  const stageOf = (i: number): number => (nodes[i] as StageIn['nodes'][number]).stage;
  /** Room the lane needs in stage s: its own lane node, a lane band running through, or a band passing to a later column. */
  const laneClear = (s: number, k: number): number => {
    const m = mainOf[s] as number;
    let need = m >= 0 ? Math.max((nodes[m] as StageIn['nodes'][number]).v * k, MIN_NODE) : 0;
    for (const b of bands) {
      if (!isMain(b.left)) continue;
      if (isMain(b.right) && stageOf(b.left) < s && s <= stageOf(b.right)) need = Math.max(need, b.v * k);
      if (!isMain(b.right) && stageOf(b.left) < s && s < stageOf(b.right)) need = Math.max(need, ((offL.get(b.i) as number) + b.v) * k);
    }
    return need;
  };
  const size = (i: number, k: number): number => Math.max((nodes[i] as StageIn['nodes'][number]).v * k, MIN_NODE);
  const hasFar = (i: number): boolean => bands.some((b) => b.left === i);

  // Lane text block of a stage: the header, the node's name only when it differs from the header (a loss, say),
  // the value and the note. A computed node's '*' moves to the header.
  const laneLines = (s: number, room: number): Line[] => {
    const st = stages[s] as StageIn['stages'][number];
    const group = groups[columns[s] as number] as number[];
    const shared = group.length > 1;
    const first = group[0] === s;
    const heading = stages[group[group.length - 1] as number]?.label ?? st.label;
    const heads: Line[] = !shared || first
      ? [{ role: 'head', text: truncate(shared ? heading : st.label, room, sz.head), size: sz.head }] : [];
    const m = mainOf[s] as number;
    if (m < 0) return [...(heads.length ? heads : [{ role: 'name' as const, text: truncate(st.label, room, sz.name), size: sz.name }]),
      ...(st.note ? [{ role: 'note' as const, text: truncate(st.note, room, sz.note), size: sz.note }] : [])];
    const n = nodes[m] as StageIn['nodes'][number];
    const same = n.name === st.label || n.name === `${st.label}*`;
    return [
      ...(shared ? heads : [{ role: 'head' as const, text: truncate(same ? n.name : st.label, room, sz.head), size: sz.head }]),
      ...(!shared && same ? [] : [{ role: 'name' as const, text: truncate(n.name, room, sz.name), size: sz.name }]),
      { role: 'val', text: truncate(n.value, room / 1.06, sz.lane), size: sz.lane },
      ...(n.note ? wrap2(n.note, room / 1.06, sz.note).map((text) => ({ role: 'note' as const, text, size: sz.note })) : []),
    ];
  };
  const sideLines = (i: number, room: number, oneLine: boolean): Line[] => {
    const n = nodes[i] as StageIn['nodes'][number];
    const names = oneLine ? [truncate(n.name, room, sz.name)] : wrap2(n.name, room, sz.name);
    return [
      ...names.map((text) => ({ role: 'name' as const, text, size: sz.name })),
      { role: 'val', text: truncate(n.value, room / 1.06, sz.side), size: sz.side },
      ...(n.note ? wrap2(n.note, room / 1.06, sz.note).map((text) => ({ role: 'note' as const, text, size: sz.note })) : []),
    ];
  };
  const text = (node: number | null, stage: number, lane: boolean, x: number, top: number, anchor: 'start' | 'end', lines: Line[]): StageText => {
    const w = blockW(lines);
    const first = lines[0] as Line;
    return {
      node, stage, lane, x, y: top + first.size, anchor,
      lines: lines.map((l, j) => ({ role: l.role, text: l.text, dy: j && !l.inline ? l.size + LEAD : 0, ...(l.inline ? { inline: true } : {}) })),
      box: anchor === 'start' ? [x, top, x + w, top + blockH(lines)] : [x - w, top, x, top + blockH(lines)],
    };
  };

  const boxes: (Box | null)[] = nodes.map(() => null);
  const texts: StageText[] = [];
  const panels: Box[] = [];
  const mergedPanels = (): Box[] => panels.map((_, s) => {
    const parts = (groups[columns[s] as number] as number[]).map((i) => panels[i] as Box);
    return [Math.min(...parts.map((p) => p[0])), Math.min(...parts.map((p) => p[1])),
      Math.max(...parts.map((p) => p[2])), Math.max(...parts.map((p) => p[3]))];
  });
  const out: StageGeo['bands'] = [];
  const edge = stages.map(() => 0);   // start of each stage's column along the main axis
  const leadTo = stages.map(() => 0); // tall layout: where a band leaving a side node may start to curve
  let H = 0;

  if (!vertical) {
    const DROP = 22; const GAP = 12;
    const inner = W - 2 * PAD;
    // The first column only holds its lane node (revenue, typically), so it is as narrow as its text.
    const narrowFirst = groups.length > 1 && groups[0]?.length === 1 && (sidesOf[0] as number[]).length === 0;
    const w0 = narrowFirst ? clamp(blockW(laneLines(0, inner)) + NODE_W, 56, inner * 0.3) : inner / S;
    const pw = stages.map((_, s) => {
      const c = columns[s] as number;
      const group = groups[c] as number[];
      return (narrowFirst ? c === 0 ? w0 : (inner - w0) / (groups.length - 1) : inner / groups.length) / group.length;
    });
    let x = PAD;
    stages.forEach((_, s) => { edge[s] = x; x += pw[s] as number; });
    const mainX = (s: number): number => (edge[s] as number) + (pw[s] as number) - NODE_W - 4;
    const lane = stages.map((_, s) => laneLines(s, (pw[s] as number) - 8));
    const c0 = 4 + Math.max(...lane.map(blockH)) + 8;
    const k = clamp(W * 0.15, 96, 160) / vmax;
    lane.forEach((lines, s) => {
      const m = mainOf[s] as number;
      texts.push(text(m >= 0 ? m : null, s, true, mainX(s) + NODE_W, 4, 'end', lines));
    });
    let bottom = c0;
    stages.forEach((_, s) => {
      const m = mainOf[s] as number;
      if (m >= 0) { boxes[m] = [mainX(s), c0, mainX(s) + NODE_W, c0 + size(m, k)]; bottom = Math.max(bottom, c0 + size(m, k)); }
    });
    groups.forEach((group) => {
      const sides = group.flatMap((s) => sidesOf[s] ?? []);
      if (group.length > 1) sides.sort((a, b) => (nodes[b]?.v ?? 0) - (nodes[a]?.v ?? 0));
      let y = c0 + Math.max(...group.map((s) => laneClear(s, k))) + DROP;
      for (const i of sides) {
        const s = stageOf(i);
        const sx = (edge[s] as number) + clamp((pw[s] as number) * 0.3, 30, 90);
        const h = size(i, k);
        const beside = mainX(s) - 8 - (sx + NODE_W + 8);
        // Beside the node when nothing leaves its far edge and the text fits; otherwise under it, clear of the bands.
        const under = hasFar(i) || beside < Math.max(64, tw(nodes[i]?.value ?? '', sz.side) * 1.06);
        const lines = sideLines(i, under ? mainX(s) - 6 - sx : beside, false);
        const bh = blockH(lines);
        const slot = under ? h + 4 + bh : Math.max(h, bh);
        const ny = under ? y : y + (slot - h) / 2;
        boxes[i] = [sx, ny, sx + NODE_W, ny + h];
        texts.push(under ? text(i, s, false, sx, y + h + 4, 'start', lines) : text(i, s, false, sx + NODE_W + 8, y + (slot - bh) / 2, 'start', lines));
        y += slot + GAP;
        bottom = Math.max(bottom, y - GAP);
      }
    });
    H = Math.ceil(bottom + 8);
    stages.forEach((_, s) => panels.push([edge[s] as number, 0, (edge[s] as number) + (pw[s] as number), H]));
    for (const b of bands) {
      const L = boxes[b.left] as Box; const R = boxes[b.right] as Box;
      const th = Math.max(b.v * k, MIN_BAND);
      const xa = L[2]; const xb = R[0];
      const ya = L[1] + (offL.get(b.i) as number) * k; const yb = R[1] + (offR.get(b.i) as number) * k;
      // A band that skips a column runs straight through it and only turns inside its own column.
      const xl = stageOf(b.right) - stageOf(b.left) > 1 && !isMain(b.right) ? (edge[stageOf(b.right)] as number) : xa;
      const xm = (xl + xb) / 2;
      out.push({ i: b.i, ax: xm, ay: (ya + yb) / 2 + th / 2,
        d: `M${n2(xa)},${n2(ya)}L${n2(xl)},${n2(ya)}C${n2(xm)},${n2(ya)} ${n2(xm)},${n2(yb)} ${n2(xb)},${n2(yb)}L${n2(xb)},${n2(yb + th)}C${n2(xm)},${n2(yb + th)} ${n2(xm)},${n2(ya + th)} ${n2(xl)},${n2(ya + th)}L${n2(xa)},${n2(ya + th)}Z` });
    }
    return { H, vertical, panels: mergedPanels(), columns, nodes: boxes, bands: out, texts };
  }

  // Tall layout: stages run top to bottom, values run left to right from the gutter.
  const DROP = 14; const GAP = 8; const RUN = 28;
  const gutter = clamp(Math.max(...stages.map((_, s) => blockW(laneLines(s, W)))) + 12, 60, W * 0.36);
  const lane = stages.map((_, s) => laneLines(s, gutter - 10));
  const c0 = gutter;
  const avail = W - PAD - c0;
  const need = (s: number, k: number): number => {
    const sides = sidesOf[s] as number[];
    return laneClear(s, k) + (sides.length ? DROP + sides.reduce((a, i) => a + size(i, k), 0) + GAP * (sides.length - 1) : 0);
  };
  let lo = 0; let hi = avail / vmax;
  for (let it = 0; it < 30; it++) {
    const mid = (lo + hi) / 2;
    if (stages.every((_, s) => need(s, mid) <= avail)) lo = mid; else hi = mid;
  }
  const k = lo;
  let y = 4;
  stages.forEach((_, s) => {
    edge[s] = y;
    const m = mainOf[s] as number;
    const sides = sidesOf[s] as number[];
    const lh = blockH(lane[s] as Line[]);
    let mainY = y + 6;
    let end = y + lh + 10;
    if (sides.length) {
      const barY = y + RUN;
      let x = c0 + laneClear(s, k) + DROP;
      let ty = barY + NODE_W + 5;
      for (const i of sides) {
        const w = size(i, k);
        boxes[i] = [x, barY, x + w, barY + NODE_W];
        // One row per side node under the bars, in bar order. A node whose far edge feeds the lane keeps its text
        // beside that band (right of it when there is room, otherwise left of it).
        const n = nodes[i] as StageIn['nodes'][number];
        const far = bands.filter((b) => b.left === i);
        const rightRoom = W - PAD - (x + w + 6);
        const room = rightRoom >= 64 ? rightRoom : avail - 4;
        const oneW = tw(`${n.name} `, sz.name) + tw(n.value, sz.side) * 1.06;
        const single = !n.note && oneW <= room;
        const lines: Line[] = single
          ? [{ role: 'name', text: `${n.name} `, size: sz.side }, { role: 'val', text: n.value, size: sz.side, inline: true }]
          : sideLines(i, room, false);
        const bw = single ? oneW : blockW(lines);
        const bandX = far.length ? x + (offL.get((far[0] as (typeof bands)[number]).i) as number) * k : x;
        let lx = clamp(x, c0 + 2, W - PAD - bw);
        if (far.length) lx = x + w + 6 + bw <= W - PAD ? x + w + 6 : clamp(bandX - 6 - bw, c0 + 2, W - PAD - bw);
        const tx = text(i, s, false, lx, ty, 'start', lines);
        tx.box[2] = lx + bw;
        texts.push(tx);
        ty += blockH(lines) + 3;
        x += w + GAP;
      }
      leadTo[s] = ty;
      mainY = ty + (sides.some(hasFar) ? 24 : 8);
      end = mainY;
    }
    mainY = Math.max(mainY, y + lh + 4 - NODE_W);
    if (m >= 0) { boxes[m] = [c0, mainY, c0 + size(m, k), mainY + NODE_W]; end = mainY + NODE_W; }
    texts.push(text(m >= 0 ? m : null, s, true, gutter - 8, end - lh - (m >= 0 ? 0 : 4), 'end', lane[s] as Line[]));
    panels.push([0, y, W, end]);
    y = end;
  });
  H = Math.ceil(y + 6);
  for (const b of bands) {
    const L = boxes[b.left] as Box; const R = boxes[b.right] as Box;
    const th = Math.max(b.v * k, MIN_BAND);
    const ya = L[3]; const yb = R[1];
    const xa = L[0] + (offL.get(b.i) as number) * k; const xb = R[0] + (offR.get(b.i) as number) * k;
    const skips = stageOf(b.right) - stageOf(b.left) > 1 && !isMain(b.right);
    const yl = skips ? (edge[stageOf(b.right)] as number) : !isMain(b.left) ? Math.max(ya, leadTo[stageOf(b.left)] as number) : ya;
    const ym = (yl + yb) / 2;
    out.push({ i: b.i, ax: (xa + xb) / 2 + th / 2, ay: ym,
      d: `M${n2(xa)},${n2(ya)}L${n2(xa)},${n2(yl)}C${n2(xa)},${n2(ym)} ${n2(xb)},${n2(ym)} ${n2(xb)},${n2(yb)}L${n2(xb + th)},${n2(yb)}C${n2(xb + th)},${n2(ym)} ${n2(xa + th)},${n2(ym)} ${n2(xa + th)},${n2(yl)}L${n2(xa + th)},${n2(ya)}Z` });
  }
  return { H, vertical, panels: mergedPanels(), columns, nodes: boxes, bands: out, texts };
}
