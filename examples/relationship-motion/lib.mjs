// Shared by build.mjs (Node, writes the static page) and app.js (browser): the same view and spec for both.
export const KIND_LABEL = { ownership: '지분', supply: '공급계약', industry: '동종 업종' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dartUrl = (receipt) => `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${receipt}`;
const money = (won) => won >= 1e12 ? `${(won / 1e12).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}조 원` : `${(won / 1e8).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}억 원`;

/** Same-industry links need an exactly equal OpenDART industry code; they imply no trade or ownership. */
function industryEdges(data) {
  const nodes = data.nodes.filter((n) => /^[0-9]{3,8}$/.test(n.industryCode ?? ''));
  const checked = data.collected.slice(0, 10);
  return nodes.flatMap((a, i) => nodes.slice(i + 1).filter((b) => b.industryCode === a.industryCode).map((b) => ({
    id: `industry:${a.code}:${b.code}`, kind: 'industry', source: a.code, target: b.code,
    label: `OpenDART 업종코드 ${a.industryCode}`, asOf: checked, evidence: [],
  })));
}

/** The centre company and everything within `hops` links of it (1 or 2). */
export function companyRelations(data, code, hops) {
  const edges = [...data.edges, ...industryEdges(data)];
  const depth = new Map([[code, 0]]);
  for (let hop = 1; hop <= hops; hop++) for (const e of edges) {
    if (depth.get(e.source) === hop - 1 && !depth.has(e.target)) depth.set(e.target, hop);
    if (depth.get(e.target) === hop - 1 && !depth.has(e.source)) depth.set(e.source, hop);
  }
  const shown = edges.filter((e) => depth.has(e.source) && depth.has(e.target))
    .sort((a, b) => Math.min(depth.get(a.source), depth.get(a.target)) - Math.min(depth.get(b.source), depth.get(b.target)));
  const byCode = new Map(data.nodes.map((n) => [n.code, n]));
  return { center: code, hops, nodes: [...depth.keys()].map((id) => byCode.get(id)), edges: shown, assetDate: data.assetDate,
    collected: data.collected, max: Math.max(...data.nodes.map((n) => n.assets ?? 0)) };
}

export function specFor(view, width, height) {
  const name = new Map(view.nodes.map((n) => [n.code, n.name]));
  return {
    type: 'relationship', interactive: true, title: `${name.get(view.center)} 관계 그래프`, width, ...(height ? { height } : {}),
    center: view.center, sizeLabel: `연결 자산총계 · ${view.assetDate}`, unit: { suffix: '원' }, sizeMax: view.max,
    table: 'none', legend: false,
    nodes: view.nodes.map((n) => ({ id: n.code, label: n.name, size: n.assets })),
    links: view.edges.map(({ source, target, kind, label }) => ({ source, target, kind, label })),
  };
}

/** Tables under the graph: the same facts as text, rebuilt from the same view whenever the centre changes. */
export function viewHtml(view) {
  const name = new Map(view.nodes.map((n) => [n.code, n.name]));
  const rows = view.edges.map((e) => `<tr><th scope="row"><span class="rel-kind rel-${e.kind}">${KIND_LABEL[e.kind]}</span>
    <strong>${esc(name.get(e.source))} ${e.kind === 'industry' ? '—' : '→'} ${esc(name.get(e.target))}</strong>
    <span class="field-hint">${esc(e.label)}</span></th><td><time datetime="${esc(e.asOf)}">${esc(e.asOf)}</time>
    ${e.evidence.length ? `<a href="${dartUrl(e.evidence[0].receipt)}" target="_blank" rel="noopener noreferrer">공시 ${e.evidence.length}건 (DART)</a>` : '<span class="field-hint">기업개황</span>'}</td></tr>`).join('');
  const assets = view.nodes.map((n) => `<tr><th scope="row">${esc(n.name)}</th><td>${n.assets ? money(n.assets) : '미확인'}</td></tr>`).join('');
  return `<p class="count" id="count">${view.edges.length}개 관계 · ${view.nodes.length}개 회사</p>
    ${view.edges.length ? `<div class="table-scroll"><table class="data-table"><caption class="sr-only">관계와 출처</caption>
    <thead><tr><th scope="col">관계</th><th scope="col">기준일 · 출처</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="field-hint">이 범위에서 확인한 관계가 없습니다.</p>'}
    <div class="table-scroll"><table class="data-table"><caption>회사 크기 <span class="field-hint">연결 자산총계 · ${esc(view.assetDate)}</span></caption>
    <thead><tr><th scope="col">회사</th><th scope="col">자산총계</th></tr></thead><tbody>${assets}</tbody></table></div>`;
}
