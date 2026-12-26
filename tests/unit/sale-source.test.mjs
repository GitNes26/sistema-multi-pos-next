import test from "node:test"
import assert from "node:assert/strict"
import { parseSaleSource, parseSaleSourceParam, sourceCoverageError } from "../../src/lib/pos/sale-source.ts"

const line = (quantity, unitPrice = 80, variantId = "v1") => ({ productId: "p1", variantId, quantity, unitPrice })
const required = { items: [line(2)], discount: 0, discountLabel: "" }

test("el origen solo acepta tipos conocidos", () => {
  assert.deepEqual(parseSaleSourceParam("appointment:abc"), { type: "appointment", id: "abc" })
  for (const bad of ["otro:abc", "appointment", "", null]) assert.equal(parseSaleSourceParam(bad), null)
  assert.equal(parseSaleSource({ type: "reservation", id: 5 }), null)
})

test("el ticket puede llevar extras, repartidos en varios renglones", () => {
  assert.equal(sourceCoverageError(required, { items: [line(1), line(1), line(3, 25, "v2")], discounts: [] }), null)
})

test("no se puede quitar ni abaratar lo que se cobra", () => {
  assert.ok(sourceCoverageError(required, { items: [line(1)], discounts: [] }))
  assert.ok(sourceCoverageError(required, { items: [line(2, 1)], discounts: [] }))
  assert.ok(sourceCoverageError({ ...required, items: [line(1), line(1)] }, { items: [line(1)], discounts: [] }))
})

test("el descuento de paquete debe venir completo", () => {
  const rent = { items: [line(1)], discount: 10, discountLabel: "Paquete: fiesta" }
  assert.ok(sourceCoverageError(rent, { items: [line(1)], discounts: [] }))
  assert.equal(sourceCoverageError(rent, { items: [line(1)], discounts: [{ label: "Paquete: fiesta", amount: 10 }] }), null)
})
