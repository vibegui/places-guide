/**
 * places-guide: guide.json → static site in dist/.
 *
 *   bun generate.ts example/guide.json          # dist/index.html (+ /<lang>/)
 *   bun generate.ts example/guide.json --og     # also dist/og.png via headless Chrome
 *
 * Zero dependencies. Runs on Bun or Node ≥ 22.18 (type stripping).
 * A template, not a framework: change the CSS and markup below directly.
 */

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// ------------------------------------------------------------------ types

/** Any text field may have a translation in `<field>_<lang>`, e.g. `line_pt`. */
type Tr = Record<string, unknown>;

interface Place extends Tr {
  id: string;
  name: string;
  group: string;
  kind?: string; // "Italian", "Bar", shown small and searchable
  neighborhoods: string[];
  line?: string; // one line, in the owner's words
  links?: { label: string; url: string }[];
  photos?: string[]; // paths relative to guide.json, or URLs; first one leads
}

interface Group extends Tr {
  id: string;
  title: string;
  intro?: string;
  layout?: "list" | "cards";
  color?: string; // tone for the section, any CSS color
}

interface Pick extends Tr {
  place: string;
  label: string; // the category on the card: "01 · Italian"
  comment?: string;
}

interface Guide extends Tr {
  title: string;
  lede?: string;
  languages?: string[]; // first is served at /, the rest at /<code>/
  base?: string; // path prefix when hosted under a subpath, e.g. "/rio"
  url?: string; // public URL, for canonical and og:image
  top?: { title: string; picks: Pick[] } & Tr;
  groups: Group[];
  places: Place[];
  footer?: string;
  ui?: Record<string, Partial<typeof UI.en>>;
}

// ----------------------------------------------------------------- strings

const UI = {
  en: {
    must: "Must go",
    search: "Search: sushi, bar, a neighborhood…",
    any: "Any neighborhood",
    place: "place",
    places: "places",
    map: "map",
    none: "Nothing like that in here yet. Try another word or neighborhood.",
    sections: "Sections",
  },
  pt: {
    must: "Tem que ir",
    search: "Procurar: japonês, bar, um bairro…",
    any: "Qualquer bairro",
    place: "lugar",
    places: "lugares",
    map: "mapa",
    none: "Não anotei nada assim ainda. Tenta outra palavra ou outro bairro.",
    sections: "Seções",
  },
  es: {
    must: "Imperdibles",
    search: "Buscar: sushi, bar, un barrio…",
    any: "Cualquier barrio",
    place: "lugar",
    places: "lugares",
    map: "mapa",
    none: "Nada así todavía. Prueba otra palabra u otro barrio.",
    sections: "Secciones",
  },
};

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const initial = (name: string) =>
  (name.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "")[0] ?? "·").toUpperCase();
const nn = (i: number) => String(i + 1).padStart(2, "0");

// ------------------------------------------------------------------ checks

function check(g: Guide) {
  const ids = new Set(g.places.map((p) => p.id));
  const groups = new Set(g.groups.map((x) => x.id));
  const errs: string[] = [];
  if (ids.size !== g.places.length) errs.push("duplicate place ids");
  for (const p of g.places) {
    if (!groups.has(p.group)) errs.push(`${p.id}: unknown group "${p.group}"`);
    if (!p.neighborhoods?.length) errs.push(`${p.id}: no neighborhoods`);
  }
  for (const pick of g.top?.picks ?? [])
    if (!ids.has(pick.place)) errs.push(`top: unknown place "${pick.place}"`);
  if (errs.length) throw new Error(`guide.json:\n  ${errs.join("\n  ")}`);
}

// -------------------------------------------------------------------- page

const CSS = `
:root { --sans: "Inter", ui-sans-serif, system-ui, sans-serif; --serif: "Newsreader", Georgia, serif;
  --bg: #f7f5ef; --bg2: #efede6; --fg: #22211e; --muted: #6f6b63; --accent: #476454; --line: #dedbd2; --top: #d4553a; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --bg: #121310; --bg2: #1b1d18; --fg: #eeede7; --muted: #a29f96; --accent: #a6bda8; --line: #2b2e27; } }
* { margin: 0; padding: 0; box-sizing: border-box; }
[hidden] { display: none !important; }
html, body { background: var(--bg); }
html { scroll-padding-top: 4rem; }
body { font-family: var(--sans); color: var(--fg); line-height: 1.6; -webkit-font-smoothing: antialiased; }
h1, h2, h3 { font-family: var(--serif); font-weight: 500; line-height: 1.1; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.wrap { max-width: 60rem; margin-inline: auto; padding: 2.5rem 1rem 5rem; }
@media (min-width: 640px) { .wrap { padding-inline: 1.5rem; } }
.langs { display: flex; justify-content: flex-end; gap: .75rem; font-size: .8rem; letter-spacing: .04em; }
.langs a { color: var(--muted); } .langs a[aria-current] { color: var(--fg); font-weight: 600; }
h1 { font-size: clamp(2.75rem, 11vw, 5.25rem); line-height: .98; letter-spacing: -.035em; margin-top: 1rem; max-width: 14ch; text-wrap: balance; }
.lede { margin-top: 1.5rem; font-family: var(--serif); font-size: clamp(1.2rem, 3.2vw, 1.4rem); line-height: 1.45; max-width: 36ch; }
/* sticky section nav + filters */
.tabs { position: sticky; top: 0; z-index: 20; background: var(--bg); margin: 2.5rem -1rem 0; padding: 0 1rem; display: flex; gap: 1.5rem; overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--line); }
.tabs a { flex: none; display: flex; align-items: center; min-height: 3rem; color: var(--muted); font-size: .875rem; white-space: nowrap; }
.tabs a:hover { color: var(--fg); text-decoration: none; }
.filters { margin-top: 1.25rem; display: flex; flex-wrap: wrap; gap: .5rem; }
.filters input, .filters select { height: 2.75rem; padding: 0 1rem; border: 1px solid var(--line); border-radius: 999px; background: var(--bg2); color: var(--fg); font: inherit; font-size: 1rem; }
.filters input { flex: 1 1 16rem; min-width: 0; }
.filters select { font-size: .875rem; }
.count { align-self: center; color: var(--muted); font-size: .75rem; }
/* groups */
.group { --tone: var(--accent); --ink: color-mix(in srgb, var(--tone) 62%, var(--fg)); --band: color-mix(in srgb, var(--tone) 11%, var(--bg)); padding-block: 4rem 1rem; }
.group.band { background: var(--band); box-shadow: 0 0 0 100vmax var(--band); clip-path: inset(0 -100vmax); margin-top: 3.5rem; padding-bottom: 3.5rem; }
.head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: end; column-gap: 1rem; border-bottom: 3px solid var(--tone); padding-bottom: .75rem; }
.num { font-family: var(--serif); font-style: italic; font-size: clamp(3.5rem, 14vw, 6.5rem); line-height: .8; letter-spacing: -.04em; color: var(--ink); }
.group h2 { font-size: clamp(1.9rem, 6.5vw, 3rem); letter-spacing: -.03em; line-height: 1; text-wrap: balance; }
.head .qty { color: var(--muted); font-size: .8125rem; white-space: nowrap; }
@media (max-width: 639px) { .head { grid-template-columns: auto minmax(0, 1fr); } .head .qty { grid-column: 2; } }
.intro { margin-top: 1rem; font-family: var(--serif); font-size: 1.125rem; line-height: 1.5; color: var(--muted); max-width: 46ch; }
/* list rows: photo thumb, name, line, links */
.list { list-style: none; margin-top: 1.25rem; }
.place { --ph: 7.5rem; display: grid; grid-template-columns: var(--ph) minmax(0, 1fr); align-items: start; gap: .35rem 1.1rem; padding: 1.1rem 0; border-top: 2px dotted var(--line); }
.place:last-child { border-bottom: 2px dotted var(--line); }
@media (min-width: 640px) { .place { --ph: 9.5rem; } }
.thumb { width: var(--ph); height: var(--ph); border-radius: .75rem; overflow: hidden; display: grid; place-items: center; background: color-mix(in srgb, var(--tone) 22%, var(--bg)); color: var(--ink); font-family: var(--serif); font-style: italic; font-size: calc(var(--ph) * .45); line-height: 1; }
.thumb img, .slot img { width: 100%; height: 100%; object-fit: cover; display: block; }
.name { font-family: var(--serif); font-size: 1.3rem; font-weight: 500; line-height: 1.2; }
.kind { display: block; font-size: .7rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--ink); }
.line { margin-top: .2rem; color: var(--muted); font-size: .95rem; line-height: 1.5; }
.links { display: flex; flex-wrap: wrap; gap: .1rem 1rem; margin-top: .35rem; font-size: .8125rem; }
/* layout: cards */
.cards .list { display: grid; gap: 1rem; }
@media (min-width: 640px) { .cards .list { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.cards .place, .cards .place:last-child { display: flex; flex-direction: column; gap: .35rem; padding: 0 0 1.25rem; border: 1px solid color-mix(in srgb, var(--tone) 30%, var(--line)); border-radius: 1rem; background: var(--bg); overflow: hidden; }
.cards .thumb { width: 100%; height: auto; aspect-ratio: 4 / 3; border-radius: 0; font-size: 5rem; margin-bottom: .5rem; }
.cards .body { padding-inline: 1.25rem; }
/* ★ top: equal-height cards, three photo slots, "NN · label", a comment */
#top { --tone: var(--top); }
#top .head { grid-template-columns: auto minmax(0, 1fr); }
.top-list { list-style: none; display: grid; grid-auto-rows: 1fr; gap: 1.25rem; margin-top: 2rem; }
@media (min-width: 760px) { .top-list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.card { display: flex; flex-direction: column; border-radius: 1.25rem; overflow: hidden; background: var(--bg); border: 1px solid color-mix(in srgb, var(--tone) 35%, var(--line)); }
.mosaic { flex: none; overflow: hidden; display: grid; grid-template-columns: 2fr 1fr; grid-template-rows: minmax(0, 1fr) minmax(0, 1fr); gap: 3px; aspect-ratio: 16 / 10; background: var(--bg); }
.slot { display: grid; place-items: center; overflow: hidden; background: color-mix(in srgb, var(--tone) 24%, var(--bg)); color: var(--ink); font-family: var(--serif); font-style: italic; font-size: clamp(4rem, 16vw, 6rem); }
.slot:first-child { grid-row: span 2; }
.slot:nth-child(2) { background: color-mix(in srgb, var(--tone) 12%, var(--bg)); }
.slot:nth-child(3) { background: color-mix(in srgb, var(--tone) 34%, var(--bg)); }
.card-body { flex: 1; padding: 1.1rem 1.25rem 1.35rem; display: flex; flex-direction: column; gap: .4rem; }
.label { font-size: .75rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--ink); }
.label i { font-family: var(--serif); font-size: 1rem; letter-spacing: 0; margin-right: .35rem; }
.card h3 { font-size: clamp(1.75rem, 6vw, 2.25rem); letter-spacing: -.025em; line-height: 1.05; }
.comment { font-family: var(--serif); font-size: 1.125rem; line-height: 1.35; color: var(--muted); }
.card .links { margin-top: auto; padding-top: .25rem; }
.star { color: var(--top); margin-left: .25rem; font-size: .9rem; }
.empty { margin-top: 2.5rem; font-family: var(--serif); font-size: 1.25rem; color: var(--muted); }
footer { margin-top: 4rem; padding-top: 1.5rem; border-top: 1px solid var(--line); color: var(--muted); font-size: .8125rem; }
`;

const SCRIPT = `(function () {
  var norm = function (s) { return s.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim().toLowerCase(); };
  var items = document.querySelectorAll("[data-item]"), q = document.querySelector("[data-q]"), hood = document.querySelector("[data-hood]");
  function apply() {
    var t = norm(q.value), h = hood.value, n = 0;
    items.forEach(function (el) {
      var ok = (!h || el.dataset.hoods.split("|").indexOf(h) !== -1) && (!t || el.dataset.t.indexOf(t) !== -1);
      el.hidden = !ok; if (ok) n++;
    });
    document.querySelectorAll("[data-block]").forEach(function (b) { b.hidden = !b.querySelector("[data-item]:not([hidden])"); });
    var c = document.querySelector("[data-count]");
    c.textContent = t || h ? n + " " + (n === 1 ? c.dataset.one : c.dataset.many) : "";
    document.querySelector("[data-empty]").hidden = n > 0;
  }
  q.addEventListener("input", apply); hood.addEventListener("change", apply);
})();`;

function render(g: Guide, lang: string, outPrefix: string): string {
  const langs = g.languages ?? ["en"];
  const tr = (o: Tr, k: string) => (o[`${k}_${lang}`] ?? o[k]) as string | undefined;
  const ui = { ...UI.en, ...(UI as Record<string, Partial<typeof UI.en>>)[lang], ...g.ui?.[lang] };
  const base = (g.base ?? "").replace(/\/$/, "");
  const src = (p: string) => (/^https?:/.test(p) ? p : `${base}/${p.replace(/^\.?\//, "")}`);
  const img = (p: string) => `<img src="${esc(src(p))}" alt="" loading="lazy" decoding="async">`;
  const byId = new Map(g.places.map((p) => [p.id, p]));
  const onTop = new Set((g.top?.picks ?? []).map((p) => p.place));
  const hoods = (ps: Place[]) => esc([...new Set(ps.flatMap((p) => p.neighborhoods.map(norm)))].join("|"));
  const text = (p: Place) => norm([p.name, tr(p, "kind"), tr(p, "line"), ...p.neighborhoods].join(" "));
  const links = (p: Place) =>
    (p.links ?? [])
      .map((l) => `<a href="${esc(l.url)}" rel="external noopener" target="_blank">${esc(l.label === "map" ? ui.map : l.label)} ↗</a>`)
      .join("");

  const row = (p: Place) => `<li class="place" data-item data-hoods="${hoods([p])}" data-t="${esc(text(p))}">
  <span class="thumb" aria-hidden="true">${p.photos?.[0] ? img(p.photos[0]) : esc(initial(p.name))}</span>
  <div class="body">
    ${tr(p, "kind") ? `<span class="kind">${esc(tr(p, "kind"))}</span>` : ""}
    <span class="name">${esc(p.name)}</span>${onTop.has(p.id) ? `<a class="star" href="#top" aria-label="${esc(ui.must)}">★</a>` : ""}
    ${tr(p, "line") ? `<p class="line">${esc(tr(p, "line"))}</p>` : ""}
    <div class="links">${links(p)}</div>
  </div>
</li>`;

  const card = (pick: Pick, i: number) => {
    const p = byId.get(pick.place) as Place;
    const slots = [0, 1, 2]
      .map((k) => `<span class="slot">${p.photos?.[k] ? img(p.photos[k]) : k === 0 ? esc(initial(p.name)) : ""}</span>`)
      .join("");
    return `<li class="card" data-item data-hoods="${hoods([p])}" data-t="${esc(norm(`${tr(pick, "label")} ${tr(pick, "comment") ?? ""} ${text(p)}`))}">
  <div class="mosaic" aria-hidden="true">${slots}</div>
  <div class="card-body">
    <p class="label"><i>${nn(i)}</i>· ${esc(tr(pick, "label"))}</p>
    <h3>${esc(p.name)}</h3>
    ${tr(pick, "comment") ? `<p class="comment">${esc(tr(pick, "comment"))}</p>` : ""}
    <div class="links">${links(p)}</div>
  </div>
</li>`;
  };

  const top = g.top?.picks.length
    ? `<section class="group band" id="top" data-block>
  <div class="head"><span class="num" aria-hidden="true">★</span><h2>${esc(tr(g.top, "title"))}</h2></div>
  <ol class="top-list">${g.top.picks.map(card).join("\n")}</ol>
</section>`
    : "";

  const groups = g.groups
    .map((grp, i) => {
      const ps = g.places.filter((p) => p.group === grp.id);
      if (!ps.length) return "";
      const cls = ["group", i % 2 ? "band" : "", grp.layout === "cards" ? "cards" : ""].filter(Boolean).join(" ");
      return `<section class="${cls}" id="${esc(grp.id)}" data-block${grp.color ? ` style="--tone:${esc(grp.color)}"` : ""}>
  <div class="head"><span class="num" aria-hidden="true">${nn(i)}</span><h2>${esc(tr(grp, "title"))}</h2><span class="qty">${ps.length} ${ps.length === 1 ? ui.place : ui.places}</span></div>
  ${tr(grp, "intro") ? `<p class="intro">${esc(tr(grp, "intro"))}</p>` : ""}
  <ul class="list">${ps.map(row).join("\n")}</ul>
</section>`;
    })
    .join("\n");

  const counts = new Map<string, number>();
  for (const p of g.places) for (const h of p.neighborhoods) counts.set(h, (counts.get(h) ?? 0) + 1);
  const hoodOptions = [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([h]) => `<option value="${esc(norm(h))}">${esc(h)}</option>`)
    .join("");

  const tabs = [
    ...(top ? [`<a href="#top">${esc(ui.must)}</a>`] : []),
    ...g.groups.filter((x) => g.places.some((p) => p.group === x.id)).map((x) => `<a href="#${esc(x.id)}">${esc(tr(x, "title"))}</a>`),
  ].join("");

  const home = (l: string) => `${base}/${l === langs[0] ? "" : `${l}/`}`;
  const switcher =
    langs.length > 1
      ? `<nav class="langs">${langs.map((l) => `<a href="${home(l)}" hreflang="${l}"${l === lang ? ' aria-current="page"' : ""}>${l.toUpperCase()}</a>`).join("")}</nav>`
      : "";
  const site = g.url?.replace(/\/$/, "");
  const title = tr(g, "title") ?? "";
  const lede = tr(g, "lede") ?? "";

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(lede)}">
<meta name="theme-color" content="#f7f5ef" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#121310" media="(prefers-color-scheme: dark)">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(lede)}">
${site ? `<link rel="canonical" href="${esc(site + outPrefix)}">\n<meta property="og:url" content="${esc(site + outPrefix)}">\n<meta property="og:image" content="${esc(`${site}/og.png`)}">\n<meta name="twitter:card" content="summary_large_image">` : ""}
${langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc((site ?? "") + home(l).slice(base.length))}">`).join("\n")}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
${switcher}
<h1>${esc(title)}</h1>
${lede ? `<p class="lede">${esc(lede)}</p>` : ""}
<nav class="tabs" aria-label="${esc(ui.sections)}">${tabs}</nav>
<div class="filters" role="search">
  <input type="search" data-q placeholder="${esc(ui.search)}" aria-label="${esc(ui.search)}">
  <select data-hood aria-label="${esc(ui.any)}"><option value="">${esc(ui.any)}</option>${hoodOptions}</select>
  <span class="count" data-count data-one="${esc(ui.place)}" data-many="${esc(ui.places)}" aria-live="polite"></span>
</div>
<main>
${top}
${groups}
<p class="empty" data-empty hidden>${esc(ui.none)}</p>
</main>
${tr(g, "footer") ? `<footer>${esc(tr(g, "footer"))}</footer>` : ""}
</div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

// ---------------------------------------------------------------------- og

const CHROMES = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean) as string[];

/** 1200×630 card: title over the first photo of up to six top picks. */
function og(g: Guide, dir: string, out: string) {
  const chrome = CHROMES.find((c) => existsSync(c));
  if (!chrome) return console.warn("og: no Chrome found (set CHROME=/path/to/chrome); skipped");
  // top picks' first photos, then everyone else's, so six cells fill when they can
  const ids = [...(g.top?.picks ?? []).map((p) => p.place), ...g.places.map((p) => p.id)];
  const photos = [...new Set(ids.map((id) => g.places.find((x) => x.id === id)?.photos?.[0]))]
    .filter(Boolean)
    .slice(0, 6) as string[];
  const cell = (p?: string) =>
    `<div style="background:#2b2e27 ${p ? `url('${esc(/^https?:/.test(p) ? p : `file://${resolve(dir, p)}`)}') center/cover` : ""}"></div>`;
  const html = `<!doctype html><html><body style="margin:0;width:1200px;height:630px;display:grid;grid-template-rows:1fr 230px;background:#121310;font-family:Georgia,serif">
<div style="display:grid;grid-template-columns:repeat(${Math.max(photos.length, 1)},1fr);gap:4px">${(photos.length ? photos : [undefined]).map(cell).join("")}</div>
<div style="padding:40px 56px;color:#eeede7"><div style="font-size:64px;line-height:1;letter-spacing:-2px">${esc(g.title)}</div>
<div style="margin-top:18px;font:500 26px system-ui;color:#a29f96">${esc(g.url?.replace(/^https?:\/\//, "") ?? "")}</div></div></body></html>`;
  const tmp = join(out, ".og.html");
  writeFileSync(tmp, html);
  execFileSync(chrome, ["--headless", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
    `--screenshot=${join(out, "og.png")}`, "--window-size=1200,630", `file://${tmp}`], { stdio: "ignore" });
  rmSync(tmp);
  console.log(`og: ${join(out, "og.png")}`);
}

// -------------------------------------------------------------------- main

const [file = "guide.json", ...flags] = process.argv.slice(2);
const out = resolve(flags.find((f) => f.startsWith("--out="))?.slice(6) ?? "dist");
const dir = dirname(resolve(file));
const guide: Guide = JSON.parse(readFileSync(file, "utf-8"));
check(guide);

rmSync(out, { recursive: true, force: true });
const langs = guide.languages ?? ["en"];
for (const [i, lang] of langs.entries()) {
  const prefix = i === 0 ? "/" : `/${lang}/`;
  mkdirSync(join(out, prefix), { recursive: true });
  writeFileSync(join(out, prefix, "index.html"), render(guide, lang, prefix));
  console.log(`page: ${join(out, prefix, "index.html")}`);
}
if (existsSync(join(dir, "photos"))) cpSync(join(dir, "photos"), join(out, "photos"), { recursive: true });
// Cloudflare Pages reads this file; photos rarely change, pages do.
writeFileSync(join(out, "_headers"), "/photos/*\n  Cache-Control: public, max-age=604800\n");
if (flags.includes("--og")) og(guide, dir, out);
