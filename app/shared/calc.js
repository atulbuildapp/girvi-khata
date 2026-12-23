// ब्याज की गणना ऐप में होगी। रोज़ाना ब्याज Firebase में सेव नहीं होगा।

const DAY = 86400000;

const parse = s => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

const fmt = d => d.toISOString().slice(0, 10);

export const addDays = (s, n) =>
  fmt(new Date(parse(s).getTime() + n * DAY));

export const today = () => {
  const d = new Date();
  return fmt(new Date(Date.UTC(
    d.getFullYear(),
    d.getMonth(),
    d.getDate()
  )));
};

export function addMonths(s, n) {
  const d = parse(s);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  return fmt(new Date(Date.UTC(
    y, m, Math.min(d.getUTCDate(), last)
  )));
}

// Start से End तक, End शामिल नहीं।
export function monthsBetween(start, end) {
  if (end <= start) return 0;

  const a = parse(start);
  const b = parse(end);

  let n =
    (b.getUTCFullYear() - a.getUTCFullYear()) * 12 +
    b.getUTCMonth() - a.getUTCMonth();

  if (addMonths(start, n) > end) n--;

  const days = Math.round(
    (b - parse(addMonths(start, n))) / DAY
  );

  return n + Math.min(days, 30) / 30;
}

const r2 = x =>
  Math.round((x + Number.EPSILON) * 100) / 100;

export function compute(loan, asOf = today()) {
  const start = loan.date;
  const rate = Number(loan.rate) / 100;

  let principal = r2(Number(loan.amount));
  let interest = 0;

  // वर्तमान ब्याज अवधि की सालगिरह
  let anchor = start;

  // अगली गणना किस तारीख से शुरू होगी
  let done = start;

  let capitalised = 0;
  let interestPaid = 0;
  let principalPaid = 0;
  let excess = 0;

  const rows = [];

  const row = (date, type, extra = {}) => {
    rows.push({
      date,
      type,
      principal: r2(principal),
      interest: r2(interest),
      balance: r2(principal + interest),
      anchor,
      ...extra
    });
  };

  if (asOf < start) {
    return {
      principal,
      interest: 0,
      total: principal,
      capitalised: 0,
      interestPaid: 0,
      principalPaid: 0,
      excess: 0,
      rows: [],
      closed: false
    };
  }

  row(start, "loan", { amount: principal });

  // end तारीख शामिल नहीं होगी।
  const accrue = end => {
    while (done < end) {
      const anniversary = addMonths(anchor, 12);

      // पूरा साल होने पर ब्याज मूलधन में जोड़ें।
      if (done >= anniversary) {
        const amount = r2(interest);

        if (amount > 0) {
          const oldPrincipal = r2(principal);

          principal = r2(principal + amount);
          capitalised = r2(capitalised + amount);
          interest = 0;

          row(anniversary, "compound", {
            amount,
            oldPrincipal,
            newPrincipal: principal,
            periodStart: anchor,
            periodEnd: anniversary
          });
        }

        anchor = anniversary;
        continue;
      }

      const stop =
        end < anniversary ? end : anniversary;

      const addedMonths =
        monthsBetween(anchor, stop) -
        monthsBetween(anchor, done);

      interest = r2(
        interest + principal * rate * addedMonths
      );

      done = stop;
    }
  };

  // पुराने payments को भी पढ़ेंगे।
  const transactions = loan.transactions || [];

  const events = [
    ...transactions,
    ...(loan.payments || [])
      .filter(p =>
        !transactions.some(x => x.id === p.id)
      )
      .map(p => ({ ...p, type: "payment" }))
  ]
    .filter(x =>
      x.date >= start &&
      x.date <= asOf &&
      Number(x.amount) > 0
    )
    .sort((a, b) =>
      a.date.localeCompare(b.date) ||
      String(a.id).localeCompare(String(b.id))
    );

for (const ev of events) {
  // Payment: तारीख सहित ब्याज।
  // Advance: तारीख से एक दिन पहले तक ब्याज।
  const eventEnd = ev.type === "advance"
    ? ev.date
    : addDays(ev.date, 1);

  accrue(eventEnd);

  interest = r2(interest);

  const accrued = interest;
  const oldPrincipal = r2(principal);
  const amount = r2(Number(ev.amount));

  if (ev.type === "advance") {
    // Advance पर पुराना बचा ब्याज मूलधन में जोड़ें।
    principal = r2(principal + accrued);
    capitalised = r2(capitalised + accrued);
    interest = 0;

    // Advance की रकम भी मूलधन में जोड़ें।
    principal = r2(principal + amount);

    row(ev.date, "advance", {
      amount,
      accruedInterest: accrued,
      oldPrincipal,
      newPrincipal: principal,
      id: ev.id,
      note: ev.note,
      periodStart: anchor
    });

    // Advance की तारीख से नई ब्याज अवधि।
    anchor = ev.date;
    done = ev.date;

 } else {
    // PAYMENT: पहले ब्याज मूलधन में जोड़ें, फिर भुगतान घटाएँ।
    const totalBeforePayment = r2(principal + accrued);

    const paidInterest = r2(Math.min(amount, accrued));
    const remainingPayment = r2(amount - paidInterest);

    const paidPrincipal = r2(
      Math.min(remainingPayment, principal)
    );

    const paid = r2(paidInterest + paidPrincipal);
    const over = r2(amount - paid);

    // बचा हुआ ब्याज भी अब मूलधन में शामिल रहेगा।
    principal = r2(Math.max(0, totalBeforePayment - amount));
    interest = 0;

    capitalised = r2(capitalised + accrued);

    excess = r2(excess + over);
    interestPaid = r2(interestPaid + paidInterest);
    principalPaid = r2(principalPaid + paidPrincipal);

    row(ev.date, "payment", {
      amount,
      accruedInterest: accrued,
      oldPrincipal,
      toInterest: paidInterest,
      toPrincipal: paidPrincipal,
      excess: over,
      newPrincipal: principal,
      id: ev.id,
      note: ev.note,
      periodStart: anchor
    });

    // भुगतान के अगले दिन से नई ब्याज अवधि।
    anchor = addDays(ev.date, 1);
    done = anchor;
  }
}

  // आज की तारीख तक ब्याज निकालें।
  // आज का दिन भी शामिल होगा।
  accrue(addDays(asOf, 1));

  return {
    principal: r2(principal),
    interest: r2(interest),
    total: r2(principal + interest),
    interestPaid,
    principalPaid,
    capitalised,
    excess,
    rows,
    closed:
      events.length > 0 &&
      r2(principal + interest) <= 0
  };
}