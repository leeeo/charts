// Browser binding for the interactive relationship graph (`interactive: true`). It only enhances markup the server
// render already made complete: emphasis, the text detail, a once-only entrance and a smooth change of centre.
// No dependency, no inline script or style, no eval. The library never touches the address: a change of centre is
// reported through `onCenter` and a bubbling `lc-relationship-center` event, and the host decides what to render next.
import { TIMING, detailHtml, emphasize, entrancePlan, motionMode, noLinks, transitionPlan, type Detail, type Kind, type Target } from './charts/relationship-motion.ts';

export interface RelationshipCenterEvent { id: string; previous: string }
export interface LiveOptions {
  /** 'off' disables every movement; 'auto' (default) also honours prefers-reduced-motion. Emphasis and text always work. */
  motion?: 'auto' | 'off';
  /** Draw the links once, in order, when the figure first scrolls into view. Decoration only, so off unless asked for. */
  entrance?: boolean;
  /** Called when the reader asks to centre another company. Offers the "centre" button when given. */
  onCenter?: (event: RelationshipCenterEvent) => void;
}
export interface Live {
  /** Replace the markup with `html` (a rendered relationship figure) and animate from the previous state when allowed. */
  show(html: string, how: 'init' | 'resize' | 'update'): void;
  /** Enhance markup that is already in the element (server render). */
  attach(): void;
  destroy(): void;
}

const NS = 'http://www.w3.org/2000/svg';
const EASE = 'cubic-bezier(.25,.8,.25,1)';
const FIGURE = '<figure class="lc lc-t-relationship lc-rel-i"';
const GO = {
  ko: { button: '이 회사를 중심으로 보기', hint: '한 번 더 누르거나 아래 버튼을 누르면 이 회사를 중심으로 봅니다.' },
  en: { button: 'Centre on this company', hint: 'Activate it again, or use the button, to centre on this company.' },
} as const;

interface Snap { nodes: Map<string, { x: number; y: number; r: number }>; edges: Map<string, string[]>; clones: Map<string, Element> }

export function createLive(el: HTMLElement, options: LiveOptions = {}): Live {
  const win = el.ownerDocument.defaultView as Window & typeof globalThis;
  let hover: Target = null, focus: Target = null, pinned: Target = null;
  let anims: Animation[] = [], layer: Element | null = null, io: IntersectionObserver | null = null;
  let wanted: string | null = null, last = '', gen = 0, shown = '';

  const fig = (): HTMLElement | null => el.querySelector<HTMLElement>('figure.lc-rel-i');
  const nodesOf = (f: ParentNode): SVGGElement[] => Array.from(f.querySelectorAll<SVGGElement>('[data-rel-id]'));
  const edgesOf = (f: ParentNode): SVGGElement[] => Array.from(f.querySelectorAll<SVGGElement>('[data-rel-edge]'));
  const centerOf = (f: ParentNode): string => f.querySelector('.lc-rel-center')?.closest<SVGGElement>('[data-rel-id]')?.dataset.relId ?? '';
  const full = (): boolean => motionMode(options.motion, !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) === 'full';
  const targetOf = (n: EventTarget | null): Target => {
    const t = n instanceof Element ? n : null;
    const node = t?.closest<SVGGElement>('[data-rel-id]'), edge = t?.closest<SVGGElement>('[data-rel-edge]');
    return node?.dataset.relId !== undefined ? { node: node.dataset.relId } : edge ? { edge: Number(edge.dataset.relEdge) } : null;
  };

  function detail(f: HTMLElement, t: Target): Detail {
    if (t && 'edge' in t) return { title: edgesOf(f)[t.edge]?.getAttribute('aria-label') ?? '', lines: [] };
    const id = t ? t.node : centerOf(f);
    const lines = edgesOf(f).filter(e => e.dataset.relS === id || e.dataset.relT === id).map(e => e.getAttribute('aria-label') ?? '');
    return { title: nodesOf(f).find(n => n.dataset.relId === id)?.getAttribute('aria-label') ?? '', lines: lines.length ? lines : [noLinks(f.lang)] };
  }

  function apply(how: 'pointer' | 'focus'): void {
    const f = fig();
    if (!f) return;
    const t = hover ?? focus ?? pinned;
    const edges = edgesOf(f);
    const em = emphasize({ links: edges.map(e => ({ source: e.dataset.relS ?? '', target: e.dataset.relT ?? '' })) }, t);
    f.classList.toggle('lc-rel-on', em.active);
    for (const n of nodesOf(f)) {
      const id = n.dataset.relId ?? '';
      n.classList.toggle('is-strong', em.active && em.nodes.has(id));
      n.classList.toggle('is-dim', em.active && !em.nodes.has(id));
      n.setAttribute('aria-pressed', String(!!pinned && 'node' in pinned && pinned.node === id));
    }
    edges.forEach((e, i) => {
      e.classList.toggle('is-strong', em.active && em.edges.has(i));
      e.classList.toggle('is-dim', em.active && !em.edges.has(i));
    });
    const go = !!options.onCenter && t !== null && 'node' in t && pinned !== null && 'node' in pinned && pinned.node === t.node && t.node !== centerOf(f);
    const key = `${JSON.stringify(t)}|${go}`;
    const box = f.querySelector('.lc-rel-detail');
    if (!box || key === shown) return;
    shown = key;
    // Pointer hover is visual only; focus, tap and keyboard changes are announced politely.
    box.setAttribute('aria-live', how === 'pointer' ? 'off' : 'polite');
    const words = GO[f.lang === 'en' ? 'en' : 'ko'];
    box.innerHTML = detailHtml(detail(f, t)) + (go && t && 'node' in t ? `<p class="lc-rel-hint">${words.hint}</p><button type="button" class="lc-rel-go" data-rel-go="${t.node.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)}">${words.button}</button>` : '');
  }

  /** Stack every possible detail in one invisible grid cell, so the box is as tall as the longest and choosing never shifts the page. */
  function reserve(f: HTMLElement): void {
    const wrap = f.querySelector('.lc-rel-dwrap');
    if (!wrap) return;
    wrap.querySelector('.lc-rel-sizer')?.remove();
    const words = GO[f.lang === 'en' ? 'en' : 'ko'], centre = centerOf(f);
    const go = options.onCenter ? `<p class="lc-rel-hint">${words.hint}</p><span class="lc-rel-go-size">${words.button}</span>` : '';
    const sizer = wrap.ownerDocument.createElement('div');
    sizer.className = 'lc-rel-sizer';
    sizer.setAttribute('aria-hidden', 'true');
    sizer.innerHTML = nodesOf(f).map(n => `<div>${detailHtml(detail(f, { node: n.dataset.relId ?? '' }))}${n.dataset.relId === centre ? '' : go}</div>`)
      .concat(edgesOf(f).map((_, i) => `<div>${detailHtml(detail(f, { edge: i }))}</div>`)).join('');
    wrap.append(sizer);
  }

  function requestCenter(id: string): void {
    const f = fig();
    if (!f || !options.onCenter) return;
    const event = { id, previous: centerOf(f) };
    wanted = id;
    options.onCenter(event);
    el.dispatchEvent(new CustomEvent('lc-relationship-center', { bubbles: true, detail: event }));
  }

  function activate(t: Target): void {
    const f = fig();
    if (!f || !t) { pinned = null; apply('focus'); return; }
    if ('node' in t && pinned && 'node' in pinned && pinned.node === t.node && t.node !== centerOf(f) && options.onCenter) { requestCenter(t.node); return; }
    pinned = JSON.stringify(pinned) === JSON.stringify(t) ? null : t;
    apply('focus');
  }

  const on = <E extends Event>(type: string, fn: (e: E) => void): (() => void) => {
    el.addEventListener(type, fn as EventListener);
    return () => el.removeEventListener(type, fn as EventListener);
  };
  const off: (() => void)[] = [
    on<PointerEvent>('pointerover', e => { if (e.pointerType === 'touch' || !fig()) return; hover = targetOf(e.target); apply('pointer'); }),
    on<PointerEvent>('pointerleave', () => { hover = null; apply('pointer'); }),
    on<FocusEvent>('focusin', e => { focus = targetOf(e.target); apply('focus'); }),
    on<FocusEvent>('focusout', () => { focus = null; apply('focus'); }),
    on<MouseEvent>('click', e => {
      const f = fig(), t = e.target instanceof Element ? e.target : null;
      if (!f || !t) return;
      const go = t.closest<HTMLElement>('[data-rel-go]');
      if (go?.dataset.relGo) requestCenter(go.dataset.relGo);
      else if (f.contains(t) && !t.closest('.lc-rel-detail, table, ul')) activate(targetOf(t));
    }),
    on<KeyboardEvent>('keydown', e => {
      const t = e.target instanceof Element ? e.target : null;
      if ((e.key === 'Enter' || e.key === ' ') && t?.matches('[data-rel-id]')) { e.preventDefault(); activate(targetOf(t)); }
      else if (e.key === 'Escape' && pinned) { pinned = null; apply('focus'); }
    }),
  ];

  function stop(): void {
    gen++;
    for (const a of anims) a.cancel();
    anims = [];
    layer?.remove(); layer = null;
    io?.disconnect(); io = null;
    el.querySelectorAll('[mask]').forEach(m => m.removeAttribute('mask'));
    el.querySelectorAll('defs.lc-rel-defs').forEach(d => d.remove());
  }

  function snapshot(f: HTMLElement): Snap {
    const snap: Snap = { nodes: new Map(), edges: new Map(), clones: new Map() };
    const ghost = (src: Element, key: string): void => {
      const c = src.cloneNode(true) as Element;
      c.querySelectorAll('.lc-rel-label, .lc-tip').forEach(x => x.remove());
      for (const x of [c, ...Array.from(c.querySelectorAll('*'))]) for (const a of ['tabindex', 'role', 'aria-label', 'aria-pressed', 'data-rel-id', 'data-rel-edge', 'data-rel-key', 'class']) {
        if (a !== 'class' || x === c) x.removeAttribute(a);
      }
      snap.clones.set(key, c);
    };
    for (const n of nodesOf(f)) {
      const c = n.querySelector('.lc-rel-node');
      if (c) snap.nodes.set(n.dataset.relId ?? '', { x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')), r: Number(c.getAttribute('r')) });
      ghost(n, `n:${n.dataset.relId}`);
    }
    for (const e of edgesOf(f)) {
      snap.edges.set(e.dataset.relKey ?? '', Array.from(e.querySelectorAll('path'), p => p.getAttribute('d') ?? ''));
      ghost(e, `e:${e.dataset.relKey}`);
    }
    return snap;
  }

  /** Smooth change of centre: survivors glide, newcomers fade in, leavers fade out; names return once nothing moves. */
  function glide(f: HTMLElement, old: Snap): void {
    const svg = f.querySelector('svg');
    if (!svg) return;
    const myGen = ++gen;
    const move = { duration: TIMING.move, easing: EASE, fill: 'both' as const };
    const add = (t: Element, keyframes: Keyframe[], o: KeyframeAnimationOptions): void => { anims.push(t.animate(keyframes, o)); };
    const hold = (n: Element, delay: number): void => n.querySelectorAll('.lc-rel-label').forEach(l =>
      add(l, [{ opacity: 0 }, { opacity: 0, offset: TIMING.move / (TIMING.move + TIMING.label) }, { opacity: 1 }], { duration: TIMING.move + TIMING.label, delay, fill: 'both' }));
    const l = svg.ownerDocument.createElementNS(NS, 'g');
    l.setAttribute('aria-hidden', 'true'); l.setAttribute('pointer-events', 'none');
    svg.querySelector('desc')?.after(l);
    layer = l;
    const fadeOut = (key: string): void => {
      const c = old.clones.get(key);
      if (!c) return;
      l.append(c);
      add(c, [{ opacity: 1 }, { opacity: 0 }], { duration: TIMING.ghost, fill: 'both' });
    };

    const nodes = new Map(nodesOf(f).map(n => [n.dataset.relId ?? '', n]));
    const np = transitionPlan([...old.nodes.keys()], [...nodes.keys()]);
    for (const id of np.stay) {
      const n = nodes.get(id)!, c = n.querySelector('.lc-rel-node')!, a = old.nodes.get(id)!;
      const x = Number(c.getAttribute('cx')), y = Number(c.getAttribute('cy')), r = Number(c.getAttribute('r'));
      if (a.x !== x || a.y !== y) add(n, [{ transform: `translate(${a.x - x}px,${a.y - y}px)` }, { transform: 'translate(0px,0px)' }], move);
      if (a.r !== r) add(c, [{ transform: `scale(${a.r / r})` }, { transform: 'scale(1)' }], move);
      hold(n, 0);
    }
    for (const id of np.enter) { const n = nodes.get(id)!; add(n, [{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], { duration: TIMING.move + TIMING.label, fill: 'both' }); hold(n, 0); }
    np.leave.forEach(id => fadeOut(`n:${id}`));

    const morph = !!win.CSS?.supports?.('d', 'path("M0 0L1 1")');
    const edges = new Map(edgesOf(f).map(e => [e.dataset.relKey ?? '', e]));
    const ep = transitionPlan([...old.edges.keys()], [...edges.keys()]);
    for (const key of ep.stay) {
      const e = edges.get(key)!, before = old.edges.get(key)!, paths = Array.from(e.querySelectorAll('path'));
      if (morph && paths.length === before.length) paths.forEach((p, i) => add(p, [{ d: `path("${before[i]}")` }, { d: `path("${p.getAttribute('d')}")` }], move));
      else { fadeOut(`e:${key}`); add(e, [{ opacity: 0 }, { opacity: 1 }], { duration: TIMING.move * .6, delay: TIMING.move * .4, fill: 'both' }); }
    }
    for (const key of ep.enter) add(edges.get(key)!, [{ opacity: 0 }, { opacity: 1 }], { duration: TIMING.move * .6, delay: TIMING.move * .4, fill: 'both' });
    ep.leave.forEach(key => fadeOut(`e:${key}`));
    void Promise.allSettled(anims.map(a => a.finished)).then(() => { if (myGen === gen) stop(); });
  }

  /** Once-only entrance: the lines draw from their source to their target (ownership, supply, industry), names stay put. */
  function enter(f: HTMLElement): void {
    const svg = f.querySelector('svg'), edges = edgesOf(f);
    if (!options.entrance || !svg || !edges.length || !full() || !f.getClientRects().length) return;
    const myGen = ++gen;
    const doc = svg.ownerDocument, vb = svg.viewBox.baseVal;
    const defs = doc.createElementNS(NS, 'defs');
    defs.setAttribute('class', 'lc-rel-defs');
    svg.querySelector('desc')?.after(defs);
    const plan = entrancePlan(edges.map(e => e.dataset.relKey?.split('|')[0] as Kind));
    edges.forEach((e, i) => {
      const line = e.querySelector('.lc-rel-line');
      if (!line) return;
      const mask = doc.createElementNS(NS, 'mask'), id = `${f.id}-m${i}`;
      mask.setAttribute('id', id); mask.setAttribute('maskUnits', 'userSpaceOnUse');
      mask.setAttribute('x', '0'); mask.setAttribute('y', '0'); mask.setAttribute('width', String(vb.width)); mask.setAttribute('height', String(vb.height));
      const p = doc.createElementNS(NS, 'path');
      for (const [k, v] of Object.entries({ d: line.getAttribute('d') ?? '', pathLength: '1', fill: 'none', stroke: '#fff', 'stroke-width': '12', 'stroke-dasharray': '1 1' })) p.setAttribute(k, v);
      mask.append(p); defs.append(mask);
      e.setAttribute('mask', `url(#${id})`);
      const a = p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: plan[i]!.duration, delay: plan[i]!.delay, easing: 'ease-out', fill: 'both' });
      a.pause();
      anims.push(a);
    });
    const play = (): void => { for (const a of anims) a.play(); void Promise.allSettled(anims.map(a => a.finished)).then(() => { if (myGen === gen) stop(); }); };
    if (win.IntersectionObserver) {
      io = new win.IntersectionObserver(seen => { if (seen.some(s => s.isIntersecting)) { io?.disconnect(); io = null; play(); } }, { threshold: 0.25 });
      io.observe(f);
    } else play();
  }

  /** Server-rendered markup that is already on screen has been seen whole: drawing it again would flash, so only off-screen figures get the entrance. */
  function begin(): void {
    hover = focus = pinned = null; shown = '';
    apply('focus');
    const f = fig(), r = f?.getBoundingClientRect();
    if (f) reserve(f);
    if (f && r && (r.bottom <= 0 || r.top >= win.innerHeight)) enter(f);
  }

  return {
    attach() { stop(); begin(); },
    show(html, how) {
      if (!html.startsWith(FIGURE)) { stop(); hover = focus = pinned = null; el.innerHTML = html; last = ''; return; }
      const f = fig(), a = el.ownerDocument.activeElement;
      if (how === 'update' && html === last) return;
      const focusedId = a && el.contains(a) ? a.closest<SVGGElement>('[data-rel-id]')?.dataset.relId ?? null : null;
      const old = how === 'update' && f && full() ? snapshot(f) : null;
      const keep = how === 'resize' ? pinned : null;
      stop();
      el.innerHTML = html; last = html;
      hover = focus = null; pinned = keep; shown = '';
      const g = fig();
      if (g) reserve(g);
      if (g && how === 'init') enter(g);
      if (g && old) glide(g, old);
      apply('focus');
      const id = wanted ?? focusedId;
      wanted = null;
      if (g && id) nodesOf(g).find(n => n.dataset.relId === id)?.focus({ preventScroll: true });
    },
    destroy() { stop(); for (const f of off) f(); },
  };
}
