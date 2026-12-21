import test from "node:test";
import assert from "node:assert/strict";
import { compute, monthsBetween, addMonths } from "../app/shared/calc.js";

const L = (transactions = []) => ({ amount: 10000, date: "2025-01-01", rate: 2, transactions });

test("उसी दिन का एक दिन का ब्याज", () => assert.equal(compute(L(), "2025-01-01").interest, 6.67));
test("जनवरी का पूरा महीना", () => assert.equal(compute(L(), "2025-01-31").interest, 200));
test("साल पूरा होने पर ब्याज मूलधन में जुड़ता है", () => {
  const c = compute(L(), "2026-01-01");
  assert.equal(c.principal, 12400);
  assert.equal(c.interest, 8.27);
  assert.equal(c.capitalised, 2400);
});
test("Payment: ब्याज जोड़कर फिर पूरी रकम मूलधन से घटती है", () => {
  const c = compute(L([{ id: "p1", date: "2025-01-31", type: "payment", amount: 1200 }]), "2025-02-28");
  assert.equal(c.capitalised, 200);
  assert.equal(c.principal, 9000);
  assert.equal(c.interest, 180);
  assert.equal(c.rows.find(r => r.type === "payment").toPrincipal, 1200);
});
test("छोटे payment पर भी ब्याज पहले मूलधन में जुड़ता है", () => {
  const c = compute(L([{ id: "p1", date: "2025-01-31", type: "payment", amount: 50 }]), "2025-01-31");
  assert.equal(c.principal, 10150);
  assert.equal(c.interest, 0);
});
test("अतिरिक्त रकम: ब्याज जोड़कर रकम मूलधन में जुड़ती है और नई सालगिरह शुरू", () => {
  const c = compute(L([{ id: "a1", date: "2025-01-31", type: "advance", amount: 10000 }]), "2025-02-28");
  assert.equal(c.principal, 20200);
  assert.equal(c.interest, 404);
  assert.equal(c.capitalised, 200);
  assert.equal(c.rows.find(r => r.type === "advance").principal, 20200);
});
test("एक के बाद एक मूलधन बदलाव पर हर बार नई अवधि", () => {
  const c = compute(L([
    { id: "a1", date: "2025-01-31", type: "advance", amount: 10000 },
    { id: "p1", date: "2025-02-28", type: "payment", amount: 1000 }
  ]), "2025-03-31");
  assert.equal(c.principal, 19604);
  assert.equal(c.interest, 431.29);
});
test("पूरा भुगतान होने पर लोन बंद", () => {
  const c = compute(L([{ id: "p1", date: "2025-01-31", type: "payment", amount: 10200 }]), "2025-02-28");
  assert.equal(c.total, 0);
  assert.ok(c.closed);
});
test("महीने के आखिरी दिन की गणना", () => {
  assert.equal(addMonths("2025-01-31", 1), "2025-02-28");
  assert.equal(monthsBetween("2025-01-31", "2025-02-28"), 1);
});
test("पुराने Firebase payments को भी पढ़ता है", () => {
  const c = compute({ amount: 10000, date: "2025-01-01", rate: 2, payments: [{ id: "old", date: "2025-01-31", amount: 1200 }] }, "2025-02-28");
  assert.equal(c.principal, 9000);
  assert.equal(c.interest, 180);
});
