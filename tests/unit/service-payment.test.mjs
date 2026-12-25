import test from "node:test"
import assert from "node:assert/strict"
import { parseServicePayments, settlePayments } from "../../src/lib/payments/service-payment.ts"
import { promotionOnScreen } from "../../src/lib/service-orders/turns-banners.ts"

test("el cuerpo anterior { method } sigue cobrando exactamente el total", () => {
  assert.deepEqual(settlePayments(parseServicePayments({ method: "card" }), 174), { ok: true, payments: [{ method: "card", amount: 174 }], changeGiven: 0 })
  assert.equal(parseServicePayments({})[0].method, "cash")
})

test("rechaza métodos no permitidos y montos inválidos", () => {
  assert.equal(parseServicePayments({ method: "wallet" }), null)
  assert.equal(parseServicePayments({ payments: [] }), null)
  assert.equal(parseServicePayments({ payments: [{ method: "cash", amount: -1 }] }), null)
  assert.equal(parseServicePayments({ payments: [{ method: "cash", amount: "x" }] }), null)
})

test("efectivo con cambio y pago dividido", () => {
  assert.equal(settlePayments([{ method: "cash", amount: 200 }], 174).changeGiven, 26)
  assert.equal(settlePayments([{ method: "card", amount: 100 }, { method: "cash", amount: 100 }], 174).changeGiven, 26)
})

test("no alcanza o la tarjeta excede el total", () => {
  assert.equal(settlePayments([{ method: "cash", amount: 100 }], 174).ok, false)
  assert.equal(settlePayments([{ method: "card", amount: 200 }], 174).ok, false)
})

test("la pantalla de turnos solo anuncia promociones vigentes y públicas", () => {
  const base = { couponCode: null, requiresCustomer: false, startsAt: null, endsAt: null, weekdays: null, startTime: null, endTime: null, maxUses: null, usesCount: 0 }
  const now = new Date("2026-12-24T18:00:00Z") // jueves 12:00 en Ciudad de México
  assert.equal(promotionOnScreen(base, now), true)
  assert.equal(promotionOnScreen({ ...base, couponCode: "VIP" }, now), false)
  assert.equal(promotionOnScreen({ ...base, requiresCustomer: true }, now), false)
  assert.equal(promotionOnScreen({ ...base, weekdays: "4" }, now), true)
  assert.equal(promotionOnScreen({ ...base, weekdays: "1,2" }, now), false)
  assert.equal(promotionOnScreen({ ...base, startTime: "13:00" }, now), false)
  assert.equal(promotionOnScreen({ ...base, maxUses: 5, usesCount: 5 }, now), false)
})
