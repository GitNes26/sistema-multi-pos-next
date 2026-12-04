import test from "node:test"
import assert from "node:assert/strict"
import { lineBuilderInitial, lineEditMode } from "../../src/lib/pos/line-edit.ts"

const product = (over = {}) => ({ productId: "p1", bulk: null, hasOptions: false, options: [], variantCount: 1, ...over })
const line = (over = {}) => ({ key: "k", productId: "p1", variantId: "v1", kind: "standard", qty: 2, ...over })

test("solo se edita lo que se arma (tópicos o tamaños) y aún no va a cocina", () => {
  assert.equal(lineEditMode(line(), product({ hasOptions: true, options: [{ id: "o1" }] })), "builder")
  assert.equal(lineEditMode(line(), product({ variantCount: 3 })), "variant")
  assert.equal(lineEditMode(line(), product()), null)
  assert.equal(lineEditMode(line({ sentQty: 1 }), product({ variantCount: 3 })), null)
  assert.equal(lineEditMode(line(), undefined), null)
  assert.equal(lineEditMode(line({ kind: "bulk", sentQty: 1 }), product({ bulk: { unitId: "kg" } })), "bulk")
})

test("el constructor recibe las elecciones del renglón", () => {
  const initial = lineBuilderInitial(line({ notes: "sin cebolla", selectedOptions: [{ optionId: "o1", optionName: "Extras", valueIds: ["a", "b"], value: "Queso, Tocino", extraPrice: 20 }] }))
  assert.deepEqual(initial.selectedOptions[0].values.map((v) => v.id), ["a", "b"])
  assert.equal(initial.notes, "sin cebolla")
  assert.equal(initial.quantity, 2)
  assert.equal(initial.variantId, "v1")
})
