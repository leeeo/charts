// Enhances the server-rendered page. The library never changes the address: this page does, from onCenter.
import { attachChart } from '../../dist/dom.js';
import { companyRelations, specFor, viewHtml } from './lib.mjs';

const data = await (await fetch('data.json')).json();
const $ = (id) => document.getElementById(id);
const read = () => {
  const q = new URLSearchParams(location.search), c = q.get('c');
  return { code: data.nodes.some((n) => n.code === c) ? c : '005930', hops: q.get('h') === '2' ? 2 : 1 };
};
const url = (code, hops) => `?c=${code}&h=${hops}`;
let state = read();

function show(next, push) {
  state = next;
  const view = companyRelations(data, state.code, state.hops);
  wide.update(specFor(view, 840));
  compact.update(specFor(view, 340, 340));
  $('tables').innerHTML = viewHtml(view);
  for (const a of document.querySelectorAll('[data-hops]')) {
    a.href = url(state.code, a.dataset.hops);
    a.toggleAttribute('aria-current', Number(a.dataset.hops) === state.hops);
    if (Number(a.dataset.hops) === state.hops) a.setAttribute('aria-current', 'true');
  }
  for (const a of document.querySelectorAll('[data-code]')) {
    a.href = url(a.dataset.code, state.hops);
    if (a.dataset.code === state.code) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  }
  $('status').textContent = `${view.nodes.find((n) => n.code === state.code).name} 중심, ${view.edges.length}개 관계`;
  if (push) history.pushState(null, '', url(state.code, state.hops));
}

const onCenter = ({ id }) => show({ code: id, hops: state.hops }, true);
const wide = attachChart($('wide'), { onCenter, entrance: true });
const compact = attachChart($('compact'), { onCenter, entrance: true });
document.addEventListener('click', (e) => {
  const a = e.target instanceof Element ? e.target.closest('[data-code], [data-hops]') : null;
  if (!a) return;
  e.preventDefault();
  show({ code: a.dataset.code ?? state.code, hops: a.dataset.hops ? Number(a.dataset.hops) : state.hops }, true);
});
addEventListener('popstate', () => show(read(), false));
if (location.search) show(read(), false);
