// Writes index.html: the static, server-rendered state (no JavaScript needed to read it). app.js then enhances it.
//   npm run build && node examples/relationship-motion/build.mjs && node examples/relationship-motion/serve.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { renderChart } from '../../dist/index.js';
import { KIND_LABEL, companyRelations, esc, specFor, viewHtml } from './lib.mjs';

const here = (name) => new URL(name, import.meta.url);
const data = JSON.parse(readFileSync(here('data.json'), 'utf8'));
const view = companyRelations(data, '005930', 1);
const company = data.nodes.map((n) => `<a class="tag" href="?c=${n.code}&amp;h=1" data-code="${n.code}"${n.code === view.center ? ' aria-current="true"' : ''}>${esc(n.name)}</a>`).join('');
writeFileSync(here('index.html'), `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><title>공시로 보는 회사 관계 · 움직임 시제품</title>
<link rel="stylesheet" href="../../dist/chart.css"><link rel="stylesheet" href="page.css">
<script type="module" src="app.js"></script></head><body>
<section class="page-lead"><p>회사 페이지의 개요와 시세가 있는 자리입니다. 시제품은 관계 영역이 처음에는 화면 아래에 있는 실제 배치를 따릅니다. 아래로 내리면 관계 그래프가 나타납니다.</p></section>
<main class="panel relations-panel" id="relations" aria-labelledby="relations-title">
<h1 id="relations-title">공시로 보는 회사 관계</h1>
<p class="field-hint">시제품입니다. 8개 회사(2026-12-24 확인)만 다룹니다. 지분·공급계약은 DART 공시, 동종 업종은 OpenDART 업종코드가 같을 때만 연결합니다.</p>
<div class="relations-controls" role="group" aria-label="탐색 범위"><a class="tag" href="?c=005930&amp;h=1" data-hops="1" aria-current="true">1단계 · 직접 연결</a><a class="tag" href="?c=005930&amp;h=2" data-hops="2">2단계 · 한 번 더</a></div>
<div class="relations-controls" role="group" aria-label="회사 고르기">${company}</div>
<div class="relations-legend field-hint" aria-label="선 모양 안내">${Object.entries(KIND_LABEL).map(([k, v]) => `<span class="rel-${k}">${v}</span>`).join('')}</div>
<div class="relations-wide" id="wide">${renderChart(specFor(view, 840))}</div>
<div class="relations-compact" id="compact">${renderChart(specFor(view, 340, 340))}</div>
<p class="field-hint">원 크기: ${data.assetDate} 연결 자산총계(시가총액 아님). 자산을 확인하지 못한 회사는 점선 원으로 표시합니다.</p>
<div id="tables">${viewHtml(view)}</div>
<p class="sr-only" id="status" aria-live="polite"></p>
</main></body></html>
`);
console.log('wrote examples/relationship-motion/index.html');
