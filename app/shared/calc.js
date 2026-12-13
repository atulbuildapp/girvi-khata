// ब्याज की पूरी calculation यहीं है। कुछ भी Firebase में save नहीं होता।
const DAY = 86400000;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = d => d.toISOString().slice(0, 10);
export const addDays = (s, n) => fmt(new Date(parse(s).getTime() + n * DAY));
export const today = () => { const d = new Date(); return fmt(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };

export function addMonths(s, n) {
  const d = parse(s), y = d.getUTCFullYear(), m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fmt(new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))));
}

// start से end (end शामिल नहीं) तक कितने महीने: पूरे महीने + बचे दिन/30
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
 * loan = {amount, date, rate (% प्रति महीना), payments:[{id,date,amount}]}
 * asOf वाले दिन का ब्याज शामिल होता है।
 */
export function compute(loan, asOf = today()) {
  const start = loan.date, rate = Number(loan.rate) / 100;
  let principal = Number(loan.amount), interest = 0, done = start, year = 1;
  let interestPaid = 0, principalPaid = 0, capitalised = 0, excess = 0;
  const rows = [];
  const row = (date, type, extra = {}) =>
    rows.push({ date, type, principal: r2(principal), interest: r2(interest), balance: r2(principal + interest), ...extra });
  if (asOf >= start) row(start, 'loan', { amount: principal });

  // done (शामिल नहीं) से end तक ब्याज जोड़ो, बीच में साल पूरा हो तो ब्याज मूलधन में
  const accrue = end => {
    while (done < end) {
      const anniversary = addMonths(start, 12 * year);
      if (done >= anniversary) {
        if (interest > 0) {
          const amt = interest;
          principal = r2(principal + interest); capitalised = r2(capitalised + amt); interest = 0;
          row(anniversary, 'compound', { amount: r2(amt) });
        }
        year++;
        continue;
      }
      const stop = end < anniversary ? end : anniversary;
      interest += principal * rate * (monthsBetween(start, stop) - monthsBetween(start, done));
      done = stop;
    }
  };

  const payments = [...(loan.payments || [])]
    .filter(p => p.date >= start && p.date <= asOf)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const p of payments) {
    accrue(addDays(p.date, 1));
    interest = r2(interest);
    let left = Number(p.amount);
    const toInterest = r2(Math.min(left, interest)); left = r2(left - toInterest); interest = r2(interest - toInterest);
    const toPrincipal = r2(Math.min(left, principal)); left = r2(left - toPrincipal); principal = r2(principal - toPrincipal);
    interestPaid = r2(interestPaid + toInterest); principalPaid = r2(principalPaid + toPrincipal); excess = r2(excess + left);
    row(p.date, 'payment', { amount: Number(p.amount), toInterest, toPrincipal, id: p.id, note: p.note });
  }
  if (asOf >= start) accrue(addDays(asOf, 1));

  return {
    principal: r2(principal), interest: r2(interest), total: r2(principal + interest),
    interestPaid, principalPaid, capitalised, excess, rows,
    closed: payments.length > 0 && r2(principal + interest) <= 0,
  };
}
