# Changelog

## Unreleased (proposal)
- New entries `./core-dom` (`attachChart(el, charts, options)`) and `./core-react-live` (`<LiveChart charts={charts} .../>`) take the
  renderer made by `createCharts([...])`. A page that only shows the relationship graph no longer ships all 48 chart types:
  `./dom` and `./react-live` reach the complete registry through `render.js`, which no bundler can drop. Output and
  behaviour are identical; existing imports and calls are unchanged (they now share `attachWith` / `LiveChartWith` with
  the new entries). Sha256 of all gallery specs at 340 and 840 px is the same as 0.10.0.

## 0.10.0
- New chart type `relationship`: one company in the centre with its ownership, supply-contract and same-industry links
  within two steps (README, "스펙"). It existed only on the local branch `feat/stock-relationships-20261208` and in the
  stock wiki's vendored 0.9.0 build; this release carries that branch's chart files (`src/charts/relationship.*`,
  its test) and nothing else of it.
- Opt-in motion for it, `interactive: true` in the spec. Without the field the output is the same string as before, and
  every other chart type renders byte-identical to 0.9.1 (sha256 of all 57 gallery specs at 340 and 840 px, 0 differences).
  - The server markup stays complete without JavaScript: every link and name plus a text detail of the centre's links.
    With the field it also carries `data-rel-*` hooks, `aria-pressed` company buttons (one tab stop per company, none per
    link), a 44 px hit circle per company, and the detail text; the SVG becomes `role="group"`. The value-box tooltip is
    hidden because the detail text says the same without covering neighbouring names.
  - Hover, focus or tap on a company (or a link) keeps its links strong and dims the rest by line weight and outline as
    well as opacity; dimmed marks keep at least 3:1 against the surface (measured 3.5 light, 4.7 dark). The detail names
    the links with their share or filing count as text in a polite live region (pointer hover alone does not announce).
  - Change of centre: pass the next spec to `update()`. Companies glide, links morph, newcomers and leavers fade, and the
    names come back once nothing moves (about 0.5 s; 0 frames with overlapping names in the checked matrix).
    `onCenter({ id, previous })` and a bubbling `lc-relationship-center` event report the reader's request; the library
    never changes the address, so the host can push history, redraw its own tables from the same request and render the
    next spec. Focus stays on the chosen company, also after the back button.
  - A quick double click or tap on a company no longer selects its name (`user-select: none` on the drawing only; the
    text detail stays selectable). Choosing a company never moves what is below: the detail box is as tall as the
    longest detail of any company (all of them are stacked invisibly in one grid cell by the browser binding), so
    the page does not jump. Measured over 124 company choices at 390 and 1440 px: worst shift 0 px (121 px before).
  - `prefers-reduced-motion: reduce` (or `motion: 'off'`) removes every movement; emphasis and text are identical.
  - `entrance: true` (off by default, decoration only): the links draw once, ownership then supply then industry, in about
    0.8 s the first time the figure scrolls into view. Names and layout are not touched.
  - No runtime dependency, no inline script or style, no `eval` (works under `script-src 'self'; style-src 'self'`).
- API: `mountChart(el, spec, { motion?, entrance?, onCenter? })` (`./dom`), new `attachChart(el, options)` for markup rendered
  on the server (no redraw, so nothing moves on hydration), `createCharts(...).mountChart(el, spec, options)`, and the
  client component `LiveChart` at `leeeo-charts/react-live`. Its `keep` prop carries the picture across a remount (the
  Next.js App Router remounts a page when a route parameter changes), so the next company's graph glides from the previous
  one instead of being swapped, and focus stays on the chosen company.
- Size (esbuild 0.25 minify, per file): render side +3.2 KB (1.5 KB gzip), browser binding 9.2 KB (3.7 KB gzip, `./dom` only,
  of which about 1 KB is the optional entrance), React wrapper 1.3 KB (0.7 KB gzip), CSS +1.9 KB (+0.55 KB gzip). The `.` bundle
  grows from 274.3 KB to 282.5 KB raw (100.3 to 103.5 KB gzip), `./dom` from 274.6 KB to 293.0 KB (100.4 to 107.5 KB gzip); most
  of that is the relationship chart itself.
- Gallery: one `relationship-live` example. Prototype page: `examples/relationship-motion/` (with its browser check).

## 0.9.1
- Show a solid 3 CSS px keyboard focus ring on SVG data marks with hit shapes, without adding tab stops or changing
  pointer hover behaviour.
- Make map attribution at least 12 CSS px by default. Hosts can style these defaults with `--chart-focus-color`,
  `--chart-focus-width`, `--chart-source-color`, and `--chart-source-size`. Chart specs and rendered markup are unchanged.
- Clarify the internal registry and public source-install paths; fix runnable quickstarts and add package discovery
  metadata.

## 0.9.0
- Sankey: opt-in stage layout, `layout: "stages"`. The default layout is untouched: a spec without `layout` renders
  byte-identical to 0.8.2, and the new node fields are ignored there.
  - `stages: [{ id, label, note?, column? }]` are fixed columns left to right, each with a header. Every node names its `stage`;
    `lane: "main"` (one per stage) puts it at the end of its column on one straight, top-aligned lane, and the other
    nodes (`lane: "side"`, the default) drop below the lane inside the same column, in spec order with one gap.
  - Labels sit outside the bands and never meet: the header, the value and an optional `note` (a margin, say) above
    each lane node, a side node's name and value beside it, or under it when the column is narrow or a band leaves its
    far edge. A node whose label equals its stage label is not named twice; a different name (a loss) is shown under
    the header. A stage without a lane node keeps its header and shows the stage `note`.
  - A link joins two lane nodes of different stages, or a lane node and a side node of the same or a later stage; other
    links are rejected with their path. A band is drawn from the earlier position to the later one whatever the link
    direction, so a shortfall node that "feeds" a cost in the data still reads left to right.
  - Under 520px the same structure runs top to bottom (stage headers and lane values in a left gutter, side nodes to
    the right with one text row each), so a phone never scrolls sideways. The canvas height follows the content;
    `height`, `align`, `relax` and `order` are not used by this layout.
  - Tones, the cost hatch, the computed `*`, value boxes, keyboard focus and the description are the same as before.
  - Long margin notes wrap instead of losing their percentage on phones. A side label next to a returning band uses
    the available right gutter before falling back, so it stays outside the main profit band.
  - Adjacent steps may share a `column`; the last step names its heading. Pretax and net income can therefore stay
    as exact accounting steps inside one net-income column, without invented pairwise allocations. Shared columns
    switch to top-to-bottom below 800px so their internal steps have room for readable values.
- Release checks: assert the vendored site chrome VERSION header exists before matching it, so the full strict
  typecheck also verifies the existing package-stamp test without an undefined header.

## 0.8.2
- Site only. The library is unchanged: `dist/` is the same as 0.8.1 apart from the version in `package.json`.
- charts.leeeo.app: every gallery card's spec JSON and each usage snippet under "시작하기" has a 복사 (copy) button.
  It copies exactly the text shown (Clipboard API, falling back to a hidden textarea + `execCommand('copy')`, focus
  returns to the button), says "복사했어요" in a polite live region for 1.5 s, is a real `<button>` (44px tall,
  focus ring) and is wired from `assets/copy.js` with no inline script or style, so the site CSP is unchanged.
- Release rule written down in `RELEASE.md`: every enhancement is a version bump + CHANGELOG + private registry
  publish (+ public npm once the npm org exists) + a Naver blog draft.

## 0.8.1
- Phone widths (a 360-430px screen leaves 270-340px for a chart). Rendered 430px wide or wider, output is byte-identical to 0.8.0
  for every gallery example except histogram and marimekko (below).
- Sankey: a middle-column label takes the first spot that meets no bar and no other label: above the bar, below it,
  beside it at the bar's middle, then beside it slid along the bar in 6px steps (the one with the least overlap if
  every spot meets something); a label slid past its bar's ends gets a leader line. In 0.8.0 the choice only looked at bars in the same column, so on a 390px screen
  "판매관리비 270억" sat on "매출원가 580억" and "매출총이익*" on the next column's bar. Four- and five-column flows
  stay whole on the screen (no horizontal scroll), so the end of the flow (net income) is never hidden off-screen.
- Bar: vertical end labels and stack totals need the label width (+6% for bold) plus 4px of room per bar or column;
  otherwise they are left out and the value boxes and table carry them. 17 stacked days on a phone no longer print
  "1명1명1명" as one word, and grouped bars no longer print "180건210건".
- Box: a group name wider than its slot wraps onto two lines ("상상플" / "레이") instead of "상상…".
- Calendar: weekday labels step to every second row when a row is less than 14px tall (12px rows stacked the seven
  letters into one touching column).
- Histogram: the plot top is 16px (was 10) so the tallest bin's count sits above the bar instead of on it.
  Marimekko: the plot top is 8px (was 6) so the 100% tick is not cut at the top. Both change desktop output too.

## 0.8.0
- Every chart type follows the 0.7.0 sankey readability rules: labels beside the marks where they collide (name +
  bold value tinted by its colour, mixed with ink for contrast), wrapping instead of truncating to one or two letters,
  collision handling with leader lines, and a CSS-only hover/focus highlight (the pointed mark, series, group, branch
  or links stay while the rest fade; labels step back while a value box is open). Keyboard focus behaves the same.
- Core types and pie: series name + bold last value at the end of line/area/sparkline/multiples; bar values at the bar
  end, inside stacked segments and the stack total; donut/pie name + value · share beside the slices with leader lines
  (share inside when narrow); hovering a donut slice swaps the centre to that slice. New option
  `valueLabels: 'auto' | 'none'` (default auto, shown only where they fit). Category labels wrap to two lines;
  horizontal bar rows grow to 36px when a label wraps. Donut/pie shares use one decimal (63.4%, was 63.37%).
- Comparison, distribution and time types: gauge writes target and attainment under the caption; funnel, bullet, box,
  histogram, pareto, waterfall, lollipop and dumbbell carry values beside the marks; stream, parallel, bubble and
  timeline name their layers, lines, bubbles and bars in-chart; heatmap row + column crosshair; radar dots above every
  outline. New option `pointLabels` for scatter/bubble (default on for bubble). Gauge with a target is 16px taller,
  segmented 73px (was 70), funnel value column 30% with a 3px minimum bar.
- Hierarchy, network, finance and map: treemap group header strips and name + value · share in cells; sunburst names
  along the arc with outside labels for short arcs; tree and marketmap names wrap; network/chord labels carry the bold
  total; map `showValues` draws a bold value line, nudges colliding labels and places the largest values first;
  candlestick, ohlc, price and valuation get a per-day crosshair and a last-value tag (rise/fall colour, kept off the
  marks); surprise labels fall back to two lines; skyline draws a seamless silhouette with a peak marker.
- Sankey: a trailing `*` no longer counts as a letter when a middle-column name splits.
- Value boxes bold the value; the donut centre no longer uses an inline style; stylesheets are LF on every checkout
  (`.gitattributes`), so the published `dist/chart.css` no longer mixes line endings.

## 0.7.0
- Sankey readability. **Behaviour change:** nodes inside a column are reordered when that strictly reduces how much
  bands cover each other (`order: "auto"`, the new default). A layout that is already crossing-free renders in spec
  order, unchanged; `order: "input"` always keeps the spec order.
- Sankey labels move outside the bands: first column left of the bar, last column right of it (the plot is inset by
  the widest label, capped at 28% of the width), middle columns above or below the bar, beside it only when there is
  no room. Two lines: the name, then the value in bold tinted by the node's meaning (`.lc-node-val`, colour mixed
  with ink for contrast). Side labels are pushed apart vertically with a leader line (`.lc-sk-lead`); narrow middle
  columns wrap names onto up to three lines instead of cutting them to one letter.
- Sankey hover / keyboard focus: the hovered band stays and the rest fade; a hovered node keeps its own bands (bands
  carry `data-s` / `data-t`; node rules cover the first 40 nodes). Labels fade while a tooltip is open.
- Gallery income example rewritten as a standard income flow (revenue -> gross profit / cost of sales -> operating
  income / SG&A -> net income / tax), whole numbers.

## 0.6.0
- Palette v2. Series colours are blue-first and orange-second, then teal, rose, violet, green, ochre, slate
  (light `#3c4dba #dd5f1d #2b93a1 #943351 #4e2175 #275e08 #92865a #647587`, dark `#72aaf2 #feab73 #5cecf0 #df5e7a
  #9966ce #bcf7bc #fedb62 #8193b3`). Lightness is staggered so every pair stays apart under protan/deutan/tritan
  simulation (min OKLab distance x100: 5.6 light / 9.3 dark, was 2.3 / 2.8); contrast is at least 3.3:1 on light and
  3.5:1 on dark surfaces.
- **Behaviour change:** series 1 no longer reads the host `--accent`. Hosts set `--chart-1` .. `--chart-8` (or
  `--lc-s1` .. `--lc-s8`) to replace a colour.
- Semantic tones get real values: revenue = series 1 blue, profit = series 3 teal, cost = series 2 orange (still
  hatched), neutral = series 8 slate.
- Lighter large fills: sankey bands use `--lc-band-opacity` (0.22 light / 0.3 dark, was 0.32), areas use
  `--lc-area-opacity` (0.14 / 0.18, was 0.18). Tokens only; no style attributes.
- Up/down colours keep their 0.5 values (`--lc-up-base` / `--lc-down-base`), independent of the series palette.
- Stock indicator lines (ma / overlays) skip blue and rose so they never read as down/up; the first two stay
  orange then gold-ochre.
- Multiples quality subtitle (`lc-psub-q`) is ink and semibold instead of series 2, so it keeps 4.5:1 text contrast.

## 0.5.0
- Slim entry points: `@leeeo/charts/core` (`createCharts([...plugins])` -> `renderChart` / `validateSpec` / `mountChart`)
  with the core six types, plus one module per chart type at `@leeeo/charts/charts/<type>` (exports `plugin`). Output
  is byte-identical to the full entry for the same spec; unregistered types fail validation at `type`. Example:
  sankey + combo bundle 15.9 KB gzip vs 85.4 KB for the full set (esbuild 0.25 minify). `.`, `./dom`, `./react`
  and `./styles.css` are unchanged.
- sankey: optional `tone` on nodes and links (`revenue`, `profit`, `cost`, `neutral`) drawn with the semantic tokens
  `--lc-tone-revenue` / `-profit` / `-cost` / `-neutral` (for now aliases of series colours 3 / 6 / 7 / 8; hosts may set
  `--chart-revenue` / `--chart-profit` / `--chart-cost` / `--chart-neutral`). Cost marks are hatched and the legend
  names each tone, so the meaning does not rely on colour alone. `computed: true` adds `*` to the node label and a
  legend note (`computedNote`). `align: "justify"` puts end nodes in the last column; `relax: true` moves nodes
  towards their bands to reduce crossings while keeping the input order inside each column. No style attributes are
  added (tones are classes, the hatch is an SVG pattern). Specs without these fields render as before, except that
  node labels now have a surface-coloured outline for legibility over bands.
- Gallery: income-flow sankey example (made-up data). `site/shots.mjs` scrolls lazily drawn cards into view before
  the focus capture.

## 0.4.0
- Stock chart set: `price` (close line/area with a volume pane on the same x axis), `ohlc` (OHLC bars), `combo` (grouped bars + lines, optional right axis that requires both axis titles), `surprise` (actual vs estimate, missing estimate written "미확인"), `range52` (52-week range bar), `valuation` (PER/PBR band from EPS/BPS × multiples) and `marketmap` (market-cap treemap coloured by change in steps, ▲/▼ text and a ranged legend). 47 chart types in total.
- candlestick: `volume` pane, `overlays` (SMA / EMA / Bollinger computed from the closes), `convention`. Existing specs render the same marks; `ma` lines keep their first two colours (a third/fourth `ma` now uses gold/teal instead of blue/purple so no indicator uses the up/down hues).
- Up/down colours are theme tokens: `--lc-up` / `--lc-down` (host overrides `--chart-up` / `--chart-down`), Korean convention by default; `convention: "global"` or `data-chart-convention="global"` on an ancestor switches to up green / down red. Candle colours now read these tokens (same default values).
- No inline `style` attributes in the new types (CSP `style-src-attr` can stay strict unless a `color` override is used).
- Gallery: stock chart examples with made-up data, labelled as examples.

## 0.3.0
- New chart types (Phase B): lollipop, dumbbell, waterfall, pareto, marimekko, radar, parallel, ridgeline, beeswarm, candlestick, timeline, skyline, sunburst, tree, network, chord, map (Korea 17 provinces).
- 40 chart types in total; every reference type is covered.
- `map` boundary data: 통계청 SGIS via vuski/admdongkor (CC BY 4.0), simplified; the attribution line is printed under every map (see NOTICE.md).
- Value boxes (`kit.tip`) wrap long text (up to 3 lines) and never leave the viewBox (shipped in 0.2.0).

## 0.2.0
- New chart types (Phase A): waffle, segmented, funnel, gauge, bullet, slope, bump, stream, scatter, bubble, box, histogram, heatmap, calendar, treemap, sankey, pie.
- bar: `percent` (100% stacked, requires `stacked`) and diverging stacks (negative values stack below zero).
- Internals: shared kit (`src/kit.ts`, `src/check.ts`, `src/cartesian.ts`, `src/radial.ts`) and a chart-type plugin registry (`src/charts/`). Core output for existing specs is unchanged.
- Stylesheet now includes per-type rules (`src/charts/*.css` concatenated into `dist/chart.css`).
- License: MIT (was UNLICENSED). No code change.
- Install guide moved to `docs/INSTALL.md` (bundle file or `dist/` copy).
- Intro site (https://charts.leeeo.app): search indexing allowed, canonical link, `sitemap.xml`.

## 0.1.0
- Initial release: spec validation, SVG renderer (line, area, bar, donut, sparkline, small multiples), DOM mount, React adapter, CSS tokens.
