import { axisLabel, formatClock, formatMeasure, stacksTokens } from "./display.mjs";
import { WORDS } from "./words.mjs";
import { tablesCss, tablesHtml, tablesScript } from "./page-tables.mjs";
import { catalogCss, catalogHtml, catalogScript } from "./page-catalog.mjs";

export function pageHtml() {
  return `<!doctype html>
<html lang="zh">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>统计</title>
<style>
  :root {
    color-scheme: light;
    --bg: #f6f7f9;
    --card: #ffffff;
    --raise: #ffffff;
    --ink: #111827;
    --ink-2: #4b5563;
    --muted: #9099a8;
    --line: #eceef2;
    --line-2: #e2e5ea;
    --hover: #f2f4f7;
    --accent: #3370ff;
    --accent-ink: #ffffff;
    --accent-soft: #eef3ff;
    --bad: #f0645a;
    --good: #22a06b;
    --shadow-sm: 0 1px 2px rgba(17, 24, 39, .04);
    --shadow-lg: 0 12px 40px rgba(17, 24, 39, .12), 0 2px 6px rgba(17, 24, 39, .06);
    --scrim: rgba(17, 24, 39, .18);
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", sans-serif;
    font-size: 13px;
    -webkit-font-smoothing: antialiased;
  }
  html[data-theme="dark"] {
    color-scheme: dark;
    --bg: #0f1115;
    --card: #171a20;
    --raise: #1d2128;
    --ink: #eef0f3;
    --ink-2: #b3b9c4;
    --muted: #7d8594;
    --line: #23272f;
    --line-2: #2d323c;
    --hover: #22262e;
    --accent: #5b8cff;
    --accent-soft: #1c2742;
    --shadow-sm: none;
    --shadow-lg: 0 16px 48px rgba(0, 0, 0, .5);
    --scrim: rgba(0, 0, 0, .45);
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body { margin: 0; background: var(--bg); color: var(--ink); line-height: 1.45; }
  button, input, select { font: inherit; color: inherit; }
  button { border: 0; background: none; padding: 0; margin: 0; cursor: pointer; text-align: inherit; }
  button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; flex: none; }
  .num { font-variant-numeric: tabular-nums; }

  .app { min-height: 100%; display: flex; flex-direction: column; }
  .bar1 { display: flex; align-items: flex-end; gap: 4px; padding: 14px 28px 0; border-bottom: 1px solid var(--line); background: var(--bg); position: sticky; top: 0; z-index: 3; }
  .tabs { display: flex; gap: 22px; overflow-x: auto; scrollbar-width: none; min-width: 0; }
  .tabs::-webkit-scrollbar { display: none; }
  .tab { position: relative; padding: 10px 0 12px; white-space: nowrap; color: var(--muted); font-weight: 500; font-size: 14px; }
  .tab:hover { color: var(--ink); }
  .tab.on { color: var(--ink); font-weight: 600; }
  .tab.on::after { content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; border-radius: 2px; background: var(--ink); }
  .tab-input { margin: 6px 0 8px; width: 140px; padding: 4px 8px; border: 1px solid var(--accent); border-radius: 6px; background: var(--card); font-size: 14px; font-weight: 600; }
  .add-board { margin: 0 0 8px 10px; width: 26px; height: 26px; border-radius: 7px; display: grid; place-items: center; color: var(--muted); }
  .add-board:hover { background: var(--hover); color: var(--ink); }

  .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 14px 28px 4px; position: relative; }
  .seg { display: inline-flex; padding: 2px; border-radius: 8px; background: var(--hover); }
  .seg button { padding: 4px 11px; border-radius: 6px; color: var(--ink-2); white-space: nowrap; font-weight: 500; }
  .seg button.on { background: var(--card); color: var(--ink); box-shadow: 0 1px 2px rgba(17,24,39,.08), 0 0 0 .5px rgba(17,24,39,.06); }
  .gfilter { display: inline-flex; align-items: center; gap: 6px; height: 30px; max-width: 280px; padding: 0 8px 0 10px; border: 1px solid var(--line-2); border-radius: 8px; background: var(--card); color: var(--ink); white-space: nowrap; transition: background .12s, border-color .12s; }
  .gfilter:hover { background: var(--hover); }
  .gfilter .k { color: var(--muted); }
  .gfilter .v { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
  .gfilter > svg { width: 12px; height: 12px; color: var(--muted); }
  .gfilter.open { border-color: var(--accent); }
  .gfilter.on { border-color: transparent; background: var(--accent-soft); color: var(--accent); padding-right: 4px; }
  .gfilter.on .k { color: inherit; opacity: .75; }
  .gfilter.missing { background: rgba(240, 100, 90, .1); color: var(--bad); }
  .gfilter .x { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; }
  .gfilter .x:hover { background: rgba(51, 112, 255, .16); }
  .gfilter.missing .x:hover { background: rgba(240, 100, 90, .16); }
  .gfilter .x svg { width: 11px; height: 11px; }
  .grow { flex: 1; }
  .sync { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: 12px; white-space: nowrap; margin-right: 4px; }
  .sync i { width: 6px; height: 6px; border-radius: 99px; background: var(--good); }
  .sync.saving i { background: var(--accent); }
  .sync.error i { background: var(--bad); }
  .btn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; font-weight: 500; white-space: nowrap; }
  .btn.primary { background: var(--accent); color: var(--accent-ink); }
  .btn.primary:hover { filter: brightness(1.06); }
  .btn.plain { border: 1px solid var(--line-2); background: var(--card); }
  .btn.plain:hover { background: var(--hover); }
  .btn.icon { width: 30px; padding: 0; justify-content: center; }
  .btn.danger { color: var(--bad); }

  .menu { position: absolute; right: 28px; top: 50px; min-width: 176px; padding: 5px; border-radius: 10px; background: var(--raise); box-shadow: var(--shadow-lg); border: 1px solid var(--line); z-index: 6; }
  .menu[hidden] { display: none; }
  .menu button { display: flex; width: 100%; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 6px; white-space: nowrap; }
  .menu button:hover { background: var(--hover); }
  .menu .sep { height: 1px; background: var(--line); margin: 4px 2px; }
  .menu .danger { color: var(--bad); }
  .menu .danger.armed { background: var(--bad); color: white; }

  .canvas { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); grid-auto-rows: 56px; gap: 16px; padding: 12px 28px 20px; }
  .widget { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 16px 18px; background: var(--card); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow-sm); transition: box-shadow .15s, border-color .15s; }
  .widget:hover { border-color: var(--line-2); }
  .widget.dragging { box-shadow: var(--shadow-lg); z-index: 2; opacity: .96; }
  .head { display: flex; align-items: center; gap: 8px; min-height: 22px; margin-bottom: 10px; cursor: grab; user-select: none; }
  .widget.dragging .head { cursor: grabbing; }
  .head h3 { flex: 1; min-width: 0; margin: 0; font-size: 13px; font-weight: 600; color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tools { display: flex; gap: 2px; opacity: 0; transition: opacity .12s; }
  .widget:hover .tools, .widget:focus-within .tools { opacity: 1; }
  .tools button { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 6px; color: var(--muted); }
  .tools button:hover { background: var(--hover); color: var(--ink); }
  .tools button.del:hover { color: var(--bad); }
  .tools svg { width: 14px; height: 14px; }
  .body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .note { display: flex; gap: 5px; align-items: flex-start; margin: 8px 0 0; color: var(--muted); font-size: 11.5px; line-height: 1.4; }
  .note svg { width: 13px; height: 13px; margin-top: 1px; }
  .head:has(.tip) h3 { flex: 0 1 auto; }
  .head .tip { display: grid; place-items: center; flex: none; width: 22px; height: 22px; margin-left: -6px; border-radius: 6px; color: var(--muted); cursor: help; }
  .head .tip:hover, .head .tip:focus-visible { background: var(--hover); color: var(--ink-2); }
  .tipbox { position: fixed; z-index: 11; max-width: 260px; padding: 8px 11px; border: 1px solid var(--line); border-radius: 8px; background: var(--raise); box-shadow: var(--shadow-lg); color: var(--ink-2); font-size: 12px; line-height: 1.55; pointer-events: none; }
  .head .tip svg { width: 13px; height: 13px; }
  .head .tip + .tools { margin-left: auto; }
  .resize { position: absolute; right: 3px; bottom: 3px; width: 16px; height: 16px; cursor: nwse-resize; opacity: 0; }
  .widget:hover .resize { opacity: 1; }
  .resize::before { content: ""; position: absolute; right: 4px; bottom: 4px; width: 6px; height: 6px; border-right: 1.5px solid var(--muted); border-bottom: 1.5px solid var(--muted); border-bottom-right-radius: 2px; }

  .metric-btn { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; margin-top: auto; }
  .metric { font-size: 34px; line-height: 1.05; font-weight: 650; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
  .metric.muted { color: var(--muted); }
  .caption { color: var(--muted); font-size: 12px; }

  .chart { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .plot { position: relative; flex: 1; min-height: 40px; }
  .gridline { position: absolute; left: 0; right: 0; height: 0; border-top: 1px dashed var(--line); }
  .gridline.base { border-top: 1px solid var(--line-2); }
  .cols { position: absolute; inset: 0; display: flex; align-items: stretch; gap: 8px; }
  .col { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; border-radius: 6px; }
  .col:hover { background: var(--hover); }
  .col .v { font-size: 11px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
  .col .b { width: min(32px, 64%); border-radius: 5px 5px 2px 2px; background: var(--accent); }
  .col .b.bad { background: var(--bad); }
  .col .bars { flex: 1; width: 100%; min-height: 0; display: flex; align-items: flex-end; justify-content: center; gap: 3px; }
  .col .bars button { flex: 1; max-width: 22px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 3px; border-radius: 4px; }
  .col .bars button i { display: block; width: 100%; max-width: 16px; border-radius: 4px 4px 2px 2px; }
  .col .bars .v { font-size: 10px; white-space: nowrap; }
  .col .stack { width: min(32px, 64%); display: flex; flex-direction: column-reverse; border-radius: 5px 5px 2px 2px; overflow: hidden; }
  .col .stack button { display: block; width: 100%; flex: none; }
  .col .stack button:hover { filter: brightness(1.1); }
  .series-legend .soft { color: var(--muted); }
  .xaxis { display: flex; gap: 8px; padding-top: 6px; }
  .xaxis span { flex: 1; min-width: 0; text-align: center; color: var(--muted); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .xaxis.even { gap: 0; }
  .xaxis.even span { padding: 0 4px; }
  .nodata { position: absolute; inset: 0 0 18px; display: grid; place-items: center; color: var(--muted); font-size: 12px; pointer-events: none; }
  .nodata span { padding: 3px 10px; border-radius: 99px; background: var(--card); }
  svg.lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  svg.lines polyline { stroke-width: 2; vector-effect: non-scaling-stroke; }
  /* Reaches below the plot, so a dot sitting on the bottom line is covered as a whole. */
  .hits { position: absolute; inset: 0 0 -5px; display: flex; }
  .hits button { flex: 1; }
  .hits button:hover { background: linear-gradient(transparent, var(--hover)); }
  .pt { position: absolute; width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; border-radius: 50%; border: 2px solid; background: var(--card); transition: transform .12s; }
  .pt:hover { transform: scale(1.5); }
  .pt.bad { border-color: var(--bad); }
  /* The dots of a single line only mark it; the areas under them take the click and show the note. */
  i.pt { pointer-events: none; }
  .lv { position: absolute; transform: translate(-50%, -130%); font-size: 11px; color: var(--ink-2); font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; }
  .lv.bad { color: var(--bad); }
  .series-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-bottom: 8px; font-size: 12px; color: var(--ink-2); }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 3px; margin-right: 6px; vertical-align: 0; }

  .donut-wrap { flex: 1; min-height: 0; display: flex; align-items: center; gap: 20px; }
  .donut { position: relative; flex: none; width: min(140px, 42%); aspect-ratio: 1; border-radius: 50%; }
  .hole { position: absolute; inset: 22%; border-radius: 50%; background: var(--card); display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .hole b { font-size: 18px; font-variant-numeric: tabular-nums; }
  .hole span { font-size: 11px; color: var(--muted); }
  .legend { flex: 1; min-width: 0; max-height: 100%; overflow: auto; display: flex; flex-direction: column; }
  .legend button { display: flex; align-items: center; gap: 8px; padding: 5px 6px; border-radius: 6px; }
  .legend button:hover { background: var(--hover); }
  .legend .lbl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .legend .pct { color: var(--muted); font-variant-numeric: tabular-nums; }
  .legend b { font-weight: 600; font-variant-numeric: tabular-nums; min-width: 32px; text-align: right; }

  .table { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow-x: auto; overflow-y: hidden; }
  .thead, .trow { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 0 8px; }
  .thead { flex: none; height: 28px; color: var(--muted); font-size: 12px; border-bottom: 1px solid var(--line); }
  .thead > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .thead .val, .trow .val { text-align: right; white-space: nowrap; }
  .trow .val { border: 0; background: transparent; padding: 0; font: inherit; color: inherit; cursor: pointer; }
  .tbody { flex: 1; min-height: 0; overflow: auto; }
  .trow { position: relative; width: 100%; height: 34px; border-radius: 6px; }
  .trow:hover { background: var(--hover); }
  .trow .rank { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
  .trow .lbl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 0; background: transparent; padding: 0; font: inherit; color: inherit; text-align: left; cursor: pointer; }
  .trow .val { font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
  .trow > span, .trow > button { position: relative; z-index: 1; }
  .trow .fill { position: absolute; left: 0; top: 3px; bottom: 3px; border-radius: 6px; background: var(--accent); opacity: .09; }
  .list { flex: 1; min-height: 0; display: flex; flex-direction: column; container-type: inline-size; }
  .lscroll { flex: 1; min-height: 0; overflow: auto; }
  .lhead, .lrow { display: grid; align-items: center; gap: 12px; padding: 0 8px 0 0; width: max-content; min-width: 100%; }
  .lhead > :first-child, .lrow > :first-child { padding-left: 8px; }
  .lhead { height: 28px; color: var(--muted); font-size: 12px; border-bottom: 1px solid var(--line); position: sticky; top: 0; background: var(--card); z-index: 3; }
  .lhead > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lhead .num, .lrow .num { text-align: right; }
  .lhead .sorter { display: inline-flex; align-items: center; gap: 3px; min-width: 0; cursor: pointer; user-select: none; }
  .lhead .sorter.num { justify-content: flex-end; }
  .lhead .sorter b { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: inherit; }
  .lhead .sorter svg { width: 12px; height: 12px; flex: none; opacity: 0; transition: opacity .12s; }
  .lhead .sorter:hover { color: var(--ink-2); }
  .lhead .sorter:hover svg { opacity: .7; }
  .lhead .sorter.on { color: var(--ink); font-weight: 600; }
  .lhead .sorter.on svg { opacity: 1; color: var(--accent); }
  .lbody { min-height: 0; }
  .lrow { height: 38px; border-radius: 6px; }
  .lrow:hover { background: var(--hover); }
  .lrow > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lrow .name { font-weight: 500; }
  .lrow .name i { display: inline-block; width: 6px; height: 6px; margin: 0 6px 1px 0; border-radius: 99px; background: var(--bad); }
  .lrow .soft, .lrow time { color: var(--ink-2); font-variant-numeric: tabular-nums; }
  .lrow time { color: var(--muted); font-size: 12px; }
  .badge { display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 8px; border-radius: 99px; font-size: 11.5px; font-weight: 500; background: var(--hover); color: var(--ink-2); vertical-align: middle; }
  .badge i { width: 6px; height: 6px; border-radius: 99px; background: currentColor; }
  .badge.run { background: var(--accent-soft); color: var(--accent); }
  .badge.ok { background: rgba(34, 160, 107, .12); color: var(--good); }
  .badge.bad { background: rgba(240, 100, 90, .13); color: var(--bad); }
  .badge.wait { background: rgba(230, 150, 20, .14); color: #c27c00; }
  .badge.none { background: transparent; color: var(--muted); padding: 0; }
  .lrow .run-cell { display: flex; align-items: center; gap: 8px; }
  .pager { display: flex; align-items: center; gap: 4px; padding-top: 8px; margin-top: 4px; border-top: 1px solid var(--line); color: var(--muted); font-size: 12px; }
  .pager button { width: 26px; height: 26px; display: grid; place-items: center; border-radius: 6px; color: var(--ink-2); }
  .pager button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
  .pager button:disabled { opacity: .35; cursor: default; }
  .pager b { color: var(--ink-2); font-weight: 500; }
  .pager .psize { display: flex; align-items: center; gap: 4px; margin-right: 10px; }
  .pager select { height: 24px; padding: 0 4px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--card); color: var(--ink-2); font: inherit; cursor: pointer; }
  .blank { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--muted); font-size: 12px; }
  .blank svg { width: 22px; height: 22px; opacity: .6; }

  .empty-board { grid-column: 1 / -1; grid-row: span 6; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; border: 1.5px dashed var(--line-2); border-radius: 14px; color: var(--muted); }
  .empty-board h2 { margin: 0; font-size: 16px; color: var(--ink); font-weight: 600; }
  .empty-board p { margin: 0; }
  .gfilter:empty { display: none; }
  .loading { grid-column: 1 / -1; grid-row: span 6; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--muted); }
  .loading strong { font-size: 15px; font-weight: 600; color: var(--ink); }

  .scrim { position: fixed; inset: 0; background: var(--scrim); z-index: 8; opacity: 0; pointer-events: none; transition: opacity .18s; }
  .scrim.on { opacity: 1; pointer-events: auto; }
  .panel { position: fixed; top: 0; right: 0; bottom: 0; width: min(420px, 92vw); background: var(--raise); box-shadow: var(--shadow-lg); z-index: 9; display: flex; flex-direction: column; transform: translateX(104%); transition: transform .22s cubic-bezier(.2,.8,.2,1); }
  .panel:not(.on) { visibility: hidden; transition: transform .22s, visibility 0s .22s; }
  .panel.on { transform: none; }
  .panel-head { display: flex; align-items: center; gap: 8px; padding: 18px 22px 14px; border-bottom: 1px solid var(--line); }
  .panel-head h2 { flex: 1; margin: 0; font-size: 15px; font-weight: 600; }
  .panel-body { flex: 1; overflow: auto; padding: 18px 22px; }
  .panel-foot { display: flex; align-items: center; gap: 8px; padding: 14px 22px; border-top: 1px solid var(--line); }
  .close { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 7px; color: var(--muted); }
  .close:hover { background: var(--hover); color: var(--ink); }
  .section { margin-bottom: 20px; }
  .section > label, .section > .label { display: block; margin-bottom: 8px; color: var(--ink-2); font-size: 12px; font-weight: 600; }
  .types { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .types button { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 0 10px; border: 1px solid var(--line-2); border-radius: 10px; color: var(--ink-2); font-size: 12px; }
  .types button:hover { background: var(--hover); }
  .types button.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
  .types svg { width: 20px; height: 20px; }
  .types .n { font-size: 15px; font-weight: 700; line-height: 20px; }
  .select, .text { width: 100%; height: 34px; padding: 0 10px; border: 1px solid var(--line-2); border-radius: 8px; background: var(--card); }
  .seg.full { display: flex; }
  .seg.full button { flex: 1; text-align: center; }
  .toggle { display: flex; align-items: center; gap: 10px; cursor: pointer; color: var(--ink); font-weight: 400 !important; }
  .toggle input { width: 16px; height: 16px; accent-color: var(--accent); }
  .toggle + .toggle { margin-top: 10px; }
  .tucked { margin-top: 10px; }
  .tucked summary { color: var(--muted); font-size: 12px; cursor: pointer; }
  .tucked .toggle { margin-top: 10px; }
  .hint { margin-left: 8px; color: var(--muted); font-weight: 400; }
  .checks { display: flex; flex-direction: column; gap: 8px; }
  .checks .empty { color: var(--muted); font-size: 12px; font-weight: 400; }
  .checks .group { margin: 8px 0 0; color: var(--muted); font-size: 12px; font-weight: 600; }
  .checks .group:first-child { margin-top: 0; }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .pills button { height: 28px; padding: 0 11px; border: 1px solid var(--line-2); border-radius: 99px; color: var(--ink-2); white-space: nowrap; }
  .pills button:hover { background: var(--hover); }
  .pills button.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
  .head:has(.conds) h3 { flex: 0 1 auto; }
  .conds { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 12px; }
  .lsearch { width: 190px; height: 28px; padding: 0 10px; border: 1px solid var(--line-2); border-radius: 7px; background: var(--bg); cursor: text; }
  .lsearch:focus { border-color: var(--accent); outline: 0; background: var(--card); }
  .lfilters { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: -2px 0 10px; }
  .afilter { display: inline-flex; align-items: center; gap: 4px; height: 26px; max-width: 280px; padding: 0 7px 0 10px; border: 1px dashed var(--line-2); border-radius: 99px; color: var(--ink-2); font-size: 12px; white-space: nowrap; transition: background .12s, border-color .12s, color .12s; }
  .afilter:hover { border-color: var(--muted); background: var(--hover); color: var(--ink); }
  .afilter svg { width: 12px; height: 12px; color: var(--muted); }
  .afilter.open { border-style: solid; border-color: var(--accent); color: var(--ink); }
  .afilter.on { border: 1px solid transparent; background: var(--accent-soft); color: var(--accent); padding-right: 3px; }
  .afilter.on:hover { border-color: rgba(51, 112, 255, .28); }
  .afilter .k { opacity: .78; }
  .afilter .v { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
  .afilter .x { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 99px; }
  .afilter .x:hover { background: rgba(51, 112, 255, .16); }
  .afilter .x svg { width: 11px; height: 11px; color: currentColor; }
  .lfilters .reset { height: 26px; padding: 0 6px; border-radius: 6px; color: var(--muted); font-size: 12px; }
  .lfilters .reset:hover { background: var(--hover); color: var(--ink); }
  .apop { position: absolute; z-index: 6; width: 260px; padding: 6px; border: 1px solid var(--line); border-radius: 12px; background: var(--raise); box-shadow: var(--shadow-lg); font-size: 12.5px; animation: pop-in .12s ease-out; }
  @keyframes pop-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
  .apop .ptitle { display: flex; align-items: baseline; gap: 6px; padding: 6px 8px 8px; font-weight: 600; color: var(--ink); }
  .apop .ptitle small { color: var(--muted); font-size: 11.5px; font-weight: 400; }
  .apop .pfield { width: 100%; height: 30px; padding: 0 10px; border: 1px solid var(--line-2); border-radius: 8px; background: var(--bg); color: var(--ink); }
  .apop .pfield:focus { outline: 0; border-color: var(--accent); background: var(--card); }
  .apop .pbody { padding: 0 2px; }
  .apop .opts { max-height: 240px; margin-top: 4px; overflow: auto; }
  .apop .opt { display: flex; align-items: center; gap: 9px; height: 30px; padding: 0 8px; border-radius: 7px; color: var(--ink); cursor: pointer; }
  .apop .opt:hover { background: var(--hover); }
  .apop .opt input { width: 14px; height: 14px; margin: 0; accent-color: var(--accent); flex: none; }
  .apop .opt span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .apop .opt em { margin-left: auto; color: var(--muted); font-size: 11.5px; font-style: normal; }
  .apop .sub { padding: 10px 8px 2px; color: var(--muted); font-size: 11.5px; }
  .apop .empty { display: block; padding: 12px 8px; color: var(--muted); text-align: center; }
  .apop .range { display: flex; flex-direction: column; gap: 8px; padding: 2px 2px 4px; }
  .apop .range label { display: flex; flex-direction: column; gap: 5px; color: var(--muted); font-size: 11.5px; }
  .apop .pair { display: flex; align-items: center; gap: 6px; }
  .apop .pair > span { color: var(--muted); }
  .apop .pfoot { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; padding: 6px 2px 0; border-top: 1px solid var(--line); }
  .apop .pfoot button { height: 26px; padding: 0 8px; border-radius: 6px; color: var(--ink-2); font-size: 12px; }
  .apop .pfoot button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
  .apop .pfoot button:disabled { color: var(--muted); opacity: .6; cursor: default; }
  .apop .pfoot .count { color: var(--muted); font-size: 11.5px; }
  .apop .ptitle .pop-op { margin-left: auto; height: 24px; padding: 0 4px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--card); color: var(--ink-2); font-size: 12px; font-weight: 400; cursor: pointer; }
  .apop .pnote { margin: 0; padding: 10px 8px 6px; color: var(--muted); }
  .apop .phint { padding: 2px 8px 0; color: var(--muted); font-size: 11.5px; }
  .apop .quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 0 2px 8px; }
  .apop .quick button { height: 26px; border-radius: 6px; background: var(--bg); color: var(--ink-2); font-size: 12px; text-align: center; }
  .apop .quick button:hover { background: var(--hover); color: var(--ink); }
  .apop .quick button.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  .gpop { position: fixed; width: 280px; }
  .gpop .gopt { width: 100%; text-align: left; }
  .gpop .gopt.on { color: var(--accent); font-weight: 600; }
  .gpop .gopt svg { width: 14px; height: 14px; margin-left: 6px; color: var(--accent); }
  .gpop .gopt em + svg, .gpop .gopt span + svg { margin-left: auto; }
  .gpop .gopt em + svg { margin-left: 6px; }
  .hpop { width: 188px; padding: 4px; }
  .hpop .mi { display: flex; align-items: center; gap: 9px; width: 100%; height: 30px; padding: 0 8px; border-radius: 7px; color: var(--ink); }
  .hpop .mi:hover { background: var(--hover); }
  .hpop .mi svg { width: 14px; height: 14px; color: var(--muted); }
  .hpop .mi.on, .hpop .mi.on svg { color: var(--accent); font-weight: 600; }
  .hpop .mi.danger:hover { color: var(--bad); }
  .hpop hr { margin: 4px 6px; border: 0; border-top: 1px solid var(--line); }
  .vstate { display: inline-flex; align-items: center; gap: 2px; height: 28px; padding: 0 3px 0 10px; border-radius: 7px; background: var(--accent-soft); color: var(--accent); font-size: 12px; white-space: nowrap; }
  .vstate .vlabel { margin-right: 4px; }
  .vstate button { height: 22px; padding: 0 8px; border-radius: 5px; color: var(--ink-2); font-size: 12px; }
  .vstate button:hover { background: rgba(51, 112, 255, .12); color: var(--ink); }
  .vstate button.save { background: var(--accent); color: var(--accent-ink); font-weight: 500; }
  .vstate button.save:hover { filter: brightness(1.08); color: var(--accent-ink); }
  .lhead, .lrow { --rowbg: var(--card); }
  .lrow:hover { --rowbg: var(--hover); }
  .lhead > .hcell { display: flex; align-items: center; gap: 2px; position: relative; height: 100%; overflow: visible; }
  .lhead > .hcell.num { justify-content: flex-end; }
  .lhead > .hcell.num .hmenu, .lhead .sorter.num svg { order: -1; }
  .lhead .hcell > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lhead .hmenu { display: grid; place-items: center; width: 18px; height: 18px; flex: none; border-radius: 4px; color: var(--muted); opacity: 0; transition: opacity .12s; }
  .lhead .hmenu svg { width: 12px; height: 12px; }
  .lhead .hcell:hover .hmenu, .lhead .hcell.open .hmenu { opacity: 1; }
  .lhead .hmenu:hover, .lhead .hcell.open .hmenu { background: var(--hover); color: var(--ink); }
  .lhead .grip { position: absolute; top: 4px; bottom: 4px; right: -9px; width: 6px; z-index: 2; cursor: col-resize; border-radius: 3px; }
  .lhead > .hcell:last-child .grip { right: -7px; }
  .lhead .grip:hover, .widget.resizing .grip.on { background: var(--accent); opacity: .5; }
  .widget.resizing, .widget.resizing * { cursor: col-resize !important; user-select: none; }
  .lhead > .frz, .lrow > .frz { position: sticky; z-index: 1; background: var(--rowbg); box-shadow: 12px 0 0 var(--rowbg); }
  .lrow > .frz:first-child { border-radius: 6px 0 0 6px; }
  .list.scrolled .frz-end { box-shadow: 12px 0 0 var(--rowbg), 13px 0 0 var(--line); }
  .preview { height: 210px; display: flex; flex-direction: column; padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
  .preview .head { cursor: default; }
  .preview .hmenu, .preview .grip { display: none; }
  [hidden] { display: none !important; }
  @media (max-width: 760px) {
    .bar1, .toolbar { padding-left: 16px; padding-right: 16px; }
    .canvas { grid-template-columns: minmax(0, 1fr); padding: 12px 16px 20px; }
    .widget { grid-column: 1 !important; grid-row: auto / span var(--h, 4) !important; }
    .head { cursor: default; }
    .resize { display: none; }
    .menu { right: 16px; }
    .tools { opacity: 1; }
    .head:has(.lsearch) { flex-wrap: wrap; }
  }

  .detail-list button { display: flex; width: 100%; align-items: center; gap: 12px; padding: 10px 8px; border-radius: 8px; border-bottom: 1px solid var(--line); }
  .detail-list button:hover { background: var(--hover); }
  .detail-list .lbl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .detail-list time { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }

  .text-link { margin-top: 10px; color: var(--accent); font-size: 12px; }
${tablesCss}${catalogCss}  .toast { position: fixed; left: 50%; bottom: 24px; transform: translate(-50%, 20px); display: flex; align-items: center; gap: 14px; padding: 10px 14px 10px 16px; border-radius: 10px; background: #1f2329; color: #fff; box-shadow: var(--shadow-lg); opacity: 0; pointer-events: none; transition: all .18s; z-index: 12; }
  .toast.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
  .toast button { color: #8fb1ff; font-weight: 600; }
</style>
<body>
<div class="app">
  <header class="bar1">
    <nav class="tabs" id="tabs"></nav>
    <button class="add-board" id="new-board" type="button" title="新建仪表盘"></button>
  </header>
  <div class="toolbar">
    <div class="seg" id="preset">
      <button type="button" data-preset="today">今天</button>
      <button type="button" data-preset="last_7_days">近 7 天</button>
      <button type="button" data-preset="last_30_days">近 30 天</button>
    </div>
    <button type="button" class="gfilter" data-gfilter="channel"></button>
    <button type="button" class="gfilter" data-gfilter="recipe_id"></button>
    <div class="grow"></div>
    <span class="sync" id="sync"></span>
    <button class="btn primary" id="add" type="button"></button>
    <button class="btn plain icon" id="more" type="button" title="更多"></button>
    <div class="menu" id="menu" hidden></div>
  </div>
  <div class="canvas" id="canvas"><div class="loading"><strong>正在打开</strong><span>整理完数据后会显示仪表盘</span></div></div>
</div>

<div class="scrim" id="scrim"></div>
<aside class="panel" id="drawer">
  <div class="panel-head"><h2 id="drawer-title">添加组件</h2><button class="close" data-close type="button"></button></div>
  <div class="panel-body">
    <div class="section" id="f-origin"><div class="label">数据来源</div>
      <div class="seg full" id="d-origin"><button type="button" data-v="measure">内置指标</button><button type="button" data-v="table">数据集</button></div>
    </div>
    <div class="section"><div class="label">图表类型</div><div class="types" id="types"></div></div>
    <div id="f-table" hidden></div>
    <div class="section" id="f-measure">
      <div class="label">指标<span class="hint" id="d-measure-hint"></span></div>
      <select class="select" id="d-measure"></select>
      <div class="checks" id="d-measures"></div>
    </div>
    <div class="section" id="f-lsource"><label for="d-lsource">渠道</label><select class="select" id="d-lsource"></select></div>
    <div class="section" id="f-lfields"><div class="label">显示的列<span class="hint">会话名称始终显示</span></div><div class="checks" id="d-lfields"></div></div>
    <div class="section" id="f-lsort"><div class="label">排序<span class="hint">也可以直接点表头</span></div>
      <div style="display:flex; gap:8px"><select class="select" id="d-lsort" style="flex:1"></select><div class="seg" id="d-ldir"><button type="button" data-v="asc">升序</button><button type="button" data-v="desc">降序</button></div></div>
    </div>
    <div class="section" id="f-litem"><div class="label">编排状态<span class="hint">不选即全部</span></div><div class="pills" id="d-litem"></div></div>
    <div class="section" id="f-lrun"><div class="label">最近运行<span class="hint">不选即全部</span></div><div class="pills" id="d-lrun"></div></div>
    <div class="section" id="f-lrange">
      <label class="toggle"><input id="d-lunreplied" type="checkbox">只看未回复的会话</label>
      <label class="toggle"><input id="d-lrange" type="checkbox">只列所选时间内有活动的会话</label>
    </div>
    <div class="section" id="f-mode"><div class="label">拆分方式</div>
      <div class="seg full" id="d-mode"><button type="button" data-v="grain">按时间</button><button type="button" data-v="split">按维度</button></div>
    </div>
    <div class="section" id="f-split"><label for="d-split">维度</label><select class="select" id="d-split"></select></div>
    <div class="section" id="f-grain"><div class="label">时间粒度</div>
      <div class="seg full" id="d-grain"><button type="button" data-v="day">日</button><button type="button" data-v="week">周</button><button type="button" data-v="month">月</button></div>
    </div>
    <div class="section" id="f-list"><label class="toggle"><input id="d-list" type="checkbox">逐条列出记录，不汇总</label></div>
    <div class="section" id="f-title"><label for="d-title">标题</label><input class="text" id="d-title"></div>
    <div class="section"><div class="label">预览</div><div class="preview" id="preview"></div></div>
  </div>
  <div class="panel-foot">
    <button class="btn danger" id="d-delete" type="button">移除组件</button>
    <div class="grow"></div>
    <button class="btn plain" data-close type="button">取消</button>
    <button class="btn primary" id="d-apply" type="button">完成</button>
  </div>
</aside>
<aside class="panel" id="sheet">
  <div class="panel-head"><h2 id="sheet-title">明细</h2><button class="close" data-close type="button"></button></div>
  <div class="panel-body"><div class="detail-list" id="sheet-body"></div></div>
</aside>
${tablesHtml}${catalogHtml}<div class="toast" id="toast"><span id="toast-text"></span><button id="toast-action" type="button"></button></div>

<script>
const ICON = {
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.5" cy="12" r="1"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 7V4.5h4V7M6.5 7l1 13h9l1-13"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  bar: '<svg viewBox="0 0 24 24"><path d="M5 20v-7M10 20V5M15 20v-10M20 20v-4"/></svg>',
  line: '<svg viewBox="0 0 24 24"><path d="M3 17l5.5-6 4 3.5L21 6"/></svg>',
  pie: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/></svg>',
  table: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M3.5 14.5h17M9 5v14"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>',
  rename: '<svg viewBox="0 0 24 24"><path d="M4 7V5h16v2M12 5v14M9 19h6"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5"/><path d="M4 4v4.5h4.5"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.75" cy="6.5" r=".9"/><circle cx="4.75" cy="12" r=".9"/><circle cx="4.75" cy="17.5" r=".9"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M7 14l5-5 5 5"/></svg>',
  sort: '<svg viewBox="0 0 24 24"><path d="M8 9.5l4-4 4 4M8 14.5l4 4 4-4"/></svg>',
  filter: '<svg viewBox="0 0 24 24"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v6"/></svg>',
  hide: '<svg viewBox="0 0 24 24"><path d="M3 12s3.5-6 9-6c1.6 0 3 .5 4.2 1.2M21 12s-3.5 6-9 6c-1.6 0-3-.5-4.2-1.2M4 20L20 4"/></svg>',
  width: '<svg viewBox="0 0 24 24"><path d="M4 12h16M7.5 8.5L4 12l3.5 3.5M16.5 8.5L20 12l-3.5 3.5"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M14.5 6l-6 6 6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6"/></svg>'
};
const TYPES = [["number", "指标卡"], ["bar", "柱状图"], ["line", "折线图"], ["pie", "饼图"], ["table", "表格"], ["list", "分页列表"]];
const LIST_MEASURE = "orchestration";
const LIST_TABLE = "conversations";
const LIST_FIELDS_MAX = 20;
const LIST_RUN_FIELDS = ["run_count", "completed_count", "failed_count", "uncached_input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens"];
const LIST_COLUMNS_REV = 3;
const ITEM_STATUS = { open: ["待处理", ""], running: ["进行中", "run"], waiting_human: ["等人工", "wait"], done: ["已完成", "ok"], failed: ["失败", "bad"], skipped: ["已跳过", ""] };
const RUN_STATUS = { running: ["运行中", "run"], waiting_human: ["等人工", "wait"], completed: ["成功", "ok"], failed: ["失败", "bad"], cancelled: ["已取消", ""] };
let SOURCE_NAMES = {};
let FIELD_NAMES = {};
let SOURCE_COUNTS = {};
let RECIPES = [];
const ITEM_FILTERS = [["none", "未编排"], ["open", "待处理"], ["running", "进行中"], ["waiting_human", "等人工"], ["done", "已完成"], ["failed", "失败"], ["skipped", "已跳过"]];
const RUN_FILTERS = [["none", "没有运行"], ["running", "运行中"], ["waiting_human", "等人工"], ["completed", "成功"], ["failed", "失败"], ["cancelled", "已取消"]];
const listOffsets = {};
const listKeywords = {};
const listTickets = {};
const viewEdits = {};
const VIEW_FIELDS = ["sort", "sort_dir", "attribute_filters"];
const LIST_FROZEN_MAX = 5;
const WITHIN = [["today", "今天"], ["yesterday", "昨天"], ["this_week", "本周"], ["last_7_days", "近 7 天"], ["this_month", "本月"], ["last_month", "上月"], ["last_30_days", "近 30 天"]];
let MEASURES = [];
let DATASET_LABEL = {};
let SCALES = [];
let DIMS = {};
let TOKEN_MEASURES = [];
let MEASURE_UNITS = {};
let MEASURE_TONES = {};
const RANGE_LABEL = { today: "今天", last_7_days: "近 7 天", last_30_days: "近 30 天" };
const COLORS = ["#3370ff", "#36c2b4", "#ffb340", "#8a6cff", "#f2785c", "#3cb371", "#e8618c", "#9aa3b2"];
const ROW = 56;
const GAP = 16;
const params = new URLSearchParams(location.search);
const urlRecipe = params.get("recipe_id") || "";
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
let locale = "zh-CN";
let TEXT = ${JSON.stringify(WORDS.zh)};
const WORDS = ${JSON.stringify(WORDS)};
const $ = function (selector) { return document.querySelector(selector); };

${tablesScript}
${catalogScript}
${axisLabel.toString()}
${formatClock.toString()}
${formatMeasure.toString()}
${stacksTokens.toString()}
let boards = [];
let current = null;
let status = {};
let draftComponent = null;
let creating = false;
let renamingId = null;
let deleteArmed = false;
let saveState = "saved";
let saveTimer = null;
let previewTimer = null;
let toastTimer = null;
let queryToken = 0;
/** The period a preview outside the board is drawn for. */
let previewRange = null;

function meta(measure) { return MEASURES.filter(function (row) { return row[0] === measure; })[0]; }
function labelOf(measure) { if (COLUMNS[measure]) return COLUMNS[measure].label; const row = meta(measure); return row ? row[1] : measure === LIST_MEASURE ? TEXT.orchestration : measure; }
function sourceLabel(source) { return SOURCE_NAMES[source] || source || "—"; }
function declaredFields(source) { return FIELD_NAMES[source] || []; }
function fieldLabel(source, key) {
  return fieldMeta(source, key).label;
}
function fieldMeta(source, key) {
  const found = declaredFields(source).filter(function (field) { return field.key === key; })[0] || {};
  const options = Array.isArray(found.options) ? found.options.filter(function (option) {
    return option && typeof option.value === "string" && option.value && typeof option.label === "string" && option.label;
  }) : [];
  const typed = found.type === "number" || found.type === "date" || found.type === "datetime" || (found.type === "enum" && options.length);
  return { key: key, label: found.label || key, type: typed ? found.type : "text", options: typed && found.type === "enum" ? options : [] };
}
function attributeText(source, key, value) {
  if (!value) return "";
  const field = fieldMeta(source, key);
  if (field.type === "enum") {
    const option = field.options.filter(function (item) { return item.value === value; })[0];
    return option ? option.label : value;
  }
  if (field.type === "datetime") return clock(value) || value;
  return value;
}
function optionLabel(field, value) {
  const option = (field.options || []).filter(function (item) { return item.value === value; })[0];
  return option ? option.label : value;
}
function withinLabel(within) {
  return TEXT[within] || within;
}
function choiceLabel(code, noneKey) {
  if (code === "none") return TEXT[noneKey];
  return TEXT[code] || code;
}
function labeledChoices(rows, noneKey) {
  return rows.map(function (row) { return [row[0], choiceLabel(row[0], noneKey)]; });
}
function edgeText(field, value) {
  if (!value) return "";
  return field.type === "datetime" ? (clock(value) || value) : value;
}
function filterCaption(filter, field) {
  if (!filter) return "";
  if (filter.empty === true) return "为空";
  if (filter.empty === false) return "不为空";
  if (filter.within) return withinLabel(filter.within);
  if (filter.any_of) {
    const first = optionLabel(field, filter.any_of[0]);
    return filter.any_of.length === 1 ? first : first + " 等 " + filter.any_of.length + " 项";
  }
  if (filter.contains) return "包含“" + filter.contains + "”";
  if (filter.from && filter.to) return filter.from === filter.to ? edgeText(field, filter.from) : edgeText(field, filter.from) + " 至 " + edgeText(field, filter.to);
  if (filter.from) return edgeText(field, filter.from) + " 起";
  if (filter.to) return "到 " + edgeText(field, filter.to);
  if (filter.min && filter.max) return filter.min + " – " + filter.max;
  if (filter.min) return "≥ " + filter.min;
  if (filter.max) return "≤ " + filter.max;
  return "";
}
function chipInner(component, key) {
  const field = fieldMeta(listScope(component), key);
  const filter = (component.attribute_filters || {})[key];
  if (!filter) return "<span>" + esc(field.label) + "</span>" + ICON.down;
  return '<span class="k">' + esc(field.label) + '：</span><span class="v">' + esc(filterCaption(filter, field)) + "</span>" +
    '<span class="x" data-aclear="' + esc(key) + '" title="清除这个筛选">' + ICON.close + "</span>";
}
function attributeFilterBar(component) {
  const source = listScope(component);
  const columns = component.columns || [];
  if (!source || !columns.length) return "";
  const active = Object.keys(component.attribute_filters || {}).length;
  return '<div class="lfilters">' + columns.map(function (key) {
    const on = Boolean((component.attribute_filters || {})[key]);
    return '<button type="button" class="afilter' + (on ? " on" : "") + '" data-afilter="' + esc(key) + '">' + chipInner(component, key) + "</button>";
  }).join("") + (active > 1 ? '<button type="button" class="reset" data-areset>清除全部</button>' : "") + "</div>";
}
function orderFields(source, fields) {
  const order = declaredFields(source).map(function (field) { return field.key; });
  const rank = function (key) { const at = order.indexOf(key); return at < 0 ? order.length : at; };
  return fields.slice().sort(function (left, right) {
    return rank(left.key) - rank(right.key) || (left.key < right.key ? -1 : left.key > right.key ? 1 : 0);
  });
}
async function loadNames() {
  const results = await Promise.all([api("/api/sources?locale=" + encodeURIComponent(locale)), api("/api/recipes"), loadTables(), loadViews()]);
  const list = Array.isArray(results[0]) ? results[0] : [];
  const sourceNames = {};
  const fieldNames = {};
  const counts = {};
  list.forEach(function (item) {
    if (!item || !item.source) return;
    if (item.label) sourceNames[item.source] = item.label;
    fieldNames[item.source] = Array.isArray(item.fields) ? item.fields : [];
    counts[item.source] = item.conversations || 0;
  });
  SOURCE_NAMES = sourceNames;
  FIELD_NAMES = fieldNames;
  SOURCE_COUNTS = counts;
  RECIPES = Array.isArray(results[1]) ? results[1] : [];
  return list.map(function (item) { return item.source; }).filter(Boolean);
}
function recipeLabel(id) {
  const found = RECIPES.filter(function (recipe) { return recipe.recipe_id === id; })[0];
  return found ? found.name : id;
}
function namedSplit(component, data) {
  const split = component.split;
  if (!data || (split !== "source" && split !== "channel" && split !== "recipe_id")) return data;
  const rename = function (item) {
    if (!item || !item.key || item.key === "other" || item.key === "(空)") return item;
    return Object.assign({}, item, { label: split === "recipe_id" ? recipeLabel(item.key) : sourceLabel(item.key) });
  };
  const named = Object.assign({}, data);
  if (Array.isArray(data.buckets)) named.buckets = data.buckets.map(rename);
  if (Array.isArray(data.series)) named.series = data.series.map(rename);
  if (Array.isArray(data.rows) && !component.list_records) named.rows = data.rows.map(rename);
  return named;
}
/** Stored lists name fields of their table. While one is shown or edited, its columns are sorted into the groups the drawer offers. */
const FIELD_TO_BASE = { channel: "source", item_status: "item_status", latest_run_status: "run", last_activity_at: "last_activity", latest_run_result: "result" };
const BASE_TO_FIELDS = { source: ["channel"], item_status: ["item_status"], run: ["latest_run_status", "latest_run_at"], last_activity: ["last_activity_at"], result: ["latest_run_result"] };
const FIELD_TO_SORT = { last_activity_at: "last_activity", latest_run_at: "last_run", display_name: "title", channel: "source", item_status: "item_status" };
const SORT_TO_FIELD = { last_activity: "last_activity_at", last_run: "latest_run_at", title: "display_name", source: "channel" };
function isConversationList(component) { return component.presentation === "list" && (!component.table || component.table === LIST_TABLE); }
/** The order a list has before anyone picks one: the view's, or the time of its records. */
function defaultSortOf(component) {
  const first = ((viewOf(component.view_id) || {}).sorts || [])[0];
  if (first) return { sort: sortNameOf(component, first.field_id), dir: first.direction };
  if (isConversationList(component)) return { sort: "last_activity", dir: "desc" };
  const time = (tableOf(component.table) || {}).time;
  return time ? { sort: "field:" + time, dir: "desc" } : { sort: "", dir: "asc" };
}
function sortNameOf(component, id) {
  if (!isConversationList(component)) return id.indexOf("field:") === 0 ? id : "field:" + id;
  if (FIELD_TO_SORT[id]) return FIELD_TO_SORT[id];
  const own = "attr:" + listScope(component) + ":";
  return id.indexOf(own) === 0 ? "attr:" + id.slice(own.length) : "field:" + id;
}
function listModel(component) {
  if (!component || component.presentation !== "list" || component._model) return component;
  const view = viewOf(component.view_id);
  const chosen = defaultSortOf(component);
  const order = component.sort
    ? { sort: isConversationList(component) ? FIELD_TO_SORT[component.sort] || component.sort : sortNameOf(component, component.sort), sort_dir: component.sort_dir }
    : { sort: chosen.sort, sort_dir: chosen.sort && chosen.dir !== naturalDir(chosen.sort) ? chosen.dir : undefined };
  const model = Object.assign({}, component, order, { _model: true });
  if (!model.sort) delete model.sort;
  if (!model.sort_dir) delete model.sort_dir;
  if (!isConversationList(component)) return Object.assign(model, { columns: ((view || component).columns || []).slice() });
  model.table = LIST_TABLE;
  // Lists saved before they named a table already use the groups.
  if (!component.table) return model;
  const ids = (view ? view.columns : component.columns || []);
  const shown = ids.length ? ids : ["channel", "item_status", "latest_run_status", "latest_run_at"].concat(LIST_RUN_FIELDS, ["last_activity_at", "latest_run_result"]);
  const own = "attr:" + listScope(component) + ":";
  Object.assign(model, { base_columns: [], columns: [], other_attrs: [], table_fields: [], base_columns_rev: LIST_COLUMNS_REV, in_range: component.time_field === "last_activity_at" });
  shown.forEach(function (id) {
    if (FIELD_TO_BASE[id]) model.base_columns.push(FIELD_TO_BASE[id]);
    else if (id.indexOf(own) === 0) model.columns.push(id.slice(own.length));
    else if (id.indexOf("attr:") === 0) model.other_attrs.push(id);
    // The time is part of the "latest run" column when both are there.
    else if (id !== "display_name" && (id !== "latest_run_at" || shown.indexOf("latest_run_status") < 0)) model.table_fields.push(id);
  });
  return model;
}
/** The way back. What a view decides is left out, so the list keeps following it. */
function storedList(component) {
  if (component.presentation !== "list" || !component._model) return component;
  const stored = Object.assign({}, component);
  const conversations = isConversationList(component);
  if (conversations) {
    const base = component.base_columns || LIST_BASE.map(function (column) { return column[0]; });
    const fields = function (ids) { return ids.filter(function (id) { return base.indexOf(id) >= 0; }).reduce(function (all, id) { return all.concat(BASE_TO_FIELDS[id]); }, []); };
    const scope = listScope(component);
    const attributes = scope ? (component.columns || []).map(function (key) { return "attr:" + scope + ":" + key; }) : [];
    stored.columns = fields(["source"]).concat(attributes, component.other_attrs || [], fields(["item_status", "run"]), component.table_fields || [], fields(["last_activity", "result"]));
    stored.table = LIST_TABLE;
    stored.time_field = component.in_range ? "last_activity_at" : "";
    stored.sort = SORT_TO_FIELD[component.sort] || component.sort;
  }
  const usual = defaultSortOf(component);
  if ((component.view_id || !conversations) && component.sort === usual.sort && sortDirOf(component) === usual.dir) {
    delete stored.sort;
    delete stored.sort_dir;
  }
  if (component.view_id) stored.columns = [];
  ["_model", "dataset", "measure", "base_columns", "base_columns_rev", "other_attrs", "table_fields", "in_range"].forEach(function (key) { delete stored[key]; });
  if (!stored.sort) delete stored.sort;
  return stored;
}
/** Changes a saved list through its editing form, and puts it back in the stored form. */
function updateStored(saved, change) {
  const model = listModel(JSON.parse(JSON.stringify(saved)));
  change(model);
  sanitize(model);
  const next = storedList(model);
  Object.keys(saved).forEach(function (key) { delete saved[key]; });
  Object.assign(saved, next);
}
function listScope(component) {
  return (component && component.source) || (current && current.filter && current.filter.channel) || "";
}
function listKey(componentId) {
  return (current ? current.id : "") + ":" + componentId;
}
/** Back to the first page. A page still on its way is dropped, or it would bring its offset back. */
function resetListPage(componentId) {
  const key = listKey(componentId);
  listOffsets[key] = 0;
  listTickets[key] = (listTickets[key] || 0) + 1;
}
function resetListPages() {
  if (!current) return;
  current.components.forEach(function (component) {
    if (isPaged(component)) resetListPage(component.id);
  });
}
function listHeading(component) {
  if (!isConversationList(component)) return component.title || (viewOf(component.view_id) || {}).name || tableLabel(tableOf(component.table)) || TEXT.recordList;
  const channel = listScope(component);
  return channel ? sourceLabel(channel) : TEXT.allChannels;
}
function badge(map, status, empty) {
  if (!status) return '<span class="badge none">' + esc(empty) + "</span>";
  const known = map[status] || [status, ""];
  return '<span class="badge ' + known[1] + '"><i></i>' + esc(TEXT[status] || known[0]) + "</span>";
}
function datasetOf(measure) { const row = meta(measure); return row ? row[2] : "work_runs"; }
function scaleOf(measure) {
  return SCALES.filter(function (group) { return group.indexOf(measure) >= 0; })[0] || [measure];
}
/** Table columns have their own scales, so a table may mix any measures of one dataset. */
function comparableWith(component) {
  if (component.presentation !== "table") return scaleOf(component.measure);
  if (component.measure === "unreplied_count") return [component.measure];
  const dataset = datasetOf(component.measure);
  return MEASURES.filter(function (row) { return row[2] === dataset && row[0] !== "unreplied_count"; }).map(function (row) { return row[0]; });
}
function seriesName(line) { return meta(line.key) ? labelOf(line.key) : (line.label || line.key); }
function seriesMeasure(component, line) { return meta(line.key) || COLUMNS[line.key] ? line.key : component.measure; }
function additive(measure) { const row = meta(measure); return row ? row[3] : false; }
function dimLabel(dataset, split) {
  const row = (DIMS[dataset] || []).filter(function (dim) { return dim[0] === split; })[0];
  return row ? row[1] : "记录";
}
function esc(value) { return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]; }); }
function fmt(measure, value, style, unit) {
  if (COLUMNS[measure]) return formatNumber(value, COLUMNS[measure].format);
  return formatMeasure(value, style, MEASURE_UNITS[measure] || "", locale);
}
function clock(iso) {
  return formatClock(iso, (current && current.filter && current.filter.timezone) || localZone, new Date(), locale);
}
async function api(path, method, body) {
  const response = await fetch(path, {
    method: method || "GET",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  if (response.status === 204) return {};
  const parsed = await response.json().catch(function () { return {}; });
  if (!response.ok && !parsed.error) parsed.error = TEXT.requestFailed + "（" + response.status + "）";
  return parsed;
}

function paintCopy() {
  document.title = TEXT.title;
  $("#new-board").title = TEXT.newBoardTitle;
  $("#more").title = TEXT.more;
  $("#add").innerHTML = ICON.plus + "<span>" + TEXT.add + "</span>";
  document.querySelectorAll("#preset button").forEach(function (button) {
    button.textContent = TEXT[button.dataset.preset] || button.textContent;
  });
  $("#types").innerHTML = TYPES.map(function (type) {
    const glyph = type[0] === "number" ? '<span class="n">12</span>' : ICON[type[0]];
    return '<button type="button" data-type="' + type[0] + '">' + glyph + "<span>" + (TEXT[type[0]] || type[1]) + "</span></button>";
  }).join("");
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme && theme.mode === "dark" ? "dark" : "light";
  const next = theme && theme.locale ? theme.locale : "zh-CN";
  const changed = next !== locale;
  locale = next;
  TEXT = String(locale).toLowerCase().indexOf("en") === 0 ? WORDS.en : WORDS.zh;
  document.documentElement.lang = String(locale).toLowerCase().indexOf("en") === 0 ? "en" : "zh";
  paintCopy();
  if (changed && boards.length) {
    applyCatalog(null);
    api("/api/catalog?locale=" + encodeURIComponent(locale)).then(function (catalog) {
      applyCatalog(catalog);
      return loadNames();
    }).then(function () {
      if (current) paintChrome();
      query();
    });
  }
}
if (window.regenic) {
  applyTheme(window.regenic.theme());
  window.regenic.onThemeChange(applyTheme);
} else {
  paintCopy();
}

$("#new-board").innerHTML = ICON.plus;
$("#more").innerHTML = ICON.more;
document.querySelectorAll("[data-close]").forEach(function (button) { button.innerHTML = button.textContent ? button.textContent : ICON.close; button.onclick = closePanels; });

function applyCatalog(catalog) {
  if (!catalog) return;
  MEASURES = (catalog.measures || []).filter(function (item) { return item.available; }).map(function (item) {
    return [item.measure, item.name, item.dataset, item.additive === true];
  });
  DATASET_LABEL = {};
  DIMS = {};
  (catalog.datasets || []).forEach(function (dataset) {
    DATASET_LABEL[dataset.id] = dataset.name || dataset.id;
    DIMS[dataset.id] = (dataset.dimensions || []).map(function (dim) { return [dim.id || dim, dim.name || dim]; });
  });
  SCALES = catalog.scales || [];
  TOKEN_MEASURES = (catalog.measures || []).filter(function (item) { return item.stack === "tokens"; }).map(function (item) { return item.measure; });
  MEASURE_UNITS = {};
  MEASURE_TONES = {};
  (catalog.measures || []).forEach(function (item) {
    MEASURE_UNITS[item.measure] = item.unit || "";
    MEASURE_TONES[item.measure] = item.tone || "";
  });
}

async function boot() {
  applyCatalog(await api("/api/catalog?locale=" + encodeURIComponent(locale)));
  status = await api("/api/status");
  boards = await api("/api/boards");
  if (!Array.isArray(boards)) boards = [];
  boards.forEach(function (board) {
    if (board && board.filter) board._savedRecipe = board.filter.recipe_id || "";
  });
  const wanted = (current && current.id) || params.get("board") || "automation";
  current = boards.filter(function (board) { return board.id === wanted; })[0] || boards[0];
  if (urlRecipe && current && current.filter && !current.filter.recipe_id) current.filter.recipe_id = urlRecipe;
  if (!status.rebuilding) sources = await loadNames();
  if (current) paintChrome();
  else paintSync();
  if (status.rebuilding) {
    $("#canvas").innerHTML = '<div class="loading"><strong>正在整理数据</strong><span>' +
      esc((status.progress || TEXT.rebuilding) + "，完成后显示仪表盘") + "</span></div>";
    setTimeout(boot, 1500);
    return;
  }
  await query();
}

function paintSync() {
  const node = $("#sync");
  node.className = "sync" + (saveState === "saving" ? " saving" : saveState === "error" ? " error" : "");
  let text = status.rebuilding ? TEXT.rebuilding : TEXT.synced + " " + clock(status.caught_up_at);
  if (saveState === "saving") text = TEXT.saving;
  if (saveState === "error") text = TEXT.saveFailed;
  node.innerHTML = "<i></i>" + esc(text);
}

function paintChrome() {
  $("#tabs").innerHTML = boards.map(function (board) {
    if (board.id === renamingId) return '<input class="tab-input" id="rename" value="' + esc(board.title) + '">';
    return '<button type="button" class="tab' + (board.id === current.id ? " on" : "") + '" data-id="' + esc(board.id) + '" title="双击重命名">' + esc(board.title) + "</button>";
  }).join("");
  document.querySelectorAll(".tab").forEach(function (tab) {
    tab.onclick = function () {
      if (tab.dataset.id === current.id) return;
      current = boards.filter(function (board) { return board.id === tab.dataset.id; })[0];
      paintChrome();
      query();
    };
    tab.ondblclick = function () { startRename(tab.dataset.id); };
  });
  const rename = $("#rename");
  if (rename) {
    rename.focus();
    rename.select();
    const done = function (commit) {
      if (renamingId === null) return;
      const board = boards.filter(function (item) { return item.id === renamingId; })[0];
      renamingId = null;
      if (commit && board && rename.value.trim() && rename.value.trim() !== board.title) {
        board.title = rename.value.trim();
        persist();
      }
      paintChrome();
    };
    rename.onkeydown = function (event) {
      if (event.key === "Enter") done(true);
      if (event.key === "Escape") done(false);
    };
    rename.onblur = function () { done(true); };
  }
  document.querySelectorAll("#preset button").forEach(function (button) {
    const range = current.filter.range || {};
    button.classList.toggle("on", range.kind !== "absolute" && range.preset === button.dataset.preset);
    button.onclick = function () {
      current.filter.range = { kind: "relative", preset: button.dataset.preset };
      resetListPages();
      persist();
      paintChrome();
      query();
    };
  });
  paintGlobalFilters();
  paintSync();
}

const GLOBAL_FILTERS = {
  channel: { label: "渠道", all: "全部渠道", hint: "仪表盘上的组件都只看这个渠道", none: "还没有会话" },
  recipe_id: { label: "链路", all: "全部链路", hint: "运行图表和分页列表只看这条链路", none: "还没有链路" }
};
function globalMeta(field) {
  const meta = GLOBAL_FILTERS[field];
  return { label: TEXT[field] || meta.label, all: field === "channel" ? TEXT.allChannels : TEXT.allRecipes, hint: meta.hint, none: meta.none };
}
function globalOptions(field) {
  if (field === "channel") {
    return Object.keys(SOURCE_COUNTS).sort().map(function (id) {
      const count = SOURCE_COUNTS[id];
      return { value: id, label: sourceLabel(id), note: count ? count.toLocaleString(locale) + " 个会话" : "" };
    });
  }
  return RECIPES.map(function (recipe) {
    const runs = recipe.runs ? recipe.runs.toLocaleString(locale) + " 次运行" : "";
    const state = recipe.deleted ? "已删除" : !recipe.enabled ? "已停用" : "";
    return { value: recipe.recipe_id, label: recipe.name, note: [state, runs].filter(Boolean).join(" · ") };
  });
}
function paintGlobalFilters() {
  document.querySelectorAll("[data-gfilter]").forEach(function (node) {
    const field = node.dataset.gfilter;
    const meta = globalMeta(field);
    const value = (current && current.filter[field]) || "";
    const found = globalOptions(field).filter(function (option) { return option.value === value; })[0];
    const text = !value ? meta.all : found ? found.label : value;
    node.classList.toggle("on", Boolean(value) && Boolean(found));
    node.classList.toggle("missing", Boolean(value) && !found);
    node.title = !value ? meta.hint : found ? meta.label + "：" + found.label : "这个" + meta.label + "已经没有数据，清除后看全部";
    node.innerHTML = '<span class="k">' + meta.label + '</span><span class="v">' + esc(text) + "</span>" +
      (value ? '<span class="x" data-gclear title="清除">' + ICON.close + "</span>" : ICON.down);
  });
}
function setGlobalFilter(field, value) {
  if ((current.filter[field] || "") === value) return;
  current.filter[field] = value;
  resetListPages();
  persist();
  paintGlobalFilters();
  query();
}
async function openGlobalPopover(button, field) {
  const meta = globalMeta(field);
  const pop = document.createElement("div");
  pop.className = "apop gpop";
  pop.dataset.field = field;
  pop.onpointerdown = function (press) { press.stopPropagation(); };
  pop.onclick = function (press) { press.stopPropagation(); };
  const rect = button.getBoundingClientRect();
  pop.style.left = rect.left + "px";
  pop.style.top = (rect.bottom + 6) + "px";
  pop.innerHTML = '<div class="ptitle">' + meta.label + "<small>" + esc(meta.hint) + "</small></div>";
  document.body.appendChild(pop);
  button.classList.add("open");
  sources = await loadNames();
  if (!pop.isConnected) return;
  paintGlobalFilters();
  const value = current.filter[field] || "";
  const options = globalOptions(field);
  const rows = [{ value: "", label: meta.all, note: "" }].concat(options);
  pop.innerHTML = '<div class="ptitle">' + meta.label + "<small>" + esc(meta.hint) + "</small></div>" +
    '<div class="pbody">' + (options.length > 8 ? '<input class="pfield" type="search" data-find placeholder="查找' + meta.label + '">' : "") +
    '<div class="opts">' + rows.map(function (row) {
      const on = row.value === value;
      return '<button type="button" class="opt gopt' + (on ? " on" : "") + '" data-v="' + esc(row.value) + '" data-label="' + esc(String(row.label).toLowerCase()) + '">' +
        "<span>" + esc(row.label) + "</span>" + (row.note ? "<em>" + esc(row.note) + "</em>" : "") + (on ? ICON.check : "") + "</button>";
    }).join("") + (options.length ? "" : '<span class="empty">' + meta.none + "</span>") + "</div></div>";
  pop.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - pop.offsetWidth - 8)) + "px";
  bindFinder(pop);
  pop.querySelectorAll(".gopt").forEach(function (row) {
    row.onclick = function () {
      closeFilterPopovers();
      setGlobalFilter(field, row.dataset.v);
    };
  });
}
document.querySelectorAll("[data-gfilter]").forEach(function (button) {
  button.onclick = function (event) {
    event.stopPropagation();
    const field = button.dataset.gfilter;
    if (event.target.closest("[data-gclear]")) {
      closeFilterPopovers();
      setGlobalFilter(field, "");
      return;
    }
    const open = document.querySelector(".gpop");
    const same = open && open.dataset.field === field;
    closeFilterPopovers();
    if (!same) openGlobalPopover(button, field);
  };
});

function startRename(id) {
  renamingId = id;
  closeMenu();
  paintChrome();
}

function stableJson(value) {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(function (key) { return JSON.stringify(key) + ":" + stableJson(value[key]); }).join(",") + "}";
  }
  return JSON.stringify(value);
}
function savedComponent(id) {
  return current.components.filter(function (item) { return item.id === id; })[0];
}
function viewSnapshot(component) {
  component = listModel(component);
  const sort = sortOf(component);
  const snapshot = sort ? { sort: sort } : {};
  if (component.sort_dir && component.sort_dir !== naturalDir(sort)) snapshot.sort_dir = component.sort_dir;
  if (component.attribute_filters && Object.keys(component.attribute_filters).length) {
    snapshot.attribute_filters = JSON.parse(JSON.stringify(component.attribute_filters));
  }
  return snapshot;
}
function setView(component, snapshot) {
  VIEW_FIELDS.forEach(function (field) { delete component[field]; });
  Object.assign(component, JSON.parse(JSON.stringify(snapshot)));
}
/** Lists carry a working copy so sort and filter clicks stay on screen until someone saves them. */
function viewed(component) {
  if (component.presentation !== "list") return component;
  const copy = listModel(JSON.parse(JSON.stringify(component)));
  const edits = viewEdits[listKey(component.id)];
  if (edits) setView(copy, edits);
  return copy;
}
function syncEdits(component) {
  const saved = savedComponent(component.id);
  const key = listKey(component.id);
  const mine = viewSnapshot(component);
  if (!saved || stableJson(mine) === stableJson(viewSnapshot(saved))) delete viewEdits[key];
  else viewEdits[key] = mine;
}

function draft(savedOnly) {
  return {
    id: current.id,
    revision: current.revision,
    title: current.title,
    builtin: current.builtin,
    filter: {
      range: current.filter.range || { kind: "relative", preset: "last_7_days" },
      timezone: localZone,
      channel: current.filter.channel || "",
      recipe_id: current.filter.recipe_id || ""
    },
    components: savedOnly ? current.components : current.components.map(function (component) { return storedList(viewed(component)); }),
    layout: current.layout,
    template: current.template
  };
}

function persist() {
  saveState = "saving";
  paintSync();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 500);
}
async function saveNow() {
  const body = draft(true);
  const saved = boards.filter(function (board) { return board.id === body.id; })[0];
  if (urlRecipe && body.filter.recipe_id === urlRecipe && !(saved && saved._savedRecipe === urlRecipe)) body.filter.recipe_id = "";
  const result = await api("/api/boards/" + encodeURIComponent(body.id), "PUT", body);
  if (result.error) {
    saveState = "error";
    toast(result.error);
  } else {
    saveState = "saved";
    if (saved) {
      saved._savedRecipe = result.filter && result.filter.recipe_id;
      saved.revision = result.revision;
    }
  }
  paintSync();
}

async function query() {
  const token = ++queryToken;
  const tickets = {};
  current.components.forEach(function (component) {
    if (isPaged(component)) tickets[component.id] = listTickets[listKey(component.id)] || 0;
  });
  const body = draft();
  body.list_views = listViews();
  const result = await api("/api/query", "POST", body);
  if (token !== queryToken) return;
  if (result.rebuilding) return boot();
  if (result.error) {
    toast(result.error);
    return;
  }
  render(result, tickets);
}

/** Lists and tables that read a data table come one page at a time. */
function isPaged(component) { return component.presentation === "list" || (component.presentation === "table" && Boolean(component.table)); }
function listViews() {
  const views = {};
  if (!current) return views;
  current.components.forEach(function (component) {
    if (!isPaged(component)) return;
    const key = listKey(component.id);
    const offset = listOffsets[key] || 0;
    const title = listKeywords[key] || "";
    if (!offset && !title) return;
    views[component.id] = { offset: offset, filters: title ? { title: title } : {} };
  });
  return views;
}

function render(result, tickets) {
  const byId = {};
  (result.components || []).forEach(function (item) { byId[item.id] = item.result; });
  const canvas = $("#canvas");
  canvas.innerHTML = "";
  if (!current.components.length) {
    canvas.innerHTML = '<div class="empty-board"><h2>' + TEXT.emptyBoard + "</h2><p>" + TEXT.emptyBoardHint + '</p><button class="btn primary" type="button" id="empty-add">' + ICON.plus + "<span>" + TEXT.add + "</span></button></div>";
    $("#empty-add").onclick = function () { openDrawer(null); };
    return;
  }
  const started = tickets || {};
  current.layout.forEach(function (cell) {
    const saved = current.components.filter(function (item) { return item.id === cell.component_id; })[0];
    if (!saved) return;
    const component = viewed(saved);
    const key = listKey(component.id);
    const moved = isPaged(component) && (listTickets[key] || 0) !== (started[component.id] || 0);
    const data = moved ? { loading: true, note: (byId[component.id] || {}).note } : (byId[component.id] || {});
    const card = document.createElement("article");
    card.className = "widget";
    place(card, cell);
    card.innerHTML = cardHtml(component, data, true);
    bindChart(card, component);
    if (isPaged(component)) bindPager(card, component);
    if (component.presentation === "list") {
      bindSearch(card, component);
      bindAttributeFilters(card, component);
      paintViewState(card, component);
    }
    if (moved) loadPage(card, component, listOffsets[key] || 0, true);
    bindMove(card, cell);
    card.querySelector("[data-act=edit]").onclick = function () { openDrawer(component); };
    card.querySelector("[data-act=remove]").onclick = function () { removeComponent(component); };
    canvas.appendChild(card);
  });
}
function place(card, cell) {
  card.style.gridColumn = (cell.x + 1) + " / span " + cell.w;
  card.style.gridRow = (cell.y + 1) + " / span " + cell.h;
  // Narrow windows stack the cards in reading order.
  card.style.setProperty("--h", cell.h);
  card.style.order = cell.y * 12 + cell.x;
}
function cardHtml(component, data, withTools) {
  const tools = withTools
    ? '<div class="tools"><button type="button" data-act="edit" title="编辑">' + ICON.edit + '</button><button type="button" class="del" data-act="remove" title="移除">' + ICON.trash + "</button></div>"
    : "";
  const conditions = component.presentation === "list" ? listConditions(component) : "";
  const list = component.presentation === "list"
    ? (conditions ? '<span class="conds" title="' + esc(conditions) + '">' + esc(conditions) + "</span>" : "") +
      (withTools ? '<span class="vstate" hidden></span>' : "") +
      (withTools ? '<input class="lsearch" type="search" placeholder="' + (isConversationList(component) ? TEXT.searchConversations : TEXT.searchRecords) + '" value="' + esc(listKeywords[listKey(component.id)] || "") + '">' : "")
    : "";
  const heading = component.presentation === "list" ? listHeading(component) : (component.title || autoTitle(component));
  const filterRow = component.presentation === "list" && withTools ? attributeFilterBar(component) : "";
  const compact = component.presentation === "number";
  const tip = compact && data.note ? '<span class="tip" tabindex="0" role="img" aria-label="' + esc(showNote(data.note)) + '">' + ICON.info + "</span>" : "";
  return '<header class="head"><h3>' + esc(heading) + "</h3>" + tip + list + tools + "</header>" + filterRow +
    '<div class="body">' + chartHtml(chartView(component, data, withTools), namedSplit(component, data)) + "</div>" +
    (data.note && !compact ? '<p class="note">' + ICON.info + "<span>" + esc(showNote(data.note)) + "</span></p>" : "") +
    (withTools ? '<span class="resize" title="拖动调整大小"></span>' : "");
}

function showNote(note) {
  return String(note || "")
    .split(WORDS.zh.failedNote).join(TEXT.failedNote)
    .split(WORDS.zh.noTimeFilter).join(TEXT.noTimeFilter)
    .split(WORDS.zh.unpricedNote).join(TEXT.unpricedNote);
}
function blank(text) { return '<div class="blank">' + ICON.bar + "<span>" + esc(text) + "</span></div>"; }

function chartHtml(component, data) {
  if (data.loading) return blank(TEXT.loading);
  if (data.error) return blank(data.error);
  if (component.presentation === "number") {
    const value = data.style === "zero" ? 0 : data.value;
    const muted = data.style === "empty" || data.style === "zero" || value == null;
    const range = previewRange || current.filter.range || {};
    const caption = component.measure === "unreplied_count" ? TEXT.now : component.table && !timeOf(component) ? TEXT.allTime : (TEXT[range.preset] || TEXT.chosenTime);
    return '<button type="button" class="metric-btn" data-key="all"><span class="metric' + (muted ? " muted" : "") + '">' + esc(fmt(component.measure, value, data.style, data.unit)) + '</span><span class="caption">' + esc(caption) + "</span></button>";
  }
  if (component.presentation === "pie") return donutHtml(component, data.buckets || []);
  if (component.presentation === "table") return tableHtml(component, data);
  if (component.presentation === "list") return listHtml(component, data);
  if (data.series) return lineHtml(component, data.series);
  if (data.buckets) return barsHtml(component, data.buckets);
  return blank(TEXT.noDisplay);
}

/** The solid line marks zero: the bottom of the chart, or the height in percent given for a chart that goes below it. */
function gridlines(zero) {
  const raised = zero != null && zero < 100;
  return '<i class="gridline" style="top:0"></i><i class="gridline" style="top:33%"></i><i class="gridline" style="top:66%"></i><i class="gridline' + (raised ? "" : " base") + '" style="bottom:0"></i>' +
    (raised ? '<i class="gridline base" style="top:' + zero + '%"></i>' : "");
}
/** "even" leaves no gap between the cells, so each label sits under a point drawn in the middle of its cell. */
function xaxis(labels, even) {
  const step = Math.max(1, Math.ceil(labels.length / 10));
  return '<div class="xaxis' + (even ? " even" : "") + '">' + labels.map(function (label, index) {
    return "<span>" + (index % step === 0 ? esc(axisLabel(label, locale)) : "") + "</span>";
  }).join("") + "</div>";
}

function barsHtml(component, buckets) {
  if (buckets.some(function (bucket) { return bucket.series; })) return groupedBarsHtml(buckets, component);
  const max = Math.max.apply(null, [0].concat(buckets.map(function (bucket) { return Math.abs(bucket.value || 0); })));
  const empty = max === 0;
  const showValues = !empty && buckets.length <= 14;
  const cols = buckets.map(function (bucket) {
    const cls = MEASURE_TONES[component.measure] === "bad" || bucket.value < 0 ? "b bad" : "b";
    const height = empty || bucket.value == null ? 0 : Math.max(2, (Math.abs(bucket.value) / max) * 86);
    const value = fmt(component.measure, bucket.value, bucket.style, bucket.unit);
    return '<button type="button" class="col" data-key="' + esc(bucket.key) + '" title="' + esc(bucket.label + "：" + value) + '">' +
      (showValues ? '<span class="v">' + esc(value) + "</span>" : "") +
      (height ? '<span class="' + cls + '" style="height:' + height + '%"></span>' : "") + "</button>";
  }).join("");
  return '<div class="chart"><div class="plot">' + gridlines() + '<div class="cols">' + cols + "</div></div>" +
    xaxis(buckets.map(function (bucket) { return bucket.label; })) +
    (empty ? '<div class="nodata"><span>' + TEXT.emptyData + '</span></div>' : "") + "</div>";
}

function groupedBarsHtml(buckets, component) {
  // A stack shows parts of one total, so values below zero are drawn side by side instead.
  const belowZero = buckets.some(function (bucket) { return (bucket.series || []).some(function (item) { return item.value < 0; }); });
  const stacked = (component.stacked || stacksTokens(buckets, TOKEN_MEASURES)) && !belowZero;
  const totalMeasure = component.stacked ? component.id + ":g0" : "output_tokens";
  const totalOf = function (bucket) {
    let sum = null;
    (bucket.series || []).forEach(function (item) { if (item.value != null) sum = (sum || 0) + item.value; });
    return sum;
  };
  let max = 0;
  buckets.forEach(function (bucket) {
    if (stacked) {
      const total = totalOf(bucket);
      if (Math.abs(total || 0) > max) max = Math.abs(total);
      return;
    }
    (bucket.series || []).forEach(function (item) { if (Math.abs(item.value || 0) > max) max = Math.abs(item.value); });
  });
  const empty = max === 0;
  const names = (buckets[0] && buckets[0].series) || [];
  const showValues = !empty && buckets.length * (stacked ? 1 : names.length) <= 16;
  const legend = '<div class="series-legend">' + names.map(function (item, index) {
    return '<span><i class="dot" style="background:' + COLORS[index % COLORS.length] + '"></i>' + esc(labelOf(item.key)) + "</span>";
  }).join("") + (stacked ? '<span class="soft">' + TEXT.stackedTotal + "</span>" : "") + "</div>";
  const cols = buckets.map(function (bucket) {
    if (stacked) {
      const total = totalOf(bucket);
      const tip = (bucket.series || []).map(function (item) {
        return labelOf(item.key) + "：" + fmt(item.key, item.value, item.style, item.unit);
      }).concat([TEXT.total + ": " + fmt(totalMeasure, total)]).join("\\n");
      const height = empty || !total ? 0 : Math.max(2, (total / max) * 86);
      const parts = (bucket.series || []).map(function (item, index) {
        if (!item.value) return "";
        return '<button type="button" data-key="' + esc(bucket.key) + '" data-series="' + esc(item.key) + '" title="' + esc(bucket.label + "\\n" + tip) + '" style="height:' + ((item.value / total) * 100) + "%;background:" + COLORS[index % COLORS.length] + '"></button>';
      }).join("");
      return '<div class="col" title="' + esc(bucket.label + "\\n" + tip) + '">' +
        (showValues ? '<span class="v">' + esc(fmt(totalMeasure, total)) + "</span>" : "") +
        (height ? '<div class="stack" style="height:' + height + '%">' + parts + "</div>" : "") + "</div>";
    }
    const bars = (bucket.series || []).map(function (item, index) {
      const height = empty || item.value == null ? 0 : Math.max(2, (Math.abs(item.value) / max) * 86);
      const value = fmt(item.key, item.value, item.style, item.unit);
      return '<button type="button" data-key="' + esc(bucket.key) + '" data-series="' + esc(item.key) + '" title="' + esc(labelOf(item.key) + " · " + bucket.label + "：" + value) + '">' +
        (showValues ? '<span class="v">' + esc(value) + "</span>" : "") +
        (height ? '<i style="height:' + height + '%;background:' + (item.value < 0 ? "var(--bad)" : COLORS[index % COLORS.length]) + '"></i>' : "") + "</button>";
    }).join("");
    return '<div class="col"><div class="bars">' + bars + "</div></div>";
  }).join("");
  return legend + '<div class="chart"><div class="plot">' + gridlines() + '<div class="cols">' + cols + "</div></div>" +
    xaxis(buckets.map(function (bucket) { return bucket.label; })) +
    (empty ? '<div class="nodata"><span>' + TEXT.emptyData + '</span></div>' : "") + "</div>";
}

function lineHtml(component, series) {
  let max = 0;
  let min = 0;
  series.forEach(function (line) { line.points.forEach(function (point) { max = Math.max(max, point.value || 0); min = Math.min(min, point.value || 0); }); });
  const empty = max === 0 && min === 0;
  const scale = (max - min) || 1;
  const first = series[0] ? series[0].points : [];
  const count = first.length;
  // The middle of the area that opens this point, which is also where its label is.
  const xOf = function (index) { return ((index + 0.5) / count) * 100; };
  const yOf = function (value) { return 100 - ((value - min) / scale) * 88; };
  const showValues = !empty && series.length === 1 && count <= 14;
  const shapes = series.map(function (line, index) {
    const drawn = line.points.filter(function (point) { return point.value != null; });
    // With several lines the colour tells them apart, so only their points below zero are marked.
    const color = series.length === 1 && drawn.length && drawn.every(function (point) { return point.value < 0; }) ? "var(--bad)" : COLORS[index % COLORS.length];
    const segments = [];
    let run = [];
    line.points.forEach(function (point, pointIndex) {
      if (point.value == null) { if (run.length) segments.push(run); run = []; return; }
      run.push([xOf(pointIndex), yOf(point.value)]);
    });
    if (run.length) segments.push(run);
    return segments.map(function (segment) {
      const points = segment.map(function (pair) { return pair[0] + "," + pair[1]; }).join(" ");
      const area = series.length === 1 && segment.length > 1
        ? '<polygon fill="' + color + '" fill-opacity=".10" stroke="none" points="' + segment[0][0] + "," + yOf(0) + " " + points + " " + segment[segment.length - 1][0] + "," + yOf(0) + '"/>'
        : "";
      return area + '<polyline fill="none" stroke="' + color + '" points="' + points + '"/>';
    }).join("");
  }).join("");
  const legend = series.length > 1
    ? '<div class="series-legend">' + series.map(function (line, index) {
        return '<span><i class="dot" style="background:' + COLORS[index % COLORS.length] + '"></i>' + esc(seriesName(line)) + "</span>";
      }).join("") + "</div>"
    : "";
  let hits = "";
  if (series.length === 1) {
    hits = '<div class="hits">' + first.map(function (point) {
      return '<button type="button" data-key="' + esc(point.key) + '" data-series="' + esc(series[0].key) + '" title="' + esc(point.label + "：" + fmt(seriesMeasure(component, series[0]), point.value, point.style, point.unit)) + '"></button>';
    }).join("") + "</div>";
    if (!empty) {
      hits += first.map(function (point, pointIndex) {
        if (point.value == null) return "";
        const bad = point.value < 0;
        const value = fmt(seriesMeasure(component, series[0]), point.value, point.style, point.unit);
        return (showValues ? '<span class="lv' + (bad ? " bad" : "") + '" style="left:' + xOf(pointIndex) + "%;top:" + yOf(point.value) + '%">' + esc(value) + "</span>" : "") +
          (bad || showValues ? '<i class="pt' + (bad ? " bad" : "") + '" style="left:' + xOf(pointIndex) + "%;top:" + yOf(point.value) + "%;border-color:" + (bad ? "var(--bad)" : COLORS[0]) + '"></i>' : "");
      }).join("");
    }
  } else if (!empty) {
    hits = series.map(function (line, index) {
      return line.points.map(function (point, pointIndex) {
        if (point.value == null) return "";
        const bad = point.value < 0;
        return '<button type="button" class="pt' + (bad ? " bad" : "") + '" style="left:' + xOf(pointIndex) + "%;top:" + yOf(point.value) + "%;border-color:" + (bad ? "var(--bad)" : COLORS[index % COLORS.length]) + '" data-key="' + esc(point.key) + '" data-series="' + esc(line.key) + '" title="' + esc(seriesName(line) + " · " + point.label + "：" + fmt(seriesMeasure(component, line), point.value, point.style, point.unit)) + '"></button>';
      }).join("");
    }).join("");
  }
  return legend + '<div class="chart"><div class="plot">' + gridlines(yOf(0)) +
    (empty ? "" : '<svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none">' + shapes + "</svg>") +
    hits + "</div>" +
    xaxis(first.map(function (point) { return point.label; }), true) +
    (empty ? '<div class="nodata"><span>' + TEXT.emptyData + '</span></div>' : "") + "</div>";
}

function donutHtml(component, buckets) {
  // A slice is a share of the total, which a value below zero cannot be.
  if (buckets.some(function (bucket) { return bucket.value < 0; })) return blank("饼图不能显示负数，请改用柱状图或表格");
  const total = buckets.reduce(function (sum, bucket) { return sum + (bucket.value || 0); }, 0);
  if (!total) return blank(TEXT.emptyData);
  let cursor = 0;
  const stops = buckets.map(function (bucket, index) {
    const start = cursor;
    cursor += ((bucket.value || 0) / total) * 100;
    return COLORS[index % COLORS.length] + " " + start + "% " + cursor + "%";
  }).join(", ");
  const legend = buckets.map(function (bucket, index) {
    const pct = Math.round(((bucket.value || 0) / total) * 1000) / 10;
    return '<button type="button" data-key="' + esc(bucket.key) + '"><i class="dot" style="background:' + COLORS[index % COLORS.length] + '"></i><span class="lbl">' + esc(bucket.label) + '</span><span class="pct">' + pct + "%</span><b>" + esc(fmt(component.measure, bucket.value, bucket.style, bucket.unit)) + "</b></button>";
  }).join("");
  return '<div class="donut-wrap"><div class="donut" style="background:conic-gradient(' + stops + ')"><div class="hole"><b>' + esc(fmt(component.measure, total)) + '</b><span>' + TEXT.total + '</span></div></div><div class="legend">' + legend + '</div></div>';
}

function textWidth(text) {
  return Array.from(String(text)).reduce(function (sum, char) { return sum + (char.charCodeAt(0) > 255 ? 13 : 8.5); }, 0);
}
function tableHtml(component, data) {
  const rows = data.rows || [];
  if (!rows.length) return blank(component.measure === "unreplied_count" ? TEXT.noUnreplied : TEXT.emptyData);
  const measures = [component.measure].concat(component.measures || []);
  const max = data.most == null ? Math.max.apply(null, [0].concat(rows.map(function (row) { return row.value || 0; }))) : data.most;
  const offset = data.offset || 0;
  const showFill = !component.list_records && max > 0;
  const widths = measures.map(function (measure) {
    return Math.ceil(Math.max.apply(null, [72, textWidth(labelOf(measure))].concat(rows.map(function (row) {
      const item = (row.series || []).filter(function (entry) { return entry.key === measure; })[0] || row;
      return textWidth(fmt(measure, item.value, item.value == null ? "empty" : "value", item.unit));
    }))));
  });
  const cols = (offset + rows.length > 999 ? "34px" : "22px") + " minmax(0, 1fr) " + widths.map(function (width) { return width + "px"; }).join(" ");
  const least = "min-width:" + widths.reduce(function (sum, width) { return sum + width + 10; }, measures.length > 4 ? 218 : 128) + "px";
  const heads = measures.map(function (measure) { return '<span class="val">' + esc(labelOf(measure)) + "</span>"; }).join("");
  return '<div class="table"><div class="thead" style="grid-template-columns:' + cols + ";" + least + '"><span>#</span><span>' + esc(component.table ? component.group_label : component.list_records ? TEXT.records : dimLabel(component.dataset, component.split)) + "</span>" + heads + '</div><div class="tbody" style="' + least + '">' +
    rows.map(function (row, index) {
      const fill = showFill && row.value ? '<i class="fill" style="width:' + ((row.value / max) * 100) + '%"></i>' : "";
      const cells = measures.map(function (measure) {
        const item = (row.series || []).filter(function (entry) { return entry.key === measure; })[0] || row;
        const value = measure === component.measure || item.key === measure ? item.value : null;
        const style = item.style || (value == null ? "empty" : "value");
        return '<button type="button" class="val" data-key="' + esc(row.key) + '" data-series="' + esc(measure) +
          '" data-target="' + esc(row.target || "") + '" data-id="' + esc(row.record_id || "") +
          '" data-thread="' + esc(row.thread_id || "") + '">' +
          esc(fmt(measure, value, value == null ? "empty" : style, item.unit)) + "</button>";
      }).join("");
      return '<div class="trow" style="grid-template-columns:' + cols + '"><span class="rank">' + (offset + index + 1) +
        '</span><button type="button" class="lbl" data-key="' + esc(row.key) + '" data-target="' + esc(row.target || "") +
        '" data-id="' + esc(row.record_id || "") + '" data-thread="' + esc(row.thread_id || "") + '">' + esc(row.label) +
        "</button>" + cells + fill + "</div>";
    }).join("") + "</div>" + (data.total > data.limit ? pagerHtml(data, TEXT.rows, "") : "") + "</div>";
}
function pagerHtml(data, unit, sizes) {
  const offset = data.offset || 0;
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  return '<div class="pager"><span class="num"><b>' + (offset + 1) + "–" + Math.min(offset + data.limit, data.total) + "</b> · " + TEXT.total + " " + data.total.toLocaleString(locale) + " " + unit + "</span>" +
    '<div class="grow"></div>' + sizes +
    '<span class="num">' + (Math.floor(offset / data.limit) + 1) + " / " + pages + "</span>" +
    '<button type="button" data-page="' + (offset - data.limit) + '" title="' + TEXT.prevPage + '"' + (offset <= 0 ? " disabled" : "") + ">" + ICON.prev + "</button>" +
    '<button type="button" data-page="' + (offset + data.limit) + '" title="' + TEXT.nextPage + '"' + (offset + data.limit >= data.total ? " disabled" : "") + ">" + ICON.next + "</button></div>";
}

function softCell(text) {
  return '<span class="soft" title="' + esc(text || "") + '">' + esc(text || "") + "</span>";
}

const LIST_BASE = [
  ["source", "渠道", "96px", function (row) { return softCell(sourceLabel(row.source)); }],
  ["item_status", "编排状态", "88px", function (row) { return "<span>" + badge(ITEM_STATUS, row.item_status, TEXT.noneItem) + "</span>"; }],
  ["run", "最近运行", "148px", function (row) {
    return '<span class="run-cell">' + badge(RUN_STATUS, row.run_status, "—") + (row.run_at ? "<time>" + esc(clock(row.run_at)) + "</time>" : "") + "</span>";
  }],
  ["last_activity", "最近活动", "104px", function (row) { return "<time>" + esc(clock(row.last_activity_at)) + "</time>"; }],
  ["result", "执行结果", "220px", function (row) { return softCell(row.result_summary); }]
];
function baseLabel(id) { return TEXT["col_" + id] || id; }
const COLUMN_SORT = {
  source: "source",
  item_status: "item_status",
  run: "last_run",
  last_activity: "last_activity"
};
const SORTS_DESC = ["last_activity", "last_run"];
function sortOf(component) { return listModel(component).sort || (isConversationList(component) ? "last_activity" : ""); }
function naturalDir(sort) { return SORTS_DESC.indexOf(sort) >= 0 || sort.indexOf("field:") === 0 ? "desc" : "asc"; }
function sortDirOf(component) {
  const dir = listModel(component).sort_dir;
  return dir === "asc" || dir === "desc" ? dir : naturalDir(sortOf(component));
}
function sortHead(component, sort, label, numeric) {
  if (!sort) return '<span class="' + (numeric ? "num" : "") + '" title="' + esc(label) + '">' + esc(label) + "</span>";
  const active = sortOf(component) === sort;
  const dir = active ? sortDirOf(component) : "";
  const hint = active ? (dir === "asc" ? "升序，点击改为降序" : "降序，点击改为升序") : "点击按这一列排序";
  return '<span class="sorter' + (numeric ? " num" : "") + (active ? " on" : "") + '" data-sort="' + esc(sort) + '" title="' + esc(label + "：" + hint) + '">' +
    "<b>" + esc(label) + "</b>" + (active ? (dir === "asc" ? ICON.up : ICON.down) : ICON.sort) + "</span>";
}

function columnWidth(component, id, fallback) {
  const width = (component.column_widths || {})[id];
  return Number.isInteger(width) ? width + "px" : fallback;
}
function headCell(component, id, sort, label, numeric, index) {
  return '<span class="hcell' + (numeric ? " num" : "") + '" data-col="' + esc(id) + '" data-index="' + index + '">' +
    sortHead(component, sort, label, numeric) +
    '<button type="button" class="hmenu" data-hmenu title="列操作">' + ICON.down + "</button>" +
    '<i class="grip" data-grip title="拖动调整列宽，双击恢复"></i></span>';
}

function shownBase(component) {
  return Array.isArray(component.base_columns) ? component.base_columns : LIST_BASE.map(function (column) { return column[0]; });
}

function listColumns(component, data) {
  const oneChannel = Boolean(listScope(component));
  const shown = shownBase(component);
  const present = {};
  const scope = listScope(component);
  (data.fields || []).forEach(function (field) { present[field.key] = fieldLabel(scope, field.key); });
  const attributes = (component.columns || []).filter(function (key) { return present[key]; }).map(function (key) {
    return {
      key: key,
      id: "attr:" + key,
      label: present[key],
      width: columnWidth(component, "attr:" + key, "140px"),
      sort: "attr:" + key,
      cell: function (row) { return softCell(attributeText(scope, key, (row.attributes || {})[key] || "")); }
    };
  });
  const base = LIST_BASE.filter(function (column) {
    if (column[0] === "source" && oneChannel) return false;
    return shown.indexOf(column[0]) >= 0;
  }).map(function (column) {
    return { key: column[0], id: column[0], label: baseLabel(column[0]), width: columnWidth(component, column[0], column[2]), sort: COLUMN_SORT[column[0]] || "", cell: column[3] };
  });
  const source = base.filter(function (column) { return column.key === "source"; });
  const rest = base.filter(function (column) { return column.key !== "source"; });
  // Without one channel in view, fields of several channels can stand side by side.
  const others = oneChannel ? [] : (data.columns || []).filter(function (column) { return column.id.indexOf("attr:") === 0; });
  const fields = others.concat(data.table_fields || []).map(function (field) {
    return {
      key: field.id,
      id: "field:" + field.id,
      label: field.name,
      width: columnWidth(component, "field:" + field.id, "120px"),
      sort: "field:" + field.id,
      numeric: field.numeric === true,
      cell: function (row) {
        const cell = (row.cells || {})[field.id];
        const text = cellText(field, cell);
        return '<span class="soft' + (field.numeric ? " num" : "") + '" title="' + esc(cell && cell.error ? cell.error : text) + '">' + esc(text) + "</span>";
      }
    };
  });
  // Ahead of the last two columns.
  const tail = rest.filter(function (column) { return column.key === "last_activity" || column.key === "result"; });
  return source.concat(attributes, rest.filter(function (column) { return tail.indexOf(column) < 0; }), fields, tail);
}

function listHtml(component, data) {
  if (!isConversationList(component)) return recordListHtml(component, data);
  const oneChannel = Boolean(listScope(component));
  const columns = listColumns(component, data);
  const rows = data.rows || [];
  if (!data.total) return blank(TEXT.emptyConversations);
  const template = "grid-template-columns:" + [columnWidth(component, "title", "260px")].concat(columns.map(function (column) { return column.width; })).join(" ");
  const head = columns.map(function (column, index) {
    return headCell(component, column.id, column.sort, column.label, column.numeric, index + 1);
  }).join("");
  return '<div class="list' + (oneChannel ? " is-one" : "") + '"><div class="lscroll"><div class="lhead" style="' + template + '">' + headCell(component, "title", "title", TEXT.conversation, false, 0) +
    head + '</div><div class="lbody">' +
    rows.map(function (row) {
      return '<button type="button" class="lrow" style="' + template + '" data-key="' + esc(row.key) + '" data-target="thread" data-id="' + esc(row.record_id) + '" title="' + esc(row.label) + '">' +
        '<span class="name">' + (row.unreplied ? '<i title="' + TEXT.unreplied + '"></i>' : "") + esc(row.label) + "</span>" +
        columns.map(function (column) { return column.cell(row); }).join("") + "</button>";
    }).join("") + "</div></div>" +
    pagerHtml(data, TEXT.items, pageSizes(data.limit)) + "</div>";
}

function pageSizes(size) {
  return '<label class="psize">' + TEXT.pageSize + '<select data-page-size>' + [10, 20, 50, 100].map(function (count) {
    return '<option value="' + count + '"' + (count === size ? " selected" : "") + ">" + count + "</option>";
  }).join("") + "</select>" + TEXT.items + "</label>";
}
function recordListHtml(component, data) {
  const primary = ((tableOf(component.table) || {}).fields || [])[0] || { id: "", name: TEXT.records };
  // The first column already shows what identifies the record.
  const columns = (data.columns || []).filter(function (column) { return column.id !== primary.id; });
  const rows = data.rows || [];
  if (!data.total) return blank(TEXT.emptyRecords);
  const template = "grid-template-columns:" + [columnWidth(component, "title", "220px")].concat(columns.map(function (column) { return columnWidth(component, "field:" + column.id, "140px"); })).join(" ");
  return '<div class="list"><div class="lscroll"><div class="lhead" style="' + template + '">' + headCell(component, "title", "field:" + primary.id, primary.name, false, 0) +
    columns.map(function (column, index) { return headCell(component, "field:" + column.id, "field:" + column.id, column.name, column.numeric, index + 1); }).join("") +
    '</div><div class="lbody">' + rows.map(function (row) {
      return '<button type="button" class="lrow" style="' + template + '" data-key="' + esc(row.key) + '" data-target="' + esc(row.target || "") + '" data-id="' + esc(row.record_id || "") + '"' + (row.thread_id ? ' data-thread="' + esc(row.thread_id) + '"' : "") + ">" +
        '<span class="name">' + esc(row.label) + "</span>" +
        columns.map(function (column) {
          const cell = (row.cells || {})[column.id];
          const text = cellText(column, cell);
          return '<span class="soft' + (column.numeric ? " num" : "") + '" title="' + esc(cell && cell.error ? cell.error : text) + '">' + esc(text) + "</span>";
        }).join("") + "</button>";
    }).join("") + "</div></div>" + pagerHtml(data, TEXT.items, pageSizes(data.limit)) + "</div>";
}
function listConditions(component) {
  if (!isConversationList(component)) return "";
  const parts = [];
  const pick = function (table, values, prefix, noneKey) {
    return table.filter(function (row) { return (values || []).indexOf(row[0]) >= 0; }).map(function (row) { return prefix + choiceLabel(row[0], noneKey); });
  };
  parts.push.apply(parts, pick(ITEM_FILTERS, component.item_statuses, "", "noneItem"));
  parts.push.apply(parts, pick(RUN_FILTERS, component.run_statuses, TEXT.runPrefix, "noneRun"));
  if (component.unreplied_only) parts.push(TEXT.unreplied);
  if (component.in_range) parts.push(TEXT.inRange);
  return parts.join(" · ");
}

function bindSearch(card, component) {
  const input = card.querySelector(".lsearch");
  if (!input) return;
  let timer = null;
  input.oninput = function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      listKeywords[listKey(component.id)] = input.value.trim();
      loadPage(card, component, 0);
    }, 300);
  };
}
function writeAttributeFilter(component, key, filter) {
  const next = Object.assign({}, component.attribute_filters || {});
  if (filter) next[key] = filter;
  else delete next[key];
  if (Object.keys(next).length) component.attribute_filters = next;
  else delete component.attribute_filters;
}
function repaintFilterRow(card, component) {
  const row = card.querySelector(".lfilters");
  if (!row) return;
  const open = card.querySelector(".apop");
  const wrap = document.createElement("div");
  wrap.innerHTML = attributeFilterBar(component);
  const next = wrap.firstChild;
  if (!next) {
    row.remove();
    return;
  }
  row.replaceWith(next);
  if (open) {
    const chip = next.querySelector('[data-afilter="' + open.dataset.field + '"]');
    if (chip) chip.classList.add("open");
  }
  bindAttributeFilters(card, component);
}
function commitAttributeFilter(card, component, key, filter) {
  writeAttributeFilter(component, key, filter);
  repaintFilterRow(card, component);
  editView(card, component);
}
function editView(card, component) {
  syncEdits(component);
  paintViewState(card, component);
  loadPage(card, component, 0);
}
function paintViewState(card, component) {
  const node = card.querySelector(".vstate");
  if (!node) return;
  const dirty = Boolean(viewEdits[listKey(component.id)]);
  node.hidden = !dirty;
  node.innerHTML = dirty
    ? '<span class="vlabel" title="筛选和排序只在这里生效，保存后才会写进仪表盘">视图已修改</span>' +
      '<button type="button" data-vreset>还原</button><button type="button" class="save" data-vsave>保存</button>'
    : "";
  if (!dirty) return;
  node.onclick = function (event) { event.stopPropagation(); };
  node.querySelector("[data-vsave]").onclick = function () {
    const saved = savedComponent(component.id);
    if (saved) updateStored(saved, function (item) { setView(item, viewSnapshot(component)); });
    delete viewEdits[listKey(component.id)];
    persist();
    paintViewState(card, component);
  };
  node.querySelector("[data-vreset]").onclick = function () {
    const saved = savedComponent(component.id);
    delete viewEdits[listKey(component.id)];
    if (saved) setView(component, viewSnapshot(saved));
    closeFilterPopovers();
    repaintFilterRow(card, component);
    paintViewState(card, component);
    loadPage(card, component, 0);
  };
}
function closeFilterPopovers() {
  document.querySelectorAll(".apop").forEach(function (node) { node.remove(); });
  document.querySelectorAll(".afilter.open, .hcell.open, .gfilter.open").forEach(function (node) { node.classList.remove("open"); });
}
function boardZone() {
  return (current && current.filter && current.filter.timezone) || localZone;
}
function zoneParts(date, timeZone) {
  const parts = {};
  new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date).forEach(function (part) { parts[part.type] = part.value; });
  return parts;
}
function utcStamp(localValue) {
  if (!localValue) return "";
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2})$/.exec(localValue);
  if (!match) return "";
  const zone = boardZone();
  const wanted = Date.UTC(+match[1], +match[2] - 1, +match[3], +match[4], +match[5]);
  let guess = wanted;
  for (let step = 0; step < 3; step += 1) {
    const parts = zoneParts(new Date(guess), zone);
    const seen = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
    guess += wanted - seen;
  }
  return new Date(guess).toISOString().replace(/\\.\\d{3}Z$/, "Z");
}
function localStamp(value) {
  if (!value) return "";
  const date = new Date(value);
  if (isNaN(date.getTime())) return "";
  const parts = zoneParts(date, boardZone());
  return parts.year + "-" + parts.month + "-" + parts.day + "T" + parts.hour + ":" + parts.minute;
}
function bindAttributeFilters(card, component) {
  const reset = card.querySelector("[data-areset]");
  if (reset) {
    reset.onclick = function (event) {
      event.stopPropagation();
      closeFilterPopovers();
      delete component.attribute_filters;
      repaintFilterRow(card, component);
      editView(card, component);
    };
  }
  card.querySelectorAll("[data-afilter]").forEach(function (button) {
    button.onclick = function (event) {
      event.stopPropagation();
      const key = button.dataset.afilter;
      if (event.target.closest("[data-aclear]")) {
        closeFilterPopovers();
        commitAttributeFilter(card, component, key, null);
        return;
      }
      const open = card.querySelector(".apop");
      const same = open && open.dataset.field === key;
      closeFilterPopovers();
      if (same) return;
      const pop = document.createElement("div");
      pop.className = "apop";
      pop.dataset.field = key;
      pop.onpointerdown = function (press) { press.stopPropagation(); };
      pop.onclick = function (press) { press.stopPropagation(); };
      card.appendChild(pop);
      button.classList.add("open");
      paintAttributePopover(pop, card, component, key);
      placePopover(pop, card, button);
    };
  });
}
function placePopover(pop, card, button) {
  const rect = button.getBoundingClientRect();
  const host = card.getBoundingClientRect();
  const width = pop.offsetWidth || 260;
  const left = Math.min(Math.max(0, rect.left - host.left), Math.max(0, host.width - width - 8));
  pop.style.left = left + "px";
  pop.style.top = (rect.bottom - host.top + 6) + "px";
}
const MATCH_OP = { enum: "是其中之一", text: "包含", number: "介于", date: "在时间段内", datetime: "在时间段内" };
function filterMode(filter) {
  return filter.empty === true ? "empty" : filter.empty === false ? "filled" : "match";
}
function popoverShell(field, body, hint, mode) {
  const ops = [["match", MATCH_OP[field.type] || "包含"], ["empty", "为空"], ["filled", "不为空"]];
  return '<div class="ptitle">' + esc(field.label) + '<select class="pop-op" title="条件">' + ops.map(function (op) {
      return '<option value="' + op[0] + '"' + (op[0] === mode ? " selected" : "") + ">" + op[1] + "</option>";
    }).join("") + "</select></div>" +
    '<div class="pbody">' + body + "</div>" + (hint ? '<div class="phint">' + esc(hint) + "</div>" : "") +
    '<div class="pfoot"><button type="button" data-clear>清除</button><span class="count"></span></div>';
}
function setFootCount(pop, text) {
  const node = pop.querySelector(".count");
  if (node) node.textContent = text || "";
}
function optionRows(choices, selected) {
  return choices.map(function (choice) {
    return '<label class="opt" data-label="' + esc(String(choice.label).toLowerCase()) + '"><input type="checkbox" value="' + esc(choice.value) + '"' +
      (selected.indexOf(choice.value) >= 0 ? " checked" : "") + "><span>" + esc(choice.label) + "</span>" +
      (choice.note ? "<em>" + esc(choice.note) + "</em>" : "") + "</label>";
  }).join("");
}
function bindFinder(pop) {
  const finder = pop.querySelector("[data-find]");
  if (!finder) return;
  finder.oninput = function () {
    const text = finder.value.trim().toLowerCase();
    pop.querySelectorAll(".opt").forEach(function (row) {
      row.hidden = Boolean(text) && row.dataset.label.indexOf(text) < 0;
    });
  };
  setTimeout(function () { finder.focus(); }, 0);
}
function paintAttributePopover(pop, card, component, key) {
  const source = listScope(component);
  const field = fieldMeta(source, key);
  const filter = (component.attribute_filters || {})[key] || {};
  const commit = function (next) { commitAttributeFilter(card, component, key, next); };
  const clearButton = function () { return pop.querySelector("[data-clear]"); };
  const mode = filterMode(filter);
  const paint = function (body, hint) {
    pop.innerHTML = popoverShell(field, body, hint, mode);
    pop.querySelector(".pop-op").onchange = function (event) {
      const next = event.target.value;
      commit(next === "match" ? null : { empty: next === "empty" });
      paintAttributePopover(pop, card, component, key);
    };
  };
  if (mode !== "match") {
    paint('<p class="pnote">只看「' + esc(field.label) + "」" + (mode === "empty" ? "没有填写" : "已经填写") + "的会话。</p>");
    clearButton().onclick = function () {
      commit(null);
      paintAttributePopover(pop, card, component, key);
    };
    return;
  }
  if (field.type === "enum") {
    const finder = field.options.length > 8 ? '<input class="pfield" type="search" data-find placeholder="查找选项">' : "";
    paint(finder + '<div class="opts">' + (field.options.length
      ? optionRows(field.options, filter.any_of || [])
      : '<span class="empty">没有可选项</span>') + "</div>");
    bindFinder(pop);
    const read = function () {
      const chosen = Array.prototype.map.call(pop.querySelectorAll(".opt input:checked"), function (input) { return input.value; });
      setFootCount(pop, chosen.length ? "已选 " + chosen.length + " 项" : "");
      clearButton().disabled = !chosen.length;
      commit(chosen.length ? { any_of: chosen } : null);
    };
    pop.querySelectorAll(".opt input").forEach(function (input) { input.onchange = read; });
    const picked = (filter.any_of || []).length;
    setFootCount(pop, picked ? "已选 " + picked + " 项" : "");
    clearButton().disabled = !picked;
    clearButton().onclick = function () {
      pop.querySelectorAll(".opt input").forEach(function (input) { input.checked = false; });
      read();
    };
    return;
  }
  if (field.type === "date" || field.type === "datetime") {
    const local = field.type === "datetime";
    const kind = local ? "datetime-local" : "date";
    const from = local ? localStamp(filter.from) : (filter.from || "");
    const to = local ? localStamp(filter.to) : (filter.to || "");
    paint('<div class="quick">' + WITHIN.map(function (row) {
        return '<button type="button" data-within="' + row[0] + '"' + (filter.within === row[0] ? ' class="on"' : "") + ">" + (TEXT[row[0]] || row[1]) + "</button>";
      }).join("") + "</div>" +
      '<div class="range">' +
      '<label>从<input class="pfield" type="' + kind + '" data-edge="from" value="' + esc(from) + '"></label>' +
      '<label>到<input class="pfield" type="' + kind + '" data-edge="to" value="' + esc(to) + '"></label></div>',
      local ? "自定义按仪表盘时区，两端都含" : "自定义时两端都含");
    const markWithin = function (within) {
      pop.querySelectorAll("[data-within]").forEach(function (button) { button.classList.toggle("on", button.dataset.within === within); });
    };
    const read = function () {
      const next = {};
      pop.querySelectorAll("[data-edge]").forEach(function (input) {
        const value = local ? utcStamp(input.value) : input.value;
        if (value) next[input.dataset.edge] = value;
      });
      markWithin("");
      clearButton().disabled = !(next.from || next.to);
      commit(next.from || next.to ? next : null);
    };
    pop.querySelectorAll("[data-edge]").forEach(function (input) { input.onchange = read; });
    pop.querySelectorAll("[data-within]").forEach(function (button) {
      button.onclick = function () {
        const within = button.classList.contains("on") ? "" : button.dataset.within;
        pop.querySelectorAll("[data-edge]").forEach(function (input) { input.value = ""; });
        markWithin(within);
        clearButton().disabled = !within;
        commit(within ? { within: within } : null);
      };
    });
    clearButton().disabled = !(filter.from || filter.to || filter.within);
    clearButton().onclick = function () {
      pop.querySelectorAll("[data-edge]").forEach(function (input) { input.value = ""; });
      read();
    };
    return;
  }
  if (field.type === "number") {
    paint('<div class="range"><div class="pair">' +
      '<input class="pfield" type="text" inputmode="decimal" data-edge="min" placeholder="最小" value="' + esc(filter.min || "") + '"><span>–</span>' +
      '<input class="pfield" type="text" inputmode="decimal" data-edge="max" placeholder="最大" value="' + esc(filter.max || "") + '"></div></div>', "两端都含");
    let typing = null;
    const read = function () {
      const next = {};
      let pending = false;
      pop.querySelectorAll("[data-edge]").forEach(function (input) {
        const value = input.value.trim();
        if (!value) return;
        if (!/^-?(?:0|[1-9]\\d*)(?:\\.\\d+)?$/.test(value)) pending = true;
        else next[input.dataset.edge] = value;
      });
      setFootCount(pop, pending ? "请输入数字" : "");
      if (pending) return;
      clearButton().disabled = !(next.min || next.max);
      commit(next.min || next.max ? next : null);
    };
    pop.querySelectorAll("[data-edge]").forEach(function (input) {
      input.oninput = function () { clearTimeout(typing); typing = setTimeout(read, 300); };
    });
    clearButton().disabled = !(filter.min || filter.max);
    clearButton().onclick = function () {
      pop.querySelectorAll("[data-edge]").forEach(function (input) { input.value = ""; });
      read();
    };
    setTimeout(function () { pop.querySelector("[data-edge]").focus(); }, 0);
    return;
  }
  paint(
    '<input class="pfield" type="search" data-contains placeholder="包含的文字" value="' + esc(filter.contains || "") + '">' +
    '<div class="sub">或者选择已有的值</div><div class="opts"><span class="empty">正在读取…</span></div>');
  const box = pop.querySelector(".opts");
  const input = pop.querySelector("[data-contains]");
  const active = function () { return Boolean(input.value.trim()) || Boolean(box.querySelector("input:checked")); };
  let typing = null;
  input.oninput = function () {
    box.querySelectorAll("input").forEach(function (choice) { choice.checked = false; });
    setFootCount(pop, "");
    clearTimeout(typing);
    typing = setTimeout(function () {
      const text = input.value.trim();
      clearButton().disabled = !active();
      commit(text ? { contains: text } : null);
    }, 300);
  };
  clearButton().disabled = !(filter.contains || (filter.any_of || []).length);
  clearButton().onclick = function () {
    input.value = "";
    box.querySelectorAll("input").forEach(function (choice) { choice.checked = false; });
    setFootCount(pop, "");
    clearButton().disabled = true;
    commit(null);
  };
  setTimeout(function () { input.focus(); }, 0);
  api("/api/attribute-values?source=" + encodeURIComponent(source) + "&key=" + encodeURIComponent(key)).then(function (result) {
    if (!pop.isConnected) return;
    const values = Array.isArray(result) ? result : [];
    const chosen = filter.any_of || [];
    box.innerHTML = values.length
      ? optionRows(values.map(function (value) { return { value: value, label: value }; }), chosen)
      : '<span class="empty">还没有出现过的值</span>';
    if (chosen.length) setFootCount(pop, "已选 " + chosen.length + " 项");
    box.querySelectorAll("input").forEach(function (choice) {
      choice.onchange = function () {
        input.value = "";
        const picked = Array.prototype.map.call(box.querySelectorAll("input:checked"), function (item) { return item.value; });
        setFootCount(pop, picked.length ? "已选 " + picked.length + " 项" : "");
        clearButton().disabled = !picked.length;
        commit(picked.length ? { any_of: picked } : null);
      };
    });
  });
}

function bindSort(card, component) {
  card.querySelectorAll(".lhead [data-sort]").forEach(function (head) {
    head.onclick = function (event) {
      event.stopPropagation();
      const sort = head.dataset.sort;
      setSort(card, component, sort, sortOf(component) === sort ? (sortDirOf(component) === "asc" ? "desc" : "asc") : naturalDir(sort));
    };
  });
}
function setSort(card, component, sort, dir) {
  component.sort = sort;
  if (dir === naturalDir(sort)) delete component.sort_dir;
  else component.sort_dir = dir;
  editView(card, component);
}

/** Widths, frozen columns and hidden columns are layout, so they save at once like moving a card. */
function editLayout(component, change) {
  const saved = savedComponent(component.id);
  if (saved) updateStored(saved, change);
  change(component);
  sanitize(component);
  syncEdits(component);
  persist();
}
function reloadList(card, component) {
  repaintFilterRow(card, component);
  paintViewState(card, component);
  loadPage(card, component, listOffsets[listKey(component.id)] || 0);
}
function applyFreeze(card, component) {
  const list = card.querySelector(".list");
  const head = card.querySelector(".lhead");
  if (!list || !head) return;
  const widths = head.style.gridTemplateColumns.split(" ").map(parseFloat);
  const count = Math.min(widths.length, 1 + Math.min(component.frozen_columns || 0, LIST_FROZEN_MAX));
  const lefts = [];
  let left = 0;
  for (let index = 0; index < count; index += 1) {
    lefts.push(left);
    left += widths[index] + 12;
  }
  [head].concat(Array.prototype.slice.call(card.querySelectorAll(".lrow"))).forEach(function (row) {
    Array.prototype.forEach.call(row.children, function (cell, index) {
      const frozen = index < count;
      cell.classList.toggle("frz", frozen);
      cell.classList.toggle("frz-end", frozen && index === count - 1);
      cell.style.left = frozen ? lefts[index] + "px" : "";
    });
  });
  const scroller = list.querySelector(".lscroll");
  const mark = function () { list.classList.toggle("scrolled", scroller.scrollLeft > 0); };
  scroller.onscroll = mark;
  mark();
}
function bindColumnResize(card, component) {
  card.querySelectorAll(".lhead [data-grip]").forEach(function (grip) {
    const cell = grip.parentNode;
    const id = cell.dataset.col;
    grip.onclick = function (event) { event.stopPropagation(); };
    grip.ondblclick = function (event) {
      event.stopPropagation();
      if (!(component.column_widths || {})[id]) return;
      editLayout(component, function (item) {
        if (!item.column_widths) return;
        delete item.column_widths[id];
      });
      reloadList(card, component);
    };
    grip.onpointerdown = function (event) {
      event.preventDefault();
      event.stopPropagation();
      const head = cell.parentNode;
      const index = Array.prototype.indexOf.call(head.children, cell);
      const widths = head.style.gridTemplateColumns.split(" ");
      const startX = event.clientX;
      const start = Math.round(cell.getBoundingClientRect().width);
      let width = start;
      grip.setPointerCapture(event.pointerId);
      grip.classList.add("on");
      card.classList.add("resizing");
      grip.onpointermove = function (move) {
        width = Math.round(Math.min(800, Math.max(60, start + move.clientX - startX)));
        widths[index] = width + "px";
        const template = widths.join(" ");
        head.style.gridTemplateColumns = template;
        card.querySelectorAll(".lrow").forEach(function (row) { row.style.gridTemplateColumns = template; });
        applyFreeze(card, component);
      };
      grip.onpointerup = grip.onpointercancel = function () {
        grip.onpointermove = null;
        grip.onpointerup = null;
        grip.onpointercancel = null;
        grip.classList.remove("on");
        card.classList.remove("resizing");
        if (width === start) return;
        editLayout(component, function (item) {
          item.column_widths = Object.assign({}, item.column_widths || {});
          item.column_widths[id] = width;
        });
      };
    };
  });
}
function bindHeaderMenus(card, component) {
  card.querySelectorAll(".lhead [data-hmenu]").forEach(function (button) {
    button.onclick = function (event) {
      event.stopPropagation();
      const cell = button.parentNode;
      const open = card.querySelector(".hpop");
      const same = open && open.dataset.col === cell.dataset.col;
      closeFilterPopovers();
      if (same) return;
      const pop = document.createElement("div");
      pop.className = "apop hpop";
      pop.dataset.col = cell.dataset.col;
      pop.onpointerdown = function (press) { press.stopPropagation(); };
      pop.onclick = function (press) { press.stopPropagation(); };
      card.appendChild(pop);
      cell.classList.add("open");
      paintHeaderMenu(pop, card, component, cell);
      placePopover(pop, card, button);
    };
  });
}
function paintHeaderMenu(pop, card, component, cell) {
  const id = cell.dataset.col;
  const index = Number(cell.dataset.index);
  const sorter = cell.querySelector("[data-sort]");
  const sort = sorter ? sorter.dataset.sort : "";
  const key = id.indexOf("attr:") === 0 ? id.slice(5) : "";
  const frozen = component.frozen_columns || 0;
  const groups = [];
  if (sort) {
    const active = sortOf(component) === sort ? sortDirOf(component) : "";
    groups.push([
      ["asc", ICON.up, "升序", active === "asc"],
      ["desc", ICON.down, "降序", active === "desc"]
    ]);
  }
  const tools = [];
  if (key && card.querySelector('[data-afilter="' + key + '"]')) tools.push(["filter", ICON.filter, "筛选这一列"]);
  if (index > 0 && index <= LIST_FROZEN_MAX) {
    tools.push(index <= frozen ? ["unfreeze", ICON.pin, "取消冻结"] : ["freeze", ICON.pin, "冻结到这一列"]);
  }
  if ((component.column_widths || {})[id]) tools.push(["width", ICON.width, "恢复默认列宽"]);
  if (tools.length) groups.push(tools);
  // The columns of a view are changed in the view.
  if (index > 0 && !component.view_id) groups.push([["hide", ICON.hide, "隐藏这一列", false, "danger"]]);
  pop.innerHTML = groups.map(function (items) {
    return items.map(function (item) {
      return '<button type="button" class="mi' + (item[3] ? " on" : "") + (item[4] ? " " + item[4] : "") + '" data-mi="' + item[0] + '">' + item[1] + "<span>" + esc(item[2]) + "</span></button>";
    }).join("");
  }).join("<hr>");
  pop.querySelectorAll("[data-mi]").forEach(function (button) {
    button.onclick = function () {
      const action = button.dataset.mi;
      closeFilterPopovers();
      if (action === "asc" || action === "desc") return setSort(card, component, sort, action);
      if (action === "filter") {
        const chip = card.querySelector('[data-afilter="' + key + '"]');
        if (chip) chip.click();
        return;
      }
      editLayout(component, function (item) {
        if (action === "freeze") {
          item.frozen_columns = index;
          item.frozen_columns_rev = 2;
        }
        if (action === "unfreeze") {
          delete item.frozen_columns;
          delete item.frozen_columns_rev;
        }
        if (action === "width" && item.column_widths) delete item.column_widths[id];
        if (action === "hide" && key) item.columns = (item.columns || []).filter(function (column) { return column !== key; });
        if (action === "hide" && id.indexOf("field:") === 0) {
          ["table_fields", "other_attrs"].concat(isConversationList(item) ? [] : "columns").forEach(function (part) {
            if (item[part]) item[part] = item[part].filter(function (field) { return "field:" + field !== id; });
          });
        } else if (action === "hide" && !key) {
          item.base_columns = shownBase(item).filter(function (column) { return column !== id; });
        }
        if (action === "hide" && index <= (item.frozen_columns || 0)) item.frozen_columns -= 1;
      });
      reloadList(card, component);
    };
  });
}

function bindPager(card, component) {
  bindSort(card, component);
  bindHeaderMenus(card, component);
  bindColumnResize(card, component);
  applyFreeze(card, component);
  card.querySelectorAll("[data-page]").forEach(function (button) {
    button.onclick = function (event) {
      event.stopPropagation();
      loadPage(card, component, Number(button.dataset.page));
    };
  });
  const size = card.querySelector("[data-page-size]");
  if (!size) return;
  size.onclick = function (event) { event.stopPropagation(); };
  size.onchange = function () {
    const value = Number(size.value);
    const target = current.components.filter(function (item) { return item.id === component.id; })[0] || component;
    if (value === 20) delete target.page_size;
    else target.page_size = value;
    if (target !== component) {
      if (value === 20) delete component.page_size;
      else component.page_size = value;
    }
    persist();
    loadPage(card, component, 0);
  };
}

/** "waiting" says the card shows no rows yet, so a problem has to be written on it. */
async function loadPage(card, component, offset, waiting) {
  const key = listKey(component.id);
  listOffsets[key] = Math.max(0, offset);
  const ticket = (listTickets[key] = (listTickets[key] || 0) + 1);
  const keyword = listKeywords[key] || "";
  const result = await api("/api/list", "POST", Object.assign({
    component_id: component.id,
    offset: listOffsets[key],
    filters: keyword ? { title: keyword } : {}
  }, draft()));
  if (listTickets[key] !== ticket || !card.isConnected) return;
  if (result.rebuilding) return;
  if (result.error) {
    if (waiting) card.querySelector(".body").innerHTML = blank(result.error);
    else toast(result.error);
    return;
  }
  listOffsets[key] = result.offset || 0;
  card.querySelector(".body").innerHTML = chartHtml(chartView(component, result, true), result);
  bindChart(card, component);
  bindPager(card, component);
}

function bindChart(card, component) {
  const body = card.querySelector(".body");
  if (!body) return;
  body.querySelectorAll("[data-key]").forEach(function (node) {
    node.onclick = function (event) {
      event.stopPropagation();
      if (node.dataset.target && node.dataset.id && window.regenic) {
        window.regenic.openRecord({ target: node.dataset.target, record_id: node.dataset.id, thread_id: node.dataset.thread || undefined });
        return;
      }
      openDetail(component, node.dataset.key, node.dataset.series || "", (GROUPS[component.id] || {})[node.dataset.key]);
    };
  });
}

const narrow = window.matchMedia("(max-width: 760px)");
function fits(id, x, y, w, h) {
  if (x < 0 || y < 0 || w < 3 || h < 2 || x + w > 12) return false;
  return current.layout.every(function (cell) {
    if (cell.component_id === id) return true;
    return x + w <= cell.x || cell.x + cell.w <= x || y + h <= cell.y || cell.y + cell.h <= y;
  });
}
function freeSlot(w, h) {
  for (let y = 0; y < 200; y += 1) {
    for (let x = 0; x + w <= 12; x += 1) {
      if (fits("", x, y, w, h)) return { x: x, y: y };
    }
  }
  return { x: 0, y: 0 };
}
function drag(handle, card, onMove) {
  handle.onpointerdown = function (event) {
    if (event.button !== 0 || narrow.matches || (handle.classList.contains("head") && event.target.closest("button, input"))) return;
    event.preventDefault();
    event.stopPropagation();
    const start = { px: event.clientX, py: event.clientY };
    const colWidth = ($("#canvas").getBoundingClientRect().width - 56 + GAP) / 12;
    let moved = false;
    handle.setPointerCapture(event.pointerId);
    card.classList.add("dragging");
    handle.onpointermove = function (move) {
      const dx = Math.round((move.clientX - start.px) / colWidth);
      const dy = Math.round((move.clientY - start.py) / (ROW + GAP));
      if (onMove(dx, dy)) moved = true;
    };
    handle.onpointerup = function () {
      handle.onpointermove = null;
      handle.onpointerup = null;
      card.classList.remove("dragging");
      onMove.commit();
      if (moved) persist();
    };
  };
}
function bindMove(card, cell) {
  const origin = {};
  const move = function (dx, dy) {
    if (origin.x === undefined) { origin.x = cell.x; origin.y = cell.y; }
    const x = origin.x + dx;
    const y = origin.y + dy;
    if ((x === cell.x && y === cell.y) || !fits(cell.component_id, x, y, cell.w, cell.h)) return false;
    cell.x = x; cell.y = y;
    place(card, cell);
    return true;
  };
  move.commit = function () { delete origin.x; delete origin.y; };
  drag(card.querySelector(".head"), card, move);
  const size = {};
  const resize = function (dx, dy) {
    if (size.w === undefined) { size.w = cell.w; size.h = cell.h; }
    const w = size.w + dx;
    const h = size.h + dy;
    if ((w === cell.w && h === cell.h) || !fits(cell.component_id, cell.x, cell.y, w, h)) return false;
    cell.w = w; cell.h = h;
    place(card, cell);
    return true;
  };
  resize.commit = function () { delete size.w; delete size.h; };
  drag(card.querySelector(".resize"), card, resize);
}

function removeComponent(component) {
  const before = { components: current.components.slice(), layout: current.layout.map(function (cell) { return Object.assign({}, cell); }) };
  const board = current;
  delete viewEdits[listKey(component.id)];
  current.components = current.components.filter(function (item) { return item.id !== component.id; });
  current.layout = current.layout.filter(function (cell) { return cell.component_id !== component.id; });
  persist();
  query();
  toast("已移除「" + (component.title || autoTitle(component)) + "」", "撤销", function () {
    board.components = before.components;
    board.layout = before.layout;
    if (current === board) { persist(); query(); }
  });
}

function openPanel(id) {
  $("#scrim").classList.add("on");
  $(id).classList.add("on");
}
function closePanels() {
  $("#scrim").classList.remove("on");
  $("#drawer").classList.remove("on");
  $("#sheet").classList.remove("on");
}
$("#scrim").onclick = closePanels;


function openDrawer(component, preset) {
  creating = !component;
  draftComponent = component || preset ? JSON.parse(JSON.stringify(component || preset)) : {
    id: "c" + Date.now().toString(16),
    title: "",
    dataset: "work_runs",
    measure: "run_count",
    presentation: "number"
  };
  sanitize(draftComponent);
  // Generated titles used to be saved as if they had been typed.
  if (draftComponent.table && draftComponent.presentation !== "list" && draftComponent.title === autoTitle(draftComponent)) draftComponent.title = "";
  sources = null;
  $("#drawer-title").textContent = creating ? TEXT.add : TEXT.edit;
  $("#d-delete").hidden = creating;
  $("#d-apply").textContent = creating ? TEXT.addToBoard : TEXT.doneAction;
  paintDrawer();
  openPanel("#drawer");
}
function paintDrawer() {
  const type = draftComponent.presentation;
  document.querySelectorAll("#types button").forEach(function (button) {
    button.classList.toggle("on", button.dataset.type === type);
    button.onclick = function () {
      const before = draftComponent.presentation;
      if (button.dataset.type === before) return;
      const conversations = isConversationList(draftComponent);
      draftComponent.presentation = button.dataset.type;
      if (button.dataset.type === "list") pickList(draftComponent, draftComponent.table || LIST_TABLE, draftComponent.view_id);
      else if (before === "list" && conversations && !draftComponent.view_id) delete draftComponent.table;
      else if (before === "list") draftComponent.count_all = true;
      sanitize(draftComponent);
      paintDrawer();
    };
  });
  const isList = type === "list";
  const fromTable = Boolean(draftComponent.table) && !isList;
  $("#f-origin").hidden = isList;
  document.querySelectorAll("#d-origin button").forEach(function (button) {
    button.classList.toggle("on", (button.dataset.v === "table") === fromTable);
    button.onclick = function () {
      if ((button.dataset.v === "table") === fromTable) return;
      if (fromTable) {
        const fresh = { id: draftComponent.id, title: "", dataset: "work_runs", measure: "run_count", presentation: type };
        draftComponent = fresh;
      } else {
        draftComponent.title = "";
        pickTable(draftComponent, "work_runs");
      }
      sanitize(draftComponent);
      paintDrawer();
    };
  });
  document.querySelector('#types [data-type="list"]').hidden = false;
  $("#f-table").hidden = !fromTable && !isList;
  if (fromTable) {
    ["measure", "mode", "split", "grain", "list", "lsource", "lfields", "lsort", "lrange", "litem", "lrun"].forEach(function (name) { $("#f-" + name).hidden = true; });
    $("#f-title").hidden = false;
    $("#d-title").value = draftComponent.title || "";
    $("#d-title").placeholder = autoTitle(draftComponent);
    paintTableDrawer();
    schedulePreview();
    return;
  }
  const groups = {};
  MEASURES.forEach(function (row) {
    if (type === "pie" && !row[3]) return;
    (groups[row[2]] = groups[row[2]] || []).push(row);
  });
  const multi = type === "bar" || type === "line" || (type === "table" && !draftComponent.list_records);
  $("#d-measure").hidden = multi;
  $("#d-measures").hidden = !multi;
  $("#d-measure-hint").hidden = !multi;
  $("#d-measure-hint").textContent = type === "table" ? "可以多选，每个指标一列" : "同一类才能一起选";
  if (multi) paintMeasureChecks(groups);
  else {
    $("#d-measure").innerHTML = Object.keys(groups).map(function (dataset) {
      return '<optgroup label="' + DATASET_LABEL[dataset] + '">' + groups[dataset].map(function (row) {
        return '<option value="' + row[0] + '">' + row[1] + "</option>";
      }).join("") + "</optgroup>";
    }).join("");
    $("#d-measure").value = draftComponent.measure;
  }
  const dims = DIMS[draftComponent.dataset] || [];
  $("#d-split").innerHTML = (type === "line" ? '<option value="">不拆分（一条线）</option>' : "") + dims.map(function (dim) {
    return '<option value="' + dim[0] + '">' + dim[1] + "</option>";
  }).join("");
  $("#d-split").value = draftComponent.split || "";
  $("#d-list").checked = draftComponent.list_records === true;
  $("#d-title").value = draftComponent.title || "";
  $("#d-title").placeholder = labelOf(draftComponent.measure);
  $("#f-measure").hidden = isList;
  $("#f-mode").hidden = type !== "bar";
  $("#f-split").hidden = isList || type === "number" || (type === "bar" && !draftComponent.split) || (type === "table" && draftComponent.list_records);
  $("#f-grain").hidden = !(type === "line" || (type === "bar" && !draftComponent.split));
  $("#f-list").hidden = type !== "table";
  const conversations = isList && isConversationList(draftComponent);
  $("#f-title").hidden = conversations;
  $("#f-lsource").hidden = !conversations;
  $("#f-lfields").hidden = !conversations || Boolean(draftComponent.view_id);
  $("#f-lsort").hidden = !conversations || Boolean(draftComponent.view_id);
  $("#f-lrange").hidden = !conversations;
  $("#f-litem").hidden = !conversations;
  $("#f-lrun").hidden = !conversations;
  if (type === "line" && (draftComponent.measures || []).length) $("#f-split").hidden = true;
  if (isList) {
    paintListDrawer();
    if (!conversations) $("#d-title").placeholder = listHeading(Object.assign({}, draftComponent, { title: "" }));
  }
  if (conversations) {
    paintSources();
    paintPills("#d-litem", labeledChoices(ITEM_FILTERS, "noneItem"), "item_statuses");
    paintPills("#d-lrun", labeledChoices(RUN_FILTERS, "noneRun"), "run_statuses");
    $("#d-lrange").checked = draftComponent.in_range === true;
    $("#d-lunreplied").checked = draftComponent.unreplied_only === true;
    paintFields();
    paintSort();
  }
  document.querySelectorAll("#d-mode button").forEach(function (button) {
    button.classList.toggle("on", button.dataset.v === (draftComponent.split ? "split" : "grain"));
  });
  document.querySelectorAll("#d-grain button").forEach(function (button) {
    button.classList.toggle("on", button.dataset.v === (draftComponent.grain || "day"));
  });
  schedulePreview();
}
function sanitize(component) {
  if (component.presentation === "list" && !isConversationList(component)) return sanitizeRecordList(component);
  if (component.presentation === "list") Object.assign(component, listModel(component));
  else if (component.table) return sanitizeTable(component);
  if (component.presentation === "list") {
    component.dataset = "conversations";
    component.measure = LIST_MEASURE;
    delete component.split; delete component.grain; delete component.list_records; delete component.measures;
    if (!component.sort) component.sort = "last_activity";
    if (!component.source) delete component.source;
    if (Array.isArray(component.columns)) {
      const seen = {};
      component.columns = component.columns.filter(function (key) {
        if (typeof key !== "string" || !/^[a-z][a-z0-9_]{0,31}$/.test(key) || seen[key]) return false;
        seen[key] = true;
        return true;
      }).slice(0, 8);
      if (!component.columns.length) delete component.columns;
    } else {
      delete component.columns;
    }
    // A list made here starts with what the runs of a conversation add up to.
    if (component.base_columns_rev !== LIST_COLUMNS_REV) {
      component.table_fields = LIST_RUN_FIELDS.filter(function (id) { return fieldOf(LIST_TABLE, id); });
      component.base_columns_rev = LIST_COLUMNS_REV;
    }
    if (Array.isArray(component.base_columns)) {
      const known = LIST_BASE.map(function (column) { return column[0]; });
      component.base_columns = known.filter(function (key) { return component.base_columns.indexOf(key) >= 0; });
      if (component.base_columns.length === known.length) delete component.base_columns;
    } else {
      delete component.base_columns;
    }
    const fields = (component.table_fields || []).filter(function (id, index, all) { return all.indexOf(id) === index; }).slice(0, LIST_FIELDS_MAX);
    if (fields.length) component.table_fields = fields;
    else delete component.table_fields;
    if (!component.in_range) delete component.in_range;
    if (!component.unreplied_only) delete component.unreplied_only;
    if (!(component.item_statuses || []).length) delete component.item_statuses;
    if (!(component.run_statuses || []).length) delete component.run_statuses;
    const shown = component.columns || [];
    const filters = {};
    Object.keys(component.attribute_filters || {}).forEach(function (key) {
      if (shown.indexOf(key) >= 0) filters[key] = component.attribute_filters[key];
    });
    if (Object.keys(filters).length) component.attribute_filters = filters;
    else delete component.attribute_filters;
    if ((/^attr:/.test(component.sort || "") && shown.indexOf(component.sort.slice(5)) < 0) || (/^field:/.test(component.sort || "") && fields.concat(component.other_attrs || []).indexOf(component.sort.slice(6)) < 0 && !component.view_id)) {
      component.sort = "last_activity";
      delete component.sort_dir;
    }
    if (component.sort === "source" && component.source) {
      component.sort = "last_activity";
      delete component.sort_dir;
    }
    if (component.sort_dir && component.sort_dir === naturalDir(sortOf(component))) delete component.sort_dir;
    const base = shownBase(component);
    const widths = {};
    Object.keys(component.column_widths || {}).forEach(function (id) {
      const width = component.column_widths[id];
      const shownColumn = id === "title" || base.indexOf(id) >= 0 || (id.indexOf("attr:") === 0 && shown.indexOf(id.slice(5)) >= 0) || (id.indexOf("field:") === 0 && fields.concat(component.other_attrs || []).indexOf(id.slice(6)) >= 0);
      if (shownColumn && Number.isInteger(width)) widths[id] = Math.min(800, Math.max(60, width));
    });
    if (Object.keys(widths).length) component.column_widths = widths;
    else delete component.column_widths;
    const frozen = Number(component.frozen_columns) || 0;
    if (frozen > 0) {
      component.frozen_columns = Math.min(LIST_FROZEN_MAX, Math.floor(frozen));
      component.frozen_columns_rev = 2;
    } else {
      delete component.frozen_columns;
      delete component.frozen_columns_rev;
    }
    return;
  }
  if (component.measure === LIST_MEASURE) component.measure = "run_count";
  delete component.sort; delete component.source; delete component.columns; delete component.base_columns; delete component.base_columns_rev; delete component.page_size; delete component.in_range;
  delete component.unreplied_only; delete component.item_statuses; delete component.run_statuses; delete component.attribute_filters; delete component.sort_dir;
  delete component.column_widths; delete component.frozen_columns; delete component.frozen_columns_rev; delete component.table_fields; delete component.other_attrs; delete component._model;
  delete component.view_id; delete component.time_field; delete component.filter;
  if (component.presentation === "bar" || component.presentation === "line" || (component.presentation === "table" && !component.list_records)) {
    const allowed = comparableWith(component);
    const seen = {};
    component.measures = (component.measures || []).filter(function (key) {
      if (allowed.indexOf(key) < 0 || key === component.measure || seen[key]) return false;
      seen[key] = true;
      return true;
    }).slice(0, component.presentation === "table" ? allowed.length : 3);
    if (!component.measures.length) delete component.measures;
    if (component.presentation === "line" && component.measures) delete component.split;
  } else {
    delete component.measures;
  }
  component.dataset = datasetOf(component.measure);
  const dims = DIMS[component.dataset];
  const validSplit = dims.some(function (dim) { return dim[0] === component.split; });
  if (!validSplit) delete component.split;
  if (component.presentation === "pie" && !additive(component.measure)) {
    component.measure = component.dataset === "conversations" ? "unanswered_count" : "run_count";
    component.dataset = datasetOf(component.measure);
  }
  if (component.presentation === "number") { delete component.split; delete component.grain; delete component.list_records; }
  if (component.presentation === "pie") {
    delete component.grain; delete component.list_records;
    if (!component.split) component.split = DIMS[component.dataset][0][0];
  }
  if (component.presentation === "bar") {
    delete component.list_records;
    if (component.split) delete component.grain;
    else if (!component.grain) component.grain = "day";
  }
  if (component.presentation === "line") {
    delete component.list_records;
    if (!component.grain) component.grain = "day";
  }
  if (component.presentation === "table") {
    delete component.grain;
    if (component.list_records) delete component.split;
    else if (!component.split) component.split = DIMS[component.dataset][0][0];
  }
}
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async function () {
    const component = storedList(JSON.parse(JSON.stringify(draftComponent)));
    dropUnfinished(component);
    if (component.presentation !== "list") component.title = component.title || autoTitle(component);
    const board = draft();
    board.components = [component];
    board.layout = [{ component_id: component.id, x: 0, y: 0, w: 12, h: 4 }];
    const result = await api("/api/query", "POST", board);
    const data = result.error ? { error: result.error } : ((result.components || [])[0] || {}).result || {};
    $("#preview").style.height = component.presentation === "list" ? "320px" : "";
    $("#preview").innerHTML = cardHtml(listModel(component), data, false);
  }, 200);
}
function compareTitle(component) {
  const names = [component.measure].concat(component.measures || []).map(labelOf);
  return names.length > 4 ? names.slice(0, 3).join(" · ") + " 等 " + names.length + " 项" : names.join(" · ");
}
function chosenMeasures() {
  return [draftComponent.measure].concat(draftComponent.measures || []);
}
function paintMeasureChecks(groups) {
  const chosen = chosenMeasures();
  const box = $("#d-measures");
  box.innerHTML = Object.keys(groups).map(function (dataset) {
    return '<div class="group">' + DATASET_LABEL[dataset] + "</div>" + groups[dataset].map(function (row) {
      return '<label class="toggle"><input type="checkbox" data-measure="' + row[0] + '"' +
        (chosen.indexOf(row[0]) >= 0 ? " checked" : "") + ">" + esc(row[1]) + "</label>";
    }).join("");
  }).join("");
  box.querySelectorAll("input").forEach(function (input) {
    input.onchange = function () {
      const before = compareTitle(draftComponent);
      const key = input.dataset.measure;
      const current = chosenMeasures();
      let next;
      if (input.checked && comparableWith(draftComponent).indexOf(key) < 0) next = [key];
      else next = MEASURES.map(function (row) { return row[0]; }).filter(function (measure) {
        if (measure === key) return input.checked;
        return current.indexOf(measure) >= 0;
      });
      if (!next.length) {
        input.checked = true;
        return;
      }
      const single = labelOf(draftComponent.measure);
      draftComponent.measure = next[0];
      if (next.length > 1) draftComponent.measures = next.slice(1);
      else delete draftComponent.measures;
      if (!draftComponent.title || draftComponent.title === single || draftComponent.title === before) {
        draftComponent.title = next.length > 1 ? compareTitle(draftComponent) : "";
      }
      sanitize(draftComponent);
      paintDrawer();
    };
  });
}
$("#d-measure").onchange = function (event) {
  const previousLabel = labelOf(draftComponent.measure);
  draftComponent.measure = event.target.value;
  if (draftComponent.title === previousLabel) draftComponent.title = "";
  sanitize(draftComponent);
  paintDrawer();
};
document.querySelectorAll("#d-mode button").forEach(function (button) {
  button.onclick = function () {
    if (button.dataset.v === "split") { draftComponent.split = DIMS[draftComponent.dataset][0][0]; delete draftComponent.grain; }
    else { delete draftComponent.split; draftComponent.grain = "day"; }
    paintDrawer();
  };
});
document.querySelectorAll("#d-grain button").forEach(function (button) {
  button.onclick = function () { draftComponent.grain = button.dataset.v; paintDrawer(); };
});
$("#d-split").onchange = function (event) {
  if (event.target.value) draftComponent.split = event.target.value;
  else delete draftComponent.split;
  paintDrawer();
};
$("#d-list").onchange = function (event) {
  draftComponent.list_records = event.target.checked;
  sanitize(draftComponent);
  paintDrawer();
};
let sources = null;
async function paintSources() {
  const select = $("#d-lsource");
  const fill = function () {
    const values = (sources || []).slice();
    if (draftComponent.source && values.indexOf(draftComponent.source) < 0) values.push(draftComponent.source);
    select.innerHTML = '<option value="">' + TEXT.allChannels + "</option>" + values.map(function (value) {
      return '<option value="' + esc(value) + '">' + esc(sourceLabel(value)) + "</option>";
    }).join("");
    select.value = draftComponent.source || "";
  };
  fill();
  if (sources) return;
  sources = await loadNames();
  if (draftComponent && draftComponent.presentation === "list") {
    fill();
    paintFields();
  }
}
$("#d-lsource").onchange = function (event) {
  if (event.target.value) draftComponent.source = event.target.value;
  else delete draftComponent.source;
  delete draftComponent.columns;
  delete draftComponent.attribute_filters;
  if (/^attr:/.test(draftComponent.sort || "") || (draftComponent.sort === "source" && draftComponent.source)) {
    draftComponent.sort = "last_activity";
    delete draftComponent.sort_dir;
  }
  paintFields();
  paintSort();
  schedulePreview();
};
/** Fields people added come first. Those a list already shows in a column of its own are left out. */
function listFieldChoices(picked) {
  const covered = ["display_name", "id", "channel", "last_activity_at"];
  const all = ((tableOf(LIST_TABLE) || {}).fields || []).filter(function (field) { return covered.indexOf(field.id) < 0 && field.id.indexOf("attr:") !== 0; });
  const own = all.filter(function (field) { return !field.system; });
  const lost = picked.filter(function (id) { return !all.some(function (field) { return field.id === id; }); }).map(function (id) {
    return fieldOf(LIST_TABLE, id) || { id: id, name: lostName(LIST_TABLE + "/" + id, "字段") };
  });
  return lost.concat(inOrder(own.concat(all.filter(function (field) { return field.system; }))));
}
let fieldTicket = 0;
async function paintFields() {
  const section = $("#f-lfields");
  const box = $("#d-lfields");
  const ticket = (fieldTicket += 1);
  if (!draftComponent || draftComponent.presentation !== "list") {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  const source = listScope(draftComponent);
  const render = function (fields, pending) {
    const shown = shownBase(draftComponent);
    const chosen = draftComponent.columns || [];
    const base = LIST_BASE.filter(function (column) { return !(source && column[0] === "source"); });
    let html = '<div class="group">通用</div>' + base.map(function (column) {
      return '<label class="toggle"><input type="checkbox" data-base="' + column[0] + '"' +
        (shown.indexOf(column[0]) >= 0 ? " checked" : "") + ">" + esc(baseLabel(column[0])) + "</label>";
    }).join("");
    if (source) {
      html += '<div class="group">' + esc(sourceLabel(source)) + "</div>";
      if (pending) html += '<span class="empty">正在读取这个渠道的字段</span>';
      else if (!fields.length) html += '<span class="empty">这个渠道还没有自己的字段</span>';
      else html += fields.map(function (field) {
        return '<label class="toggle"><input type="checkbox" data-attr="' + esc(field.key) + '"' +
          (chosen.indexOf(field.key) >= 0 ? " checked" : "") + ">" + esc(fieldLabel(source, field.key)) + "</label>";
      }).join("");
    }
    const picked = draftComponent.table_fields || [];
    const choices = listFieldChoices(picked);
    const boxes = function (list) {
      return list.map(function (field) {
        const on = picked.indexOf(field.id) >= 0;
        return '<label class="toggle"><input type="checkbox" data-table-field="' + esc(field.id) + '"' + (on ? " checked" : picked.length >= LIST_FIELDS_MAX ? " disabled" : "") + ">" + esc(field.name) + "</label>";
      }).join("");
    };
    // A helper that is already shown stays in sight.
    const tucked = choices.filter(function (field) { return field.helper && picked.indexOf(field.id) < 0; });
    html += '<div class="group">会话表的字段</div>' + boxes(choices.filter(function (field) { return tucked.indexOf(field) < 0; })) +
      (tucked.length ? '<details class="tucked"><summary>中间字段（' + tucked.length + "）</summary>" + boxes(tucked) + "</details>" : "") + '<div><button class="text-link" style="margin:0" data-open-table type="button">打开「会话」表，添加查找引用或公式</button></div>';
    box.innerHTML = html;
    box.querySelector("[data-open-table]").onclick = function () { openTables(LIST_TABLE); };
    box.querySelectorAll("input[data-table-field]").forEach(function (input) {
      input.onchange = function () {
        const id = input.dataset.tableField;
        draftComponent.table_fields = (draftComponent.table_fields || []).filter(function (item) { return item !== id; }).concat(input.checked ? id : []);
        sanitize(draftComponent);
        render(fields, pending);
        paintSort();
        schedulePreview();
      };
    });
    box.querySelectorAll("input[data-base]").forEach(function (input) {
      input.onchange = function () {
        const current = shownBase(draftComponent);
        const next = LIST_BASE.map(function (column) { return column[0]; }).filter(function (key) {
          if (key === input.dataset.base) return input.checked;
          return current.indexOf(key) >= 0;
        });
        if (next.length === LIST_BASE.length) delete draftComponent.base_columns;
        else draftComponent.base_columns = next;
        schedulePreview();
      };
    });
    box.querySelectorAll("input[data-attr]").forEach(function (input) {
      input.onchange = function () {
        const next = fields.map(function (field) { return field.key; }).filter(function (key) {
          if (key === input.dataset.attr) return input.checked;
          return (draftComponent.columns || []).indexOf(key) >= 0;
        });
        if (!input.checked) writeAttributeFilter(draftComponent, input.dataset.attr, null);
        if (!input.checked && draftComponent.sort === "attr:" + input.dataset.attr) {
          draftComponent.sort = "last_activity";
          delete draftComponent.sort_dir;
        }
        if (next.length) draftComponent.columns = next;
        else delete draftComponent.columns;
        paintSort();
        schedulePreview();
      };
    });
  };
  render([], Boolean(source));
  if (!source) return;
  const result = await api("/api/attributes?source=" + encodeURIComponent(source));
  if (ticket !== fieldTicket || !draftComponent || listScope(draftComponent) !== source) return;
  render(orderFields(source, Array.isArray(result) ? result : []), false);
}
function sortChoices(component) {
  const source = listScope(component);
  const base = [
    ["last_activity", "最近活动"],
    ["last_run", "最近运行"],
    ["title", "会话名称"]
  ];
  if (!source) base.push(["source", "渠道"]);
  base.push(["item_status", "编排状态"]);
  (component.columns || []).forEach(function (key) {
    if (source) base.push(["attr:" + key, fieldLabel(source, key)]);
  });
  (component.table_fields || []).forEach(function (id) { base.push(["field:" + id, (fieldOf(LIST_TABLE, id) || { name: lostName(LIST_TABLE + "/" + id, "字段") }).name]); });
  return base;
}
function paintSort() {
  const choices = sortChoices(draftComponent);
  const sort = sortOf(draftComponent);
  $("#d-lsort").innerHTML = choices.map(function (choice) {
    return '<option value="' + esc(choice[0]) + '">' + esc(choice[1]) + "</option>";
  }).join("");
  $("#d-lsort").value = choices.some(function (choice) { return choice[0] === sort; }) ? sort : "last_activity";
  const dir = sortDirOf(draftComponent);
  document.querySelectorAll("#d-ldir button").forEach(function (button) {
    button.classList.toggle("on", button.dataset.v === dir);
  });
}
$("#d-lsort").onchange = function (event) {
  draftComponent.sort = event.target.value;
  delete draftComponent.sort_dir;
  paintSort();
  schedulePreview();
};
document.querySelectorAll("#d-ldir button").forEach(function (button) {
  button.onclick = function () {
    const sort = sortOf(draftComponent);
    if (button.dataset.v === naturalDir(sort)) delete draftComponent.sort_dir;
    else draftComponent.sort_dir = button.dataset.v;
    paintSort();
    schedulePreview();
  };
});
function paintPills(selector, table, field) {
  const chosen = draftComponent[field] || [];
  $(selector).innerHTML = table.map(function (row) {
    return '<button type="button" data-v="' + row[0] + '" class="' + (chosen.indexOf(row[0]) >= 0 ? "on" : "") + '">' + esc(row[1]) + "</button>";
  }).join("");
  $(selector).querySelectorAll("button").forEach(function (button) {
    button.onclick = function () {
      const next = (draftComponent[field] || []).slice();
      const at = next.indexOf(button.dataset.v);
      if (at >= 0) next.splice(at, 1);
      else next.push(button.dataset.v);
      if (next.length) draftComponent[field] = next;
      else delete draftComponent[field];
      paintPills(selector, table, field);
      schedulePreview();
    };
  });
}
$("#d-lunreplied").onchange = function (event) {
  if (event.target.checked) draftComponent.unreplied_only = true;
  else delete draftComponent.unreplied_only;
  schedulePreview();
};
$("#d-lrange").onchange = function (event) {
  if (event.target.checked) draftComponent.in_range = true;
  else delete draftComponent.in_range;
  schedulePreview();
};
$("#d-title").oninput = function (event) { draftComponent.title = event.target.value; schedulePreview(); };
$("#d-delete").onclick = function () {
  closePanels();
  removeComponent(draftComponent);
};
$("#d-apply").onclick = function () {
  // Conversation lists are headed by their channel. A title they were saved with is left as it is.
  if (isConversationList(draftComponent)) draftComponent.title = draftComponent.title || "";
  else if (draftComponent.presentation === "list") draftComponent.title = $("#d-title").value.trim();
  else draftComponent.title = $("#d-title").value.trim() || (draftComponent.table ? "" : autoTitle(draftComponent));
  sanitize(draftComponent);
  dropUnfinished(draftComponent);
  draftComponent = storedList(draftComponent);
  resetListPage(draftComponent.id);
  delete viewEdits[listKey(draftComponent.id)];
  if (creating) {
    const list = draftComponent.presentation === "list";
    const w = draftComponent.presentation === "number" ? 3 : list ? 12 : 6;
    const h = draftComponent.presentation === "number" ? 2 : list ? 8 : 5;
    const slot = freeSlot(w, h);
    current.components.push(draftComponent);
    current.layout.push({ component_id: draftComponent.id, x: slot.x, y: slot.y, w: w, h: h });
  } else {
    current.components = current.components.map(function (item) { return item.id === draftComponent.id ? draftComponent : item; });
  }
  closePanels();
  persist();
  query();
};

async function openDetail(component, key, seriesKey, label) {
  const body = await api("/api/detail", "POST", Object.assign({ component_id: component.id, key: key, series_key: seriesKey }, draft()));
  $("#sheet-title").textContent = (component.title || autoTitle(component)) + (key && key !== "all" ? " · " + (label || axisLabel(key === "other" ? "其他" : key, locale)) : "");
  const items = body.items || [];
  $("#sheet-body").innerHTML = items.length
    ? items.map(function (item) {
        return '<button type="button" data-target="' + esc(item.target) + '" data-id="' + esc(item.record_id) + '" data-thread="' + esc(item.thread_id || "") + '"><span class="lbl">' + esc(item.label) + "</span>" + (item.format !== undefined && item.value != null ? '<b class="num">' + esc(formatNumber(item.value, item.format)) + "</b>" : "") + "<time>" + esc(clock(item.at)) + "</time></button>";
      }).join("") + (body.total > items.length ? '<p class="caption">共 ' + body.total + " 条，显示前 " + items.length + " 条</p>" : "")
    : blank(body.error || "没有明细");
  document.querySelectorAll("#sheet-body button").forEach(function (button) {
    button.onclick = function () {
      if (window.regenic) window.regenic.openRecord({ target: button.dataset.target, record_id: button.dataset.id, thread_id: button.dataset.thread || undefined });
    };
  });
  openPanel("#sheet");
}

function toast(text, actionLabel, action) {
  $("#toast-text").textContent = text;
  const button = $("#toast-action");
  button.hidden = !actionLabel;
  button.textContent = actionLabel || "";
  button.onclick = function () { $("#toast").classList.remove("on"); if (action) action(); };
  $("#toast").classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { $("#toast").classList.remove("on"); }, 5000);
}

function closeMenu() {
  $("#menu").hidden = true;
  deleteArmed = false;
}
function paintMenu() {
  const items = [
    '<button type="button" data-m="rename">' + ICON.rename + TEXT.rename + "</button>",
    '<button type="button" data-m="copy">' + ICON.copy + TEXT.copyBoard + "</button>",
    '<button type="button" data-m="tables">' + ICON.table + TEXT.tables + "</button>",
    '<button type="button" data-m="template">' + ICON.plus + TEXT.fromTemplate + "</button>"
  ];
  if (current.builtin) items.push('<button type="button" data-m="reset">' + ICON.reset + TEXT.resetLayout + "</button>");
  else items.push('<div class="sep"></div><button type="button" class="danger' + (deleteArmed ? " armed" : "") + '" data-m="delete">' + ICON.trash + (deleteArmed ? TEXT.confirmDelete : TEXT.deleteBoard) + "</button>");
  $("#menu").innerHTML = items.join("");
  $("#menu").querySelectorAll("button").forEach(function (button) {
    button.onclick = function (event) { event.stopPropagation(); menuAction(button.dataset.m); };
  });
}
async function menuAction(action) {
  if (action === "rename") return startRename(current.id);
  if (action === "delete" && !deleteArmed) { deleteArmed = true; paintMenu(); return; }
  closeMenu();
  if (action === "tables") return openTables("");
  if (action === "template") return openWizard("templates");
  if (action === "copy") {
    const copied = await api("/api/boards/" + encodeURIComponent(current.id) + "/copy", "POST");
    if (copied.error) return toast(copied.error);
    boards.push(copied);
    current = copied;
    paintChrome();
    query();
    startRename(copied.id);
  }
  if (action === "reset") {
    const reset = await api("/api/boards/" + encodeURIComponent(current.id) + "/reset", "POST");
    if (reset.error) return toast(reset.error);
    boards = boards.map(function (board) { return board.id === reset.id ? reset : board; });
    current = reset;
    paintChrome();
    query();
    toast(TEXT.resetDone);
  }
  if (action === "delete") {
    const title = current.title;
    const removed = await api("/api/boards/" + encodeURIComponent(current.id), "DELETE");
    if (removed.error) return toast(removed.error);
    boards = boards.filter(function (board) { return board.id !== current.id; });
    current = boards[0];
    paintChrome();
    query();
    toast("已删除「" + title + "」");
  }
}
$("#more").onclick = function (event) {
  event.stopPropagation();
  if (!$("#menu").hidden) return closeMenu();
  deleteArmed = false;
  paintMenu();
  $("#menu").hidden = false;
};
document.addEventListener("click", function (event) { if (!event.target.closest("#menu")) closeMenu(); });
document.addEventListener("keydown", function (event) {
  if (event.key !== "Escape" || document.querySelector(".apop")) return;
  if (document.querySelector(".task")) { document.querySelector(".task").remove(); return; }
  if ($("#wizard").classList.contains("on")) { closeWizard(); return; }
  if (viewDraft && $("#tables").classList.contains("on")) { leaveView(closeViewEditor); return; }
  if (!$("#t-field").hidden && $("#tables").classList.contains("on")) { $("#tf-close").click(); return; }
  if ($("#tables").classList.contains("on")) { closeTables(); return; }
  closeMenu();
  closePanels();
});

$("#add").onclick = function () { openDrawer(null); };
document.addEventListener("pointerdown", function (event) {
  if (event.target.closest(".apop, .afilter, .hmenu, .gfilter, [data-cell]")) return;
  closeFilterPopovers();
});
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && document.querySelector(".apop")) closeFilterPopovers();
});
/** Native title tooltips wait about a second, so notes draw their own box at once. */
const tipBox = document.createElement("div");
tipBox.className = "tipbox";
tipBox.hidden = true;
document.body.appendChild(tipBox);
function showTip(event) {
  const tip = event.target.closest ? event.target.closest(".tip") : null;
  tipBox.hidden = !tip;
  if (!tip) return;
  tipBox.textContent = tip.getAttribute("aria-label");
  tipBox.style.left = "0px";
  const rect = tip.getBoundingClientRect();
  const below = rect.bottom + 6;
  tipBox.style.left = Math.max(8, Math.min(rect.left - 8, window.innerWidth - tipBox.offsetWidth - 8)) + "px";
  tipBox.style.top = (below + tipBox.offsetHeight > window.innerHeight - 8 ? rect.top - tipBox.offsetHeight - 6 : below) + "px";
}
function hideTip() { tipBox.hidden = true; }
document.addEventListener("pointerover", showTip);
document.addEventListener("focusin", showTip);
document.addEventListener("focusout", hideTip);
document.addEventListener("pointerdown", hideTip);
document.addEventListener("scroll", hideTip, true);
document.documentElement.addEventListener("pointerleave", hideTip);
$("#new-board").onclick = function () { openWizard("templates"); };
setInterval(function () {
  api("/api/status").then(function (next) {
    const caughtUp = next.caught_up_at !== status.caught_up_at;
    status = next;
    paintSync();
    const busy = $("#drawer").classList.contains("on") || $("#tables").classList.contains("on") || $("#wizard").classList.contains("on") || $(".dragging") || renamingId !== null;
    if (caughtUp && current && !busy) query();
  });
}, 15000);
boot();
</script>
</html>`;
}
