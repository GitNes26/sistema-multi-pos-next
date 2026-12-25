// Videos cortos del flujo completo, cliente (celular) y negocio en pantalla dividida: autolavado y barbería/estética.
//   $env:PROMO_FFMPEG="<ffmpeg completo>"; node scripts/promo/prep.mjs demo@multi-pos.com Híbrido; node scripts/promo/prep-flujos.mjs
//   node scripts/promo/prep-flujos.mjs autolavado|barberia   (antes de cada video)
//   node scripts/promo/record-flujo.mjs autolavado|barberia     (con PROMO_DRY=1 ensaya sin voz y guarda capturas)
import fs from "node:fs"
import path from "node:path"
import { outDir, sleep, synth, createTrack, launch, login, startScene, render, makeStage, base } from "./lib.mjs"

const which = process.argv[2] ?? "autolavado"
const DRY = process.env.PROMO_DRY === "1"
const dryDir = path.join(outDir, "dry-" + which)
if (DRY) fs.mkdirSync(dryDir, { recursive: true })

const browser = await launch()
const skipTour = async (p) => {
  await p.getByRole("button", { name: "Saltar" }).click({ timeout: 6000 }).catch(() => {})
  await p.waitForTimeout(600)
}
const phoneState = await login(browser, { url: "/portal/auth/login", id: "hcli-001@hibrido.local", landing: "/portal", viewport: { width: 430, height: 900 }, after: skipTour })
const bizState = await login(browser, { url: "/auth/login", id: "demo@multi-pos.com" })

/** Las dos pantallas, la pista de voz y los ayudantes comunes. */
async function setup(T, introPhone, introBiz) {
  const voice = DRY ? Object.fromEntries(Object.keys(T).map((k) => [k, { dur: 0 }])) : synth(T)
  const track = createTrack(voice)
  const stage = path.join(outDir, "stage-" + which + ".png")
  await makeStage(stage, ["EL CLIENTE", "su celular"], ["EL NEGOCIO", "en vivo"])
  const ph = await startScene(browser, { name: which + "-cliente", storageState: phoneState, viewport: { width: 430, height: 900 }, intro: introPhone })
  const bz = await startScene(browser, { name: which + "-negocio", storageState: bizState, viewport: { width: 1320, height: 940 }, intro: introBiz })
  // La pantalla de carga de la app taparía la narración en cada cambio de página.
  for (const sc of [ph, bz]) await sc.context.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const css = document.createElement("style")
    css.textContent = '[data-testid="auth-splash"],.splash-failsafe{display:none!important}'
    document.head.appendChild(css)
  }))
  globalThis.__T0 = Math.max(ph.wall0, bz.wall0)
  const P = ph.page
  const B = bz.page
  P.setDefaultTimeout(9000)
  B.setDefaultTimeout(9000)
  let n = 0
  const shot = async (label) => {
    if (!DRY) return
    const i = String(++n).padStart(2, "0")
    await P.screenshot({ path: path.join(dryDir, `${i}-${label}-cel.png`) })
    await B.screenshot({ path: path.join(dryDir, `${i}-${label}-neg.png`) })
  }
  /** Narra una línea mientras ocurre la acción. Si un paso de pantalla falla, se avisa y el video continúa. */
  const step = async (key, action) => {
    await track.say(key, async () => {
      try {
        await action?.()
      } catch (e) {
        console.log("FALLÓ", key, "→", e.message.split("\n")[0])
        process.exitCode = 1
      }
    }, { tail: DRY ? 0 : 300 })
    await shot(key)
  }
  const dlg = () => B.getByRole("dialog").last()
  const pick = (scene, text) => scene.tap(scene.page.locator('[role="option"]', { hasText: text }).first())
  const finish = async (file) => {
    const rp = await ph.finish()
    const rb = await bz.finish()
    await browser.close()
    if (DRY) return console.log("ensayo listo:", dryDir)
    render({
      scenes: [rp, rb], track, out: path.join(outDir, file), extra: [stage],
      layout: () => "[2:v]scale=1920:1080,format=yuv420p[bgi];[v0]scale=449:940[ph];[v1]scale=1320:940[bz];[bgi][ph]overlay=60:110[t1];[t1][bz]overlay=560:110[vout]",
    })
  }
  return { ph, bz, P, B, step, dlg, pick, finish, track, shot }
}

const ids = JSON.parse(fs.readFileSync(path.join(outDir, "flujo-ids.json"), "utf8"))
/** Otros clientes en la fila (se crean por API, fuera de cámara) para que el monitor se vea como un día real. */
async function queue(bz, orders) {
  const out = []
  for (const data of orders) {
    const r = await bz.context.request.post(base + "/api/service-orders", { data })
    const j = await r.json()
    if (!j.ok) console.log("fila:", j.error)
    else out.push(j.order)
  }
  return out
}

/** El cliente reserva hoy desde su portal. */
async function portalBooking({ ph, P, pick }, service) {
  await ph.tap(P.getByRole("button", { name: /Nueva cita/ }).first())
  await sleep(500)
  await ph.tap(P.getByText("¿Qué te hacemos?"))
  await sleep(400)
  await pick(ph, service)
  await sleep(600)
  await ph.tap(P.getByText("dd/mm/aaaa"))
  await sleep(600)
  await ph.tap(P.locator("button").filter({ hasText: new RegExp(`^${new Date().getDate()}$`) }).first())
  await sleep(1500)
  const slot = P.getByRole("button", { name: /^\d{1,2}:\d{2}/ }).first()
  await ph.tap(slot)
  await sleep(500)
  await ph.tap(P.getByRole("button", { name: /^Agendar$/ }))
  await sleep(1500)
}

if (which === "autolavado") {
  const x = await setup(
    {
      intro: "Así funciona un autolavado con Multi-POS, desde la reservación hasta que el cliente se lleva su carro.",
      reserva: "Primero, el cliente reserva desde su celular. Elige el servicio, el día y la hora.",
      agenda: "Y la cita aparece al momento en la agenda del negocio.",
      llega: "Cuando llega, se recibe el carro: se busca al cliente, y sale su vehículo con placas. Se elige el servicio.",
      llaves: "Se asigna la bahía y quién lo lava, se anota en qué gancho quedaron las llaves, y las indicaciones, como un rayón.",
      avance: "El equipo avanza cada etapa con un toque, y el cliente lo ve en tiempo real desde su portal.",
      turnos: "En la sala de espera, el monitor de turnos muestra qué carros están en proceso, cuáles están listos y quién sigue.",
      listo: "Al quedar listo, el cliente recibe el aviso.",
      cobro: "Se cobra, se entregan las llaves, y la venta queda en la caja.",
      cierre: "Multi-POS. Tu autolavado en orden, y tus clientes siempre enterados.",
    },
    { tag: "El cliente", title: "Desde su celular", sub: "Reserva y sigue su carro" },
    { tag: "Autolavado", title: "De la reserva a la entrega", sub: "Todo el flujo, en vivo" },
  )
  const { ph, bz, P, B, step, dlg, pick, finish } = x
  const advance = async (name) => {
    await bz.tap(B.getByRole("button", { name }).first())
    await sleep(1400)
  }

  await step("intro", async () => {
    await Promise.all([ph.go("/portal/citas", { settle: 1500 }), bz.go("/agenda", { settle: 1500 })])
    await skipTour(P)
  })
  await Promise.all([ph.card(), bz.card()])
  await sleep(500)
  await step("reserva", () => portalBooking(x, "Lavado completo"))
  await step("agenda", async () => {
    await bz.go("/agenda", { settle: 1200 })
    await bz.focus({ x: 40, y: 80, width: 1240, height: 520 }, { ms: 2200, z: 1.15 })
  })
  await step("llega", async () => {
    await bz.go("/admin/service-orders", { settle: 900 })
    await bz.tap(B.getByRole("button", { name: "Recibir vehículo" }).first())
    await sleep(600)
    await bz.tap(dlg().getByText("Buscar por nombre o teléfono"))
    await bz.type("Regina", 90)
    await sleep(900)
    await pick(bz, "Regina")
    await sleep(900)
    // El vehículo del cliente queda elegido solo: se resalta.
    await bz.focus(dlg().getByText("Nissan Versa", { exact: false }).first(), { ms: 1600, pad: 60, z: 1.5 })
    await bz.tap(dlg().getByText("Lavado completo").first())
    await bz.focus(dlg(), { ms: 1800, z: 1.2 })
  })
  await step("llaves", async () => {
    await bz.tap(dlg().getByText("Bahía, silla"))
    await pick(bz, /^Bahía 1/)
    await bz.tap(dlg().getByText("Quién lo atiende"))
    await pick(bz, "Hugo")
    await bz.tap(dlg().getByPlaceholder(/A-12/))
    await bz.type("A-12", 140)
    await bz.tap(dlg().getByPlaceholder(/rayón/i))
    await bz.type("Rayón en la puerta derecha.", 40)
    await bz.focus(dlg(), { ms: 2000, z: 1.2 })
    await bz.tap(dlg().getByRole("button", { name: /Crear orden/ }))
    await sleep(1500)
  })
  await queue(bz, [{ stationId: ids.bahia2, items: [{ variantId: ids.encerado }] }, { items: [{ variantId: ids.basico }] }])
  await step("avance", async () => {
    await ph.go("/portal/vehicles", { settle: 1500 })
    await ph.focus({ x: 10, y: 110, width: 410, height: 420 }, { ms: 1800, z: 1.25 })
    await advance("Pasar a Lavando")
    await sleep(1800)
    await advance("Pasar a Secado y detalle")
    await ph.focus({ x: 10, y: 110, width: 410, height: 420 }, { ms: 2400, z: 1.25 })
  })
  await step("turnos", async () => {
    await bz.go("/turnos", { settle: 2000 })
    await bz.focus({ x: 0, y: 70, width: 900, height: 330 }, { ms: 3400, z: 1.3 })
  })
  await step("listo", async () => {
    await bz.go("/admin/service-orders", { settle: 900 })
    await advance(/Marcar «Listo/)
    await ph.focus({ x: 10, y: 80, width: 410, height: 460 }, { ms: 2600, z: 1.2 })
    await bz.go("/turnos", { settle: 2400 })
  })
  await step("cobro", async () => {
    await bz.go("/admin/service-orders", { settle: 900 })
    await bz.tap(B.getByRole("button", { name: /Cobrar y entregar/ }).first())
    await sleep(900)
    await bz.tap(dlg().getByRole("button", { name: /Cobrar y entregar/ }).last())
    await sleep(1200)
    await bz.tap(dlg().getByRole("button", { name: /^Efectivo/ }).first())
    await bz.focus(dlg(), { ms: 2000, z: 1.2 })
    await bz.tap(dlg().getByRole("button", { name: /^Cobrar · / }))
    await sleep(2200)
  })
  await Promise.all([ph.card("Multi-POS", "Siempre enterado.", "Reserva · Avance · Aviso"), bz.card("Multi-POS", "Tu autolavado, en orden.", "WhatsApp 871 526 5468 · Néstor Puentes")])
  await step("cierre")
  await finish("flujo-autolavado.mp4")
}

if (which === "barberia") {
  const x = await setup(
    {
      intro: "Así funciona una barbería o estética con Multi-POS, desde la reservación hasta el cobro.",
      reserva: "El cliente reserva desde su celular: elige el servicio, el día y la hora que le acomoda.",
      agenda: "La cita llega sola a la agenda del negocio.",
      asigna: "Se asigna quién lo atiende y se confirma. La agenda se ve por personal o por silla, sin empalmes.",
      llega: "Cuando llega, se marca su llegada y la cita pasa a la lista de servicios.",
      silla: "Se le asigna su silla, y el equipo ve quién está en cada lugar.",
      turnos: "En la sala de espera, el monitor de turnos muestra a quién están atendiendo, quién ya terminó y quién sigue.",
      avance: "Cada etapa avanza con un toque, y el cliente la ve en tiempo real en su portal.",
      cobro: "Al terminar, se cobra en un solo paso, y la venta queda en la caja.",
      cierre: "Multi-POS. Tu agenda llena y tu barbería en orden.",
    },
    { tag: "El cliente", title: "Desde su celular", sub: "Reserva y sigue su turno" },
    { tag: "Barbería y estética", title: "De la cita al cobro", sub: "Sillas, turnos y equipo" },
  )
  const { ph, bz, P, B, step, dlg, pick, finish } = x
  const advance = async (name) => {
    await bz.tap(B.getByRole("button", { name }).first())
    await sleep(1300)
  }
  const openCita = async () => {
    await bz.go("/agenda", { settle: 1000 })
    await bz.tap(B.getByText("Regina Solís").first())
    await sleep(900)
  }

  await step("intro", async () => {
    await Promise.all([ph.go("/portal/citas", { settle: 1500 }), bz.go("/agenda", { settle: 1500 })])
    await skipTour(P)
  })
  await Promise.all([ph.card(), bz.card()])
  await sleep(500)
  await step("reserva", () => portalBooking(x, "Corte y barba"))
  await step("agenda", async () => {
    await bz.go("/agenda", { settle: 1200 })
    await bz.focus(B.getByText("Regina Solís").first(), { ms: 2200, pad: 90, z: 1.6 })
  })
  await step("asigna", async () => {
    await openCita()
    await bz.tap(dlg().getByText("Asignar personal").last())
    await pick(bz, "Hugo")
    await sleep(1200)
    await B.keyboard.press("Escape").catch(() => {})
    await openCita()
    await bz.tap(dlg().getByRole("button", { name: /^Confirmar/ }).first())
    await sleep(1200)
    await B.keyboard.press("Escape").catch(() => {})
    await bz.tap(B.getByText("Por lugar", { exact: true }))
    await sleep(1400)
    await bz.tap(B.getByText("Por personal", { exact: true }))
    await ph.go("/portal/citas", { settle: 500 })
  })
  await step("llega", async () => {
    await openCita()
    await bz.tap(dlg().getByRole("button", { name: /^Llegó$/ }))
    await sleep(1200)
    const why = dlg().getByRole("button", { name: /Recibir con motivo/ })
    if (await why.isVisible().catch(() => false)) {
      await dlg().locator("textarea, input").last().fill("Llegó antes de su hora")
      await bz.tap(why)
      await sleep(1200)
    }
    await openCita()
    await bz.tap(dlg().getByRole("button", { name: /Pasar a orden de servicio/ }))
    await sleep(1500)
  })
  await step("silla", async () => {
    await bz.go("/admin/service-orders", { settle: 1200 })
    await bz.tap(B.getByText("Regina Solís").first())
    await sleep(900)
    await bz.tap(dlg().getByText("Sin lugar").first())
    await pick(bz, /^Silla 1/)
    await sleep(1200)
    await B.keyboard.press("Escape").catch(() => {})
    await sleep(500)
    await bz.focus({ x: 260, y: 130, width: 1040, height: 300 }, { ms: 2200, z: 1.25 })
  })
  const [first, second] = await queue(bz, [{ stationId: ids.silla2, items: [{ variantId: ids.corte }] }, { stationId: ids.silla3, items: [{ variantId: ids.barba }] }, { items: [{ variantId: ids.corte }] }])
  // Uno ya terminó y otro está en la silla: así el monitor muestra las tres columnas.
  const board = await (await bz.context.request.get(base + "/api/service-orders")).json()
  const stages = board.flows.find((f) => f.name === "Barbería").stages
  await bz.context.request.patch(base + "/api/service-orders/" + first.id, { data: { stageId: stages.at(-1).id } })
  await bz.context.request.patch(base + "/api/service-orders/" + second.id, { data: { stageId: stages[1].id } })
  await step("turnos", async () => {
    await bz.go("/turnos", { settle: 2200 })
    await bz.focus({ x: 0, y: 70, width: 1320, height: 420 }, { ms: 3600, z: 1.12 })
  })
  await step("avance", async () => {
    await ph.go("/portal/vehicles", { settle: 1500 })
    await bz.go("/admin/service-orders", { settle: 1000 })
    const mine = () => B.locator("div.rounded-xl, article, li").filter({ hasText: "Regina Solís" }).last()
    for (const name of [/Pasar a En la silla/, /Pasar a Detalles/, /Marcar «Listo/]) {
      await bz.tap(mine().getByRole("button", { name }).first())
      await sleep(1500)
    }
    await ph.focus({ x: 10, y: 80, width: 410, height: 330 }, { ms: 2200, z: 1.25 })
  })
  await step("cobro", async () => {
    await bz.tap(B.getByRole("button", { name: /Cobrar y entregar/ }).first())
    await sleep(900)
    await bz.tap(dlg().getByRole("button", { name: /Cobrar y entregar/ }).last())
    await sleep(1200)
    await bz.tap(dlg().getByRole("button", { name: /^Efectivo/ }).first())
    await bz.focus(dlg(), { ms: 1800, z: 1.2 })
    await bz.tap(dlg().getByRole("button", { name: /^Cobrar · / }))
    await sleep(2000)
  })
  await Promise.all([ph.card("Multi-POS", "Sin llamadas.", "Reserva y sigue tu turno"), bz.card("Multi-POS", "Tu barbería, en orden.", "WhatsApp 871 526 5468 · Néstor Puentes")])
  await step("cierre")
  await finish("flujo-barberia.mp4")
}
