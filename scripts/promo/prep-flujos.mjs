// Prepara «Híbrido Demo» (base de pruebas) para los videos de flujo: aplica las plantillas de autolavado y barbería,
// deja la jornada amplia del personal, sus servicios, el vehículo del cliente y limpia órdenes y citas anteriores.
//   node scripts/promo/prep.mjs demo@multi-pos.com Híbrido; node scripts/promo/prep-flujos.mjs   (con el servidor de pruebas en 3107)
import fs from "node:fs"
import { createRequire } from "node:module"
import { chromium } from "@playwright/test"
import { login, base } from "./lib.mjs"
const require = createRequire(import.meta.url)
const env = JSON.parse(fs.readFileSync(".env.test-demo.local", "utf8"))
const url = new URL(env.DATABASE_URL)
if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.startsWith("/multi_pos_test_")) throw new Error("Solo contra la base de pruebas local")
const { PrismaClient } = require("@prisma/client")
const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL })

const browser = await chromium.launch()
const state = await login(browser, { url: "/auth/login", id: "demo@multi-pos.com" })
const ctx = await browser.newContext({ storageState: state })
for (const key of ["carwash", "barber"]) {
  const r = await ctx.request.post(base + "/api/settings/templates", { data: { key }, timeout: 180000 })
  console.log("plantilla", key, r.status(), (await r.text()).slice(0, 160))
}
await browser.close()

const org = await db.organization.findFirst({ where: { name: "Híbrido Demo" } })
const w = { organizationId: org.id }
const orders = (await db.serviceOrder.findMany({ where: w, select: { id: true } })).map((o) => o.id)
await db.serviceOrderEvent.deleteMany({ where: { orderId: { in: orders } } })
await db.serviceOrderItem.deleteMany({ where: { orderId: { in: orders } } })
await db.serviceOrder.deleteMany({ where: w })
const appts = (await db.appointment.findMany({ where: w, select: { id: true } })).map((a) => a.id)
await db.appointmentEvent.deleteMany({ where: { appointmentId: { in: appts } } })
await db.appointment.deleteMany({ where: w })
console.log("limpiado: órdenes", orders.length, "citas", appts.length)

const services = [["Lavado básico", 30], ["Lavado completo", 60], ["Encerado", 90], ["Corte", 30], ["Barba", 30], ["Corte y barba", 60]]
const employees = await db.employee.findMany({ where: { organizationId: org.id, isActive: true }, take: 3, orderBy: { createdAt: "asc" } })
// En esta base de pruebas algunos servicios quedaron sin presentación (reseed incompleto): se les crea la «Default».
const prices = { "Lavado básico": 80, "Lavado completo": 150, Encerado: 250, Corte: 150, Barba: 100, "Corte y barba": 220 }
for (const [name, price] of Object.entries(prices)) {
  const p = await db.product.findFirst({ where: { organizationId: org.id, name }, include: { variants: true } })
  if (p && !p.variants.length) await db.productVariant.create({ data: { organizationId: org.id, productId: p.id, name: "Default", price } })
}
for (const e of employees) {
  await db.employee.update({ where: { id: e.id }, data: { workDays: [0, 1, 2, 3, 4, 5, 6], shiftStart: "08:00", shiftEnd: "22:00" } })
  for (const [name, durationMin] of services) {
    const v = await db.productVariant.findFirst({ where: { organizationId: org.id, product: { name } } })
    if (!v) { console.log("sin variante", name); continue }
    await db.employeeService.upsert({ where: { employeeId_variantId: { employeeId: e.id, variantId: v.id } }, update: { durationMin, isActive: true }, create: { organizationId: org.id, employeeId: e.id, variantId: v.id, durationMin } })
  }
}
const u = await db.user.findFirst({ where: { email: "hcli-001@hibrido.local" } })
const c = await db.customer.findFirst({ where: { organizationId: org.id, userId: u.id } })
if (!(await db.customerAsset.findFirst({ where: { customerId: c.id } })))
  await db.customerAsset.create({ data: { organizationId: org.id, customerId: c.id, kind: "vehicle", label: "Nissan Versa gris", reference: "ABC-123-D", brand: "Nissan", model: "Versa", color: "Gris", size: "mediano" } })
// Etapas propias de la barbería (sin ellas sus órdenes tomarían las del autolavado).
if (!(await db.serviceFlow.findFirst({ where: { organizationId: org.id, name: "Barbería" } }))) {
  const cuts = await db.product.findMany({ where: { organizationId: org.id, name: { in: ["Corte", "Barba", "Corte y barba"] } }, select: { id: true } })
  await db.serviceFlowService.deleteMany({ where: { productId: { in: cuts.map((c) => c.id) } } })
  await db.serviceFlow.create({ data: { organizationId: org.id, name: "Barbería", stages: { create: [["En espera"], ["En la silla"], ["Detalles"], ["Listo", true]].map(([label, ready], sortOrder) => ({ label, sortOrder, isReady: Boolean(ready), notifyCustomer: Boolean(ready) })) }, services: { create: cuts.map((c) => ({ productId: c.id })) } } })
}
// Identificadores que usa la grabación para crear a otros clientes en la fila.
const variantOf = async (name) => (await db.productVariant.findFirst({ where: { organizationId: org.id, product: { name } } })).id
const stationOf = async (name) => (await db.serviceStation.findFirst({ where: { organizationId: org.id, name } })).id
fs.mkdirSync("scripts/promo/out", { recursive: true })
fs.writeFileSync("scripts/promo/out/flujo-ids.json", JSON.stringify({ basico: await variantOf("Lavado básico"), encerado: await variantOf("Encerado"), corte: await variantOf("Corte"), barba: await variantOf("Barba"), bahia2: await stationOf("Bahía 2"), silla2: await stationOf("Silla 2"), silla3: await stationOf("Silla 3") }))
// Cada video muestra solo lo de su giro: con `autolavado` o `barberia` se apaga temporalmente lo del otro (sin argumento, todo activo).
const solo = process.argv[2]
const groups = { autolavado: { products: ["Lavado básico", "Lavado completo", "Encerado"], kind: "bay", flow: "Autolavado" }, barberia: { products: ["Corte", "Barba", "Corte y barba"], kind: "chair", flow: "Barbería" } }
for (const [key, g] of Object.entries(groups)) {
  const isActive = !groups[solo] || solo === key
  await db.product.updateMany({ where: { organizationId: org.id, name: { in: g.products } }, data: { isActive } })
  await db.serviceStation.updateMany({ where: { organizationId: org.id, kind: g.kind }, data: { isActive } })
  await db.serviceFlow.updateMany({ where: { organizationId: org.id, name: g.flow }, data: { isActive } })
}
await db.customerAsset.updateMany({ where: { customerId: c.id, reference: "ABC-123-D" }, data: { isActive: solo !== "barberia" } })
console.log("cliente:", c.fullName, "| personal:", employees.map((e) => e.fullName).join(", "))
console.log("lugares:", (await db.serviceStation.findMany({ where: w, select: { name: true } })).map((s) => s.name).join(", "))
await db.$disconnect()
