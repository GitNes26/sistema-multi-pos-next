import test from "node:test"
import assert from "node:assert/strict"
import { narrowAccess } from "../../src/lib/station/pin.ts"

const full = (role) => role === "owner"
const access = (role, ...permissions) => ({ role, permissions })

test("en un equipo compartido solo se puede lo que permiten la cuenta y la persona", () => {
  assert.deepEqual(narrowAccess(access("cashier", "pos.use", "cash.open"), access("cashier", "pos.use", "cash.close"), full).permissions, ["pos.use"])
})

test("una cuenta o persona con acceso total no amplía a la otra", () => {
  const cashier = access("cashier", "pos.use")
  const owner = access("owner")
  assert.equal(narrowAccess(owner, cashier, full), cashier)
  assert.equal(narrowAccess(cashier, owner, full), cashier)
})
