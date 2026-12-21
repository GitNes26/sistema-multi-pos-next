// Genera los flyers por giro (visual y detallado, HTML + PDF carta) y el menú de /flyers en public/flyers.
//   node scripts/flyers/build.mjs            todo
//   node scripts/flyers/build.mjs --sin-pdf  solo HTML (más rápido mientras se ajusta)
// El contenido está en giros.mjs. Cada flyer tiene tres hojas: administrativa, operativa y portal del cliente.
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath, pathToFileURL } from "node:url"
import { GIROS } from "./giros.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const require = createRequire(path.join(root, "package.json"))
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const Lucide = require("lucide-react")

const out = path.join(root, "public/flyers/giros")
const SELLER = "Néstor Puentes"
const PHONE = "WhatsApp 871 526 5468"
const WA = "https://wa.me/528715265468"
const logo = "data:image/png;base64," + fs.readFileSync(path.join(root, "public/brand/logo.png")).toString("base64")

const icon = (name, size = 22) => {
  if (!Lucide[name]) throw new Error(`icono inexistente: ${name}`)
  return renderToStaticMarkup(React.createElement(Lucide[name], { size, strokeWidth: 2 }))
}

const SECTIONS = [
  ["admin", "Administrativa", "LayoutDashboard"],
  ["ops", "Operativa", "MousePointerClick"],
  ["portal", "Portal del cliente", "Smartphone"],
]

const css = ([a, a2, deep, bg, soft]) => `
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{background:#94a3b8;font-family:"Segoe UI",Inter,Arial,sans-serif;color:#0f172a}
@page{size:letter;margin:0}
:root{--a:${a};--a2:${a2};--deep:${deep};--bg:${bg};--soft:${soft}}
.page{width:8.5in;height:11in;margin:16px auto;overflow:hidden;background:var(--bg);display:flex;flex-direction:column;break-after:page}
.hero{background:linear-gradient(135deg,var(--deep),var(--a2));color:#fff;padding:28px 40px 24px;position:relative;overflow:hidden}
.brand{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:700}
.brand img{width:36px;height:36px;object-fit:contain;background:#fff;border-radius:10px;padding:3px}
.brand small{font-size:12px;font-weight:600;opacity:.75}
.chip{margin-left:auto;display:flex;align-items:center;gap:7px;background:var(--a);color:var(--deep);font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:7px 14px;border-radius:99px}
h1{font-size:42px;line-height:1.04;letter-spacing:-.025em;margin-top:20px}
h1 em{font-style:normal;color:var(--a)}
.lead{font-size:15px;line-height:1.45;margin-top:10px;opacity:.93;max-width:6.4in}
.watermark{position:absolute;right:-24px;bottom:-34px;opacity:.13;color:#fff}
.art{margin:20px 40px 0;height:390px;flex:none;border-radius:24px;background:linear-gradient(150deg,var(--soft),#fff);position:relative;overflow:hidden;display:flex;justify-content:center;align-items:flex-end}
.win{width:600px;height:362px;background:#fff;border-radius:18px 18px 0 0;box-shadow:0 14px 34px rgba(15,23,42,.18);padding:16px 18px}
.phone{width:300px;height:368px;background:#fff;border:8px solid #0b0f19;border-bottom:0;border-radius:36px 36px 0 0;padding:14px 12px;box-shadow:0 14px 34px rgba(15,23,42,.22)}
.head{display:flex;justify-content:space-between;align-items:center;font-size:14px;font-weight:800;margin-bottom:11px;color:var(--deep)}
.head small{font-size:11px;font-weight:600;color:#64748b}
.row{display:flex;gap:10px;align-items:center;border:1px solid #e2e8f0;border-radius:13px;padding:13px 11px;margin-bottom:10px;font-size:11.5px}
.row b{display:block;font-size:12.5px}.row span{color:#64748b}
.row .grow{flex:1;min-width:0}
.dot{width:30px;height:30px;border-radius:9px;background:var(--soft);color:var(--a2);display:grid;place-items:center;flex:none}
.tag{margin-left:auto;font-size:10px;font-weight:800;border-radius:99px;padding:4px 8px;background:var(--soft);color:var(--deep)!important;white-space:nowrap}
.tag.ok{background:#dcfce7;color:#166534!important}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.kpi{background:var(--soft);border-radius:13px;padding:11px 12px;font-size:11px;color:#475569}
.kpi b{display:block;font-size:20px;color:var(--deep)}
.chart{margin-top:14px;height:208px;display:flex;align-items:flex-end;gap:12px;border-bottom:2px solid #e2e8f0;padding:0 8px}
.chart i{flex:1;border-radius:7px 7px 0 0;background:linear-gradient(var(--a),var(--a2))}
.tiles{flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:1fr;gap:11px;margin:18px 40px}
.tile{display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;border-radius:18px;padding:12px 10px;text-align:center}
.ic{width:46px;height:46px;border-radius:14px;background:var(--soft);color:var(--a2);display:grid;place-items:center;flex:none}
.tile .ic{margin:0 auto 9px}
.tile b{display:block;font-size:13.5px;line-height:1.2;color:var(--deep)}
.tile span{display:block;font-size:11.2px;color:#475569;margin-top:4px;line-height:1.35}
.cards{flex:1;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:14px;margin:18px 40px}
.compact .card{padding:11px 14px}.compact .card ul{margin-top:7px}.compact .card li{font-size:11.6px;margin-top:4px}.compact .cards{flex:none;gap:10px;margin:14px 40px 0}
.compact .art{flex:1;height:auto;min-height:0;margin:12px 40px 0}.compact .phone{height:100%;min-height:200px}.compact .row{padding:6px 10px;margin-bottom:6px}
.compact .fine{margin:6px 40px}.compact .foot{margin-top:0}
.card{display:flex;flex-direction:column;justify-content:center;background:#fff;border-radius:18px;padding:14px 16px}
.card header{display:flex;gap:11px;align-items:center}
.card .ic{width:40px;height:40px;border-radius:12px}
.card h3{font-size:15.5px;line-height:1.2;color:var(--deep)}
.card header p{font-size:12px;color:#64748b;margin-top:2px;line-height:1.3}
.card ul{list-style:none;margin-top:11px}
.card li{display:flex;gap:7px;font-size:12.8px;line-height:1.38;margin-top:8px;color:#334155}
.card li svg{flex:none;color:var(--a2);margin-top:1px}
.flow{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:14px 40px 0}
.step{background:var(--soft);border-radius:15px;padding:10px 6px;text-align:center;color:var(--a2)}
.step b{display:block;font-size:12px;color:var(--deep);margin-top:5px}
.step span{display:block;font-size:10.2px;color:#475569;line-height:1.3;margin-top:2px}
.fine{font-size:9.5px;color:#64748b;margin:10px 40px 0}
.foot{margin-top:auto;background:var(--deep);color:#fff;padding:14px 40px;display:flex;align-items:center;gap:14px}
.foot b{font-size:15px;display:block}.foot span{font-size:11.5px;opacity:.8}
.go{margin-left:auto;background:var(--a);color:var(--deep);padding:9px 18px;border-radius:13px;font-weight:800;font-size:15px;white-space:nowrap;text-decoration:none;text-align:center;line-height:1.25}
.go small{display:block;font-size:11px;font-weight:700;opacity:.8}
.bar{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:14px 12px 0}
.bar a{background:#fff;color:#0f172a;text-decoration:none;font-size:14px;font-weight:700;padding:9px 16px;border-radius:10px}
@media print{body{background:#fff}.page{margin:0;zoom:1!important}.bar{display:none}}
`

const hero = (g, key, label, sectionIcon, data) => `<div class="hero">
  <div class="brand"><img src="${logo}" alt="">Multi-POS <small>· ${g.name}</small><span class="chip">${icon(sectionIcon, 14)}${label}</span></div>
  <h1>${data.title}</h1><p class="lead">${data.lead}</p>
  <div class="watermark">${icon(key === "portal" ? "Smartphone" : g.icon, 190)}</div>
</div>`

const row = (g) => ([title, sub, tag, ok]) => `<div class="row"><div class="dot">${icon(g.icon, 16)}</div><div class="grow"><b>${title}</b><span>${sub}</span></div><span class="tag${ok ? " ok" : ""}">${tag}</span></div>`

// Pantallas ilustrativas: panel con indicadores (administrativa), lista del día (operativa) y celular (portal).
function art(g, key) {
  if (key === "admin") {
    return `<div class="art"><div class="win"><div class="head">Panel de tu negocio<small>Hoy · todas las sucursales</small></div>
      <div class="kpis"><div class="kpi">Ventas del día<b>$8,420</b></div><div class="kpi">Ganancia estimada<b>$3,105</b></div><div class="kpi">Operaciones<b>64</b></div></div>
      <div class="chart">${[42, 58, 50, 71, 64, 88, 96].map((h) => `<i style="height:${h}%"></i>`).join("")}</div></div></div>`
  }
  if (key === "ops") {
    const [title, sub, rows] = g.ops.mock
    return `<div class="art"><div class="win"><div class="head">${title}<small>${sub}</small></div>${rows.map(row(g)).join("")}</div></div>`
  }
  const [title, rows] = g.portal.mock
  return `<div class="art"><div class="phone"><div class="head">${title}<small>En línea</small></div>${rows.map(row(g)).join("")}</div></div>`
}

const foot = (title, sub) => `<div class="foot"><div><b>${title}</b><span>${sub}</span></div><a class="go" href="${WA}"><small>${SELLER}</small>${PHONE}</a></div>`
const FINE = `<p class="fine">Pantallas y cifras ilustrativas. Las funciones disponibles dependen del plan contratado. Equipo (tablet, impresora, lector) no incluido.</p>`
const CLOSING = {
  admin: ["Todo tu negocio en orden", "Sigue: la operación de cada día."],
  ops: ["Menos vueltas, más ventas", "Sigue: lo que ve tu cliente."],
  portal: ["Pide tu demostración", "Te lo mostramos con los productos y servicios de tu negocio."],
}

function visualPage(g, [key, label, sectionIcon]) {
  const data = g[key]
  const tiles = data.cards.map(([ic, title, short]) => `<div class="tile"><div class="ic">${icon(ic, 23)}</div><b>${title}</b><span>${short}</span></div>`).join("")
  return `<section class="page">${hero(g, key, label, sectionIcon, data)}${art(g, key)}<div class="tiles">${tiles}</div>${key === "portal" ? FINE : ""}${foot(...CLOSING[key])}</section>`
}

function detailPage(g, [key, label, sectionIcon]) {
  const data = g[key]
  const cards = data.cards.map(([ic, title, short, bullets]) => `<article class="card"><header><div class="ic">${icon(ic, 20)}</div><div><h3>${title}</h3><p>${short}</p></div></header><ul>${bullets.map((b) => `<li>${icon("CircleCheck", 13)}<span>${b}</span></li>`).join("")}</ul></article>`).join("")
  const flow = key === "ops" ? `<div class="flow">${data.flow.map(([ic, title, sub], i) => `<div class="step">${icon(ic, 22)}<b>${i + 1}. ${title}</b><span>${sub}</span></div>`).join("")}</div>` : ""
  // La hoja del portal cierra con su pantalla de celular; las otras ya llenan la hoja con tarjetas y flujo.
  const extra = key === "portal" ? art(g, key) : ""
  return `<section class="page${key === "portal" ? " compact" : ""}">${hero(g, key, label, sectionIcon, data)}${flow}<div class="cards">${cards}</div>${extra}${key === "portal" ? FINE : ""}${foot(...CLOSING[key])}</section>`
}

// En pantallas angostas la hoja carta se encoge para verse completa (no afecta la impresión).
const FIT = `<script>const fit=()=>{const z=Math.min(1,document.documentElement.clientWidth/836);for(const p of document.querySelectorAll(".page"))p.style.zoom=z};addEventListener("resize",fit);fit()</script>`

function flyer(g, kind) {
  const page = kind === "visual" ? visualPage : detailPage
  const title = `Multi-POS para ${g.name.toLowerCase()} · flyer ${kind === "visual" ? "visual" : "detallado"}`
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title}</title><style>${css(g.theme)}</style></head><body>
<nav class="bar"><a href="/flyers">← Todos los flyers</a><a href="/flyers/giros/${g.slug}-${kind}.pdf">Descargar PDF</a></nav>
${SECTIONS.map((s) => page(g, s)).join("\n")}
${FIT}</body></html>`
}

function index() {
  const card = (name, ic, text, links, color) => `<article class="item" style="--c:${color}"><div class="top"><span class="ic">${icon(ic)}</span><div><h3>${name}</h3><p>${text}</p></div></div><div class="actions">${links}</div></article>`
  const links = (base) => `<a class="btn main" href="${base.visual}.html">Visual</a><a class="btn main" href="${base.detalle}.html">Detallado</a><a class="btn" href="${base.visual}.pdf">PDF visual</a><a class="btn" href="${base.detalle}.pdf">PDF detallado</a>`
  const general = card("Tiendas de abarrotes y general", "Store", "Una o varias sucursales: la presentación completa del sistema.", links({ visual: "/flyers/multi-pos-flyers-visual", detalle: "/flyers/multi-pos-flyers" }), "#4f46e5")
  const giros = GIROS.map((g) => card(g.name, g.icon, g.ops.lead, links({ visual: `/flyers/giros/${g.slug}-visual`, detalle: `/flyers/giros/${g.slug}-detalle` }), g.theme[1])).join("\n")
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex,nofollow">
<title>Flyers Multi-POS</title>
<style>
  :root { --bg:#f5f6fb; --fg:#0f172a; --muted:#5b6478; --card:#ffffff; --line:#dfe3ee; color-scheme: light }
  @media (prefers-color-scheme: dark) { :root { --bg:#0e1220; --fg:#eef1fb; --muted:#9aa3bb; --card:#171c30; --line:#262d47; color-scheme: dark } }
  body { margin:0; background:var(--bg); color:var(--fg); font-family:"Segoe UI", system-ui, sans-serif;
    padding:40px max(16px, env(safe-area-inset-right)) max(40px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
  main { max-width:980px; margin:0 auto; display:flex; flex-direction:column; gap:20px; }
  h1 { font-size:clamp(28px,6vw,40px); line-height:1.1; letter-spacing:-.02em; margin:0; }
  h2 { font-size:18px; margin:12px 0 0; }
  .lead { margin:8px 0 0; color:var(--muted); max-width:62ch; }
  .list { display:grid; gap:14px; grid-template-columns:repeat(auto-fill, minmax(min(100%, 440px), 1fr)); }
  .item { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:18px; display:flex; flex-direction:column; gap:14px; justify-content:space-between; }
  .top { display:flex; gap:12px; }
  .ic { flex:none; width:44px; height:44px; border-radius:12px; background:var(--c); color:#fff; display:grid; place-items:center; }
  h3 { margin:0 0 3px; font-size:17px; }
  .top p { margin:0; color:var(--muted); font-size:13.5px; line-height:1.4; }
  .actions { display:flex; gap:8px; flex-wrap:wrap; }
  a.btn { text-decoration:none; font-weight:600; font-size:13.5px; padding:9px 13px; border-radius:10px; border:1px solid var(--line); color:var(--fg); transition:transform .12s; }
  a.btn.main { background:var(--c); border-color:var(--c); color:#fff; }
  a.btn:hover { transform:translateY(-1px); }
  a.btn:focus-visible { outline:2px solid var(--fg); outline-offset:2px; }
  @media (prefers-reduced-motion: reduce) { a.btn { transition:none } }
</style></head><body>
<main>
  <header>
    <h1>Flyers Multi-POS</h1>
    <p class="lead">Elige el tipo de negocio. Cada flyer cubre la parte administrativa, la operativa y el portal de clientes en tamaño carta: el visual para enseñar rápido y el detallado para explicar todo lo que incluye.</p>
  </header>
  <section class="list">${general}</section>
  <h2>Por tipo de negocio</h2>
  <section class="list">
${giros}
  </section>
</main>
</body></html>
`
}

fs.mkdirSync(out, { recursive: true })
const files = []
for (const g of GIROS) {
  for (const kind of ["visual", "detalle"]) {
    const file = path.join(out, `${g.slug}-${kind}.html`)
    fs.writeFileSync(file, flyer(g, kind))
    files.push(file)
  }
}
fs.writeFileSync(path.join(root, "public/flyers/index.html"), index())

// Verifica que ninguna hoja se desborde y genera los PDF.
const { chromium } = require("playwright")
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 900, height: 1100 } })
const overflow = []
for (const file of files) {
  await page.goto(pathToFileURL(file).href)
  const bad = await page.evaluate(() => [...document.querySelectorAll(".page")].map((p, i) => {
    const last = p.querySelector(".foot").getBoundingClientRect().bottom - p.getBoundingClientRect().bottom
    return last > 1 ? `hoja ${i + 1}: sobran ${Math.round(last)}px` : null
  }).filter(Boolean))
  if (bad.length) overflow.push(`${path.basename(file)} → ${bad.join(", ")}`)
  if (!process.argv.includes("--sin-pdf")) await page.pdf({ path: file.replace(/\.html$/, ".pdf"), format: "Letter", printBackground: true })
}
await browser.close()
console.log(`${files.length} flyers en ${path.relative(root, out)}`)
console.log(overflow.length ? "DESBORDE:\n" + overflow.join("\n") : "Sin desbordes")
