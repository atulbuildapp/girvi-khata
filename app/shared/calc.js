// ब्याज की गणना केवल ऐप में होती है। रोज़ाना ब्याज Firebase में सेव नहीं होता।
const DAY = 86400000;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = d => d.toISOString().slice(0, 10);
export const addDays = (s, n) => fmt(new Date(parse(s).getTime() + n * DAY));
export const today = () => { const d = new Date(); return fmt(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };

export function addMonths(s, n) {
  const d = parse(s), y = d.getUTCFullYear(), m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fmt(new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))));
}

// start से end (end शामिल नहीं): पूरे महीने + बचे दिन/30
export function monthsBetween(start, end) {
  if (end <= start) return 0;
  const a = parse(start), b = parse(end);
  let n = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  if (addMonths(start, n) > end) n--;
  const days = Math.round((b - parse(addMonths(start, n))) / DAY);
  return n + Math.min(days, 30) / 30;
}
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;

/**
 * नया transaction format:
 * transactions: [{id,date,type:'payment'|'advance',amount,note}]
 * payment: पहले तारीख तक का ब्याज मूलधन में जोड़ा, फिर भुगतान मूलधन से घटाया।
 * advance: पहले ब्याज मूलधन में जोड़ा, फिर दी गई रकम मूलधन में जोड़ी।
 * पुराने payments भी compatibility के लिए पढ़े जाते हैं।
 */
export function compute(loan, asOf = today()) {
  const start = loan.date, rate = Number(loan.rate) / 100;
  let principal = r2(Number(loan.amount)), interest = 0, anchor = start, done = start;
  let capitalised = 0, interestPaid = 0, principalPaid = 0, excess = 0;
  const rows = [];
  const row = (date, type, extra = {}) => rows.push({
    date, type, principal: r2(principal), interest: r2(interest),
    balance: r2(principal + interest), anchor, ...extra
  });
  if (asOf < start) return { principal, interest: 0, total: principal, capitalised: 0, interestPaid: 0, principalPaid: 0, excess: 0, rows: [], closed: false };
  row(start, "loan", { amount: principal });

  const accrue = end => {
    while (done < end) {
      const anniversary = addMonths(anchor, 12);
      if (done >= anniversary) {
        const amount = r2(interest);
        if (amount > 0) {
          principal = r2(principal + amount);
          capitalised = r2(capitalised + amount);
          interest = 0;
          row(anniversary, "compound", { amount, periodStart: anchor, periodEnd: anniversary });
        }
        anchor = anniversary;
        continue;
      }
      const stop = end < anniversary ? end : anniversary;
      interest = r2(interest + principal * rate *
        (monthsBetween(anchor, stop) - monthsBetween(anchor, done)));
      done = stop;
    }
  };

  const events = [
    ...(loan.transactions || []),
    ...(loan.payments || []).filter(p => !(loan.transactions || []).some(x => x.id === p.id))
      .map(p => ({ ...p, type: "payment" }))
  ].filter(x => x.date >= start && x.date <= asOf)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));

  for (const ev of events) {
    accrue(addDays(ev.date, 1));
    interest = r2(interest);
    const accrued = interest;
    principal = r2(principal + accrued);
    capitalised = r2(capitalised + accrued);
    interest = 0;

    const amount = r2(Number(ev.amount));
    if (ev.type === "advance") {
      principal = r2(principal + amount);
      row(ev.date, "advance", { amount, accruedInterest: accrued, oldPrincipal: r2(principal - amount - accrued), newPrincipal: principal, id: ev.id, note: ev.note, periodStart: anchor });
    } else {
      const paid = r2(Math.min(amount, principal));
      principal = r2(principal - paid);
      const over = r2(amount - paid);
      excess = r2(excess + over);
      principalPaid = r2(principalPaid + paid);
      row(ev.date, "payment", { amount, accruedInterest: accrued, toPrincipal: paid, toInterest: 0, excess: over, newPrincipal: principal, id: ev.id, note: ev.note, periodStart: anchor });
    }
    anchor = ev.date;
    done = addDays(ev.date, 1);
    // तारीख पर नया मूलधन बनने के बाद अगली अवधि शुरू होती है।
  }

  accrue(addDays(asOf, 1));
  return {
    principal: r2(principal), interest: r2(interest), total: r2(principal + interest),
    interestPaid, principalPaid, capitalised, excess, rows,
    closed: events.length > 0 && r2(principal + interest) <= 0
  };
}
