import test from 'node:test';
import assert from 'node:assert/strict';
import { compute, monthsBetween, addMonths } from '../app/shared/calc.js';
const L = (payments = []) => ({ amount: 10000, date: '2025-01-01', rate: 2, payments });

test('उसी दिन का 1 दिन का ब्याज', () => assert.equal(compute(L(), '2025-01-01').interest, 6.67));
test('1 जनवरी से 31 जनवरी = 1 महीना', () => assert.equal(compute(L(), '2025-01-31').interest, 200));
test('12 महीने = 2400, अभी मूलधन नहीं बढ़ा', () => {
  const c = compute(L(), '2025-12-31');
  assert.equal(c.principal, 10000); assert.equal(c.interest, 2400);
});
test('साल पूरा होने पर ब्याज मूलधन में', () => {
  const c = compute(L(), '2026-01-31');
  assert.equal(c.principal, 12400); assert.equal(c.interest, 248); assert.equal(c.capitalised, 2400);
});
test('दो साल', () => assert.equal(compute(L(), '2026-12-31').total, 15376));
test('payment पहले ब्याज में, बाकी मूलधन में', () => {
  const c = compute(L([{ date: '2025-01-31', amount: 1200 }]), '2025-02-28');
  assert.equal(c.interestPaid, 200); assert.equal(c.principal, 9000); assert.equal(c.interest, 180);
});
test('कम payment: सिर्फ ब्याज घटेगा', () => {
  const c = compute(L([{ date: '2025-01-31', amount: 50 }]), '2025-01-31');
  assert.equal(c.principal, 10000); assert.equal(c.interest, 150);
});
test('पूरा चुकाने पर loan बंद, आगे ब्याज नहीं', () => {
  const c = compute(L([{ date: '2025-01-31', amount: 10200 }]), '2027-01-01');
  assert.equal(c.total, 0); assert.ok(c.closed); assert.equal(c.excess, 0);
});
test('महीने के आखिर की तारीख', () => {
  assert.equal(addMonths('2025-01-31', 1), '2025-02-28');
  assert.equal(monthsBetween('2025-01-31', '2025-02-28'), 1);
});
test('ब्याज कभी घटता नहीं', () => {
  let prev = 0, d = new Date(Date.UTC(2025, 0, 1));
  for (let i = 0; i < 1100; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    const t = compute({ ...L(), date: '2025-01-01' }, d.toISOString().slice(0, 10)).total;
    assert.ok(t >= prev, d.toISOString()); prev = t;
  }
});
