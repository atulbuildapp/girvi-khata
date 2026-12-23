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
 const payment = c.rows.find(r => r.type === "payment");
assert.equal(payment.toInterest, 200);
assert.equal(payment.toPrincipal, 1000);
assert.equal(c.interestPaid, 200);
assert.equal(c.principalPaid, 1000);
});
test("छोटे payment पर भी ब्याज पहले मूलधन में जुड़ता है", () => {
  const c = compute(L([{ id: "p1", date: "2025-01-31", type: "payment", amount: 50 }]), "2025-01-31");
  assert.equal(c.principal, 10150);
  assert.equal(c.interest, 0);
});
test("अतिरिक्त रकम: ब्याज जोड़कर रकम मूलधन में जुड़ती है और नई सालगिरह शुरू", () => {
  const c = compute(L([{ id: "a1", date: "2025-01-31", type: "advance", amount: 10000 }]), "2025-02-28");
  assert.equal(c.principal, 20200);
  assert.equal(c.interest, 417.47);
  assert.equal(c.capitalised, 200);
  assert.equal(c.rows.find(r => r.type === "advance").principal, 20200);
});
test("एक के बाद एक मूलधन बदलाव पर हर बार नई अवधि", () => {
  const c = compute(L([
    { id: "a1", date: "2025-01-31", type: "advance", amount: 10000 },
    { id: "p1", date: "2025-02-28", type: "payment", amount: 1000 }
  ]), "2025-03-31");
  assert.equal(c.principal, 19617.47);
  assert.equal(c.interest, 392.35);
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
test("3 फरवरी से 2 मार्च एक पूरा महीना", () => {
  assert.equal(monthsBetween("2025-02-03", "2025-03-03"), 1);
});

test("3 फरवरी से 14 फरवरी तक 12 दिन का ब्याज", () => {
  const c = compute({
    amount: 10000,
    date: "2025-02-03",
    rate: 2,
    transactions: [
      { id: "p1", date: "2025-02-14", type: "payment", amount: 1 }
    ]
  }, "2025-03-14");

  const payment = c.rows.find(r => r.type === "payment");
  assert.equal(payment.accruedInterest, 80);
  assert.equal(payment.newPrincipal, 10079);
  assert.equal(c.interest, 201.58);
});

test("पेमेंट के अगले दिन से नई सालगिरह शुरू", () => {
  const loan = {
    amount: 10000,
    date: "2025-01-01",
    rate: 2,
    transactions: [
      { id: "p1", date: "2025-01-14", type: "payment", amount: 1 }
    ]
  };

  const before = compute(loan, "2026-01-14");
  const onDate = compute(loan, "2026-01-15");

  assert.equal(
    before.rows.some(r => r.type === "compound"),
    false
  );

  assert.equal(
    onDate.rows.some(r => r.type === "compound" && r.date === "2026-01-15"),
    true
  );
});
test("एडवांस की तारीख से नई सालगिरह शुरू", () => {
  const loan = {
    amount: 10000,
    date: "2025-01-01",
    rate: 2,
    transactions: [
      { id: "a1", date: "2025-01-14", type: "advance", amount: 1000 }
    ]
  };

  const before = compute(loan, "2026-01-13");
  const onDate = compute(loan, "2026-01-14");

  assert.equal(
    before.rows.some(r => r.type === "compound"),
    false
  );

  assert.equal(
    onDate.rows.some(r => r.type === "compound" && r.date === "2026-01-14"),
    true
  );
});
test("पेमेंट पहले ब्याज और फिर मूलधन में समायोजित होता है", () => {
  const c = compute(
    L([{ id: "p1", date: "2025-01-31", type: "payment", amount: 1200 }]),
    "2025-01-31"
  );

  const payment = c.rows.find(r => r.type === "payment");

  assert.equal(payment.toInterest, 200);
  assert.equal(payment.toPrincipal, 1000);
  assert.equal(c.interestPaid, 200);
  assert.equal(c.principalPaid, 1000);
  assert.equal(c.principal, 9000);
});
test("एडवांस में ब्याज और अतिरिक्त रकम दोनों मूलधन में जुड़ते हैं", () => {
  const c = compute(
    L([{ id: "a1", date: "2025-01-31", type: "advance", amount: 10000 }]),
    "2025-01-31"
  );

  const advance = c.rows.find(r => r.type === "advance");

  assert.equal(advance.accruedInterest, 200);
  assert.equal(c.capitalised, 200);
  assert.equal(c.principal, 20200);
  assert.equal(c.interest, 13.47);
});
test("साल पूरा होने पर ब्याज मूलधन में जुड़े, प्राप्त ब्याज में नहीं", () => {
  const c = compute(L(), "2026-01-01");

  assert.equal(c.capitalised, 2400);
  assert.equal(c.principal, 12400);
  assert.equal(c.interestPaid, 0);
  assert.equal(c.interest, 8.27);
});
test("Advance: ब्याज एक दिन पहले तक और नया मूलधन उसी तारीख से", () => {
  const c = compute({
    amount: 10000,
    date: "2025-02-03",
    rate: 2,
    transactions: [
      {
        id: "a1",
        date: "2025-02-14",
        type: "advance",
        amount: 1000
      }
    ]
  }, "2025-02-14");

  const advance = c.rows.find(r => r.type === "advance");

  assert.equal(advance.accruedInterest, 73.33);
  assert.equal(advance.newPrincipal, 11073.33);
  assert.equal(c.principal, 11073.33);
  assert.equal(c.interest, 7.38);
});
