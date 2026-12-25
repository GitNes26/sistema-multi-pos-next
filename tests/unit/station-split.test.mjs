import assert from "node:assert/strict";
import { test } from "node:test";
import { employeeCodeCandidates, PIN_PATTERN } from "../../src/lib/station/pin.ts";
import { splitShares } from "../../src/lib/payments/split.ts";
import { parseServicePayments, parseTip, settlePayments } from "../../src/lib/payments/service-payment.ts";

test("el número de empleado acepta el código completo o solo la cifra", () => {
  assert.deepEqual(employeeCodeCandidates(" 7 "), ["7", "EMP-7", "EMP-007", "EMP-0007"]);
  assert.ok(employeeCodeCandidates("502").includes("EMP-502"));
  assert.deepEqual(employeeCodeCandidates("emp-0007"), ["EMP-0007"]);
  assert.deepEqual(employeeCodeCandidates(""), []);
});

test("el PIN son 4 números", () => {
  for (const ok of ["1234", "0007"]) assert.ok(PIN_PATTERN.test(ok));
  for (const bad of ["123", "12345", "12a4", ""]) assert.ok(!PIN_PATTERN.test(bad));
});

test("dividir la cuenta siempre suma exactamente el total", () => {
  assert.deepEqual(splitShares(100, 3), [33.33, 33.33, 33.34]);
  assert.deepEqual(splitShares(90, [2, 1]), [60, 30]);
  assert.deepEqual(splitShares(50, []), []);
});

test("el cobro de servicios acepta varias tarjetas, crédito y propina", () => {
  const payments = parseServicePayments({
    payments: [
      { method: "card", amount: 40 },
      { method: "card", amount: 40 },
      { method: "credit", amount: 20 },
      { method: "cash", amount: 50 },
    ],
  });
  assert.equal(payments.length, 4);
  const settled = settlePayments(payments, 140);
  assert.equal(settled.ok, true);
  assert.equal(settled.changeGiven, 10);
  assert.equal(parseTip({ tip: 15.5 }), 15.5);
  assert.equal(parseTip({}), 0);
  assert.equal(parseTip({ tip: -1 }), null);
});
