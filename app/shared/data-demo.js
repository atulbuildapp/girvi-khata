// डेमो मोड: Firebase के बिना, सब कुछ इसी browser में। असली काम के लिए config.js भरें।
import { AppError, cleanLoginId, khataKey, newId } from './util.js';
import { compute, today } from './calc.js';

const KEY = 'girvi-demo';
let mem = { shops: [], data: {} }, sid = null, dev = false;
try { mem = JSON.parse(localStorage.getItem(KEY)) || mem; } catch {}
if (!mem.shops.length) mem.shops.push({ id: 'demo', loginId: 'demo', shopName: 'डेमो ज्वेलर्स', password: 'demo123', active: true });
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { throw new AppError('storageFull'); } };
function syncDemoPrincipalHistory(loanId, loan) {
  const d = shop();

  d.principal_history ||= {};

  const calculated = compute(loan, today());
  const next = {};

  for (const row of calculated.rows) {
    if (!["loan", "payment", "advance", "compound"].includes(row.type)) {
      continue;
    }

    const eventKey = row.type === "loan"
      ? "opening"
      : row.type === "compound"
        ? `${row.date}_${row.periodStart || ""}`
        : String(row.id || row.date);

    const id = `${loanId}__${row.type}__${eventKey}`;

    next[id] = {
      loanId,
      date: row.date,
      type: row.type,
      oldPrincipal: Number(row.oldPrincipal ?? 0),
      accruedInterest: Number(row.accruedInterest ?? row.amount ?? 0),
      amount: Number(row.amount ?? 0),
      newPrincipal: Number(row.newPrincipal ?? row.principal ?? 0),
      periodStart: row.periodStart ?? loan.date,
      periodEnd: row.periodEnd ?? null,
      transactionId: row.id ?? null
    };
  }

  // इस लोन का पुराना इतिहास हटाकर नया इतिहास रखें।
  for (const [id, item] of Object.entries(d.principal_history)) {
    if (item.loanId === loanId) {
      delete d.principal_history[id];
    }
  }

  Object.assign(d.principal_history, next);
}
const copy = x => JSON.parse(JSON.stringify(x));
const session = s => ({ shopId: s.id, loginId: s.loginId, shopName: s.shopName });

export default {
  async restore() {
    let id; try { id = sessionStorage.getItem(KEY); } catch {}
    const s = mem.shops.find(x => x.id === id && x.active);
    if (!s) return null;
    sid = s.id; return session(s);
  },
  async login(loginId, password) {
    const s = mem.shops.find(x => x.loginId === cleanLoginId(loginId) && x.password === password);
    if (!s) throw new AppError('badLogin');
    if (!s.active) throw new AppError('blocked');
    sid = s.id; try { sessionStorage.setItem(KEY, sid); } catch {}
    return session(s);
  },
  async logout() { sid = null; dev = false; try { sessionStorage.removeItem(KEY); } catch {} },
 async load() {
  const d = shop();

  for (const [id, loan] of Object.entries(d.loans)) {
    syncDemoPrincipalHistory(id, loan);
  }

  save();

  return copy({
    clients: Object.entries(d.clients).map(([id, v]) => ({ id, ...v })),
    loans: Object.entries(d.loans).map(([id, v]) => ({ id, ...v }))
  });
},
  async getPhotos(id) { return shop().photos[id] || null; },
  async addClient(data, photos) {
    const d = shop();
    if (Object.values(d.clients).some(c => khataKey(c.khata) === khataKey(data.khata))) throw new AppError('khataUsed');
    const id = newId(); d.clients[id] = data; d.photos[id] = photos; save();
    return copy({ id, ...data });
  },
  async updateClient(id, data, photos) { const d = shop(); Object.assign(d.clients[id], data); d.photos[id] = { ...d.photos[id], ...photos }; save(); },
  async deleteClient(c) { const d = shop(); delete d.clients[c.id]; delete d.photos[c.id]; save(); },
  async addLoan(data) {
  const id = newId();
  shop().loans[id] = data;

  syncDemoPrincipalHistory(id, data);

  save();
  return copy({ id, ...data });
},
  async updateLoan(id, change) {
  const d = shop();

  d.loans[id] = change(copy(d.loans[id]));

  syncDemoPrincipalHistory(id, d.loans[id]);

  save();

  return copy({ id, ...d.loans[id] });
},
  async deleteLoan(id) {
  const d = shop();

  delete d.loans[id];

  d.principal_history ||= {};

  for (const [key, item] of Object.entries(d.principal_history)) {
    if (item.loanId === id) {
      delete d.principal_history[key];
    }
  }

  save();
},

  async devRestore() { return dev ? { email: 'demo' } : null; },
  async devLogin(email, password) {
    if (password !== 'admin123') throw new AppError('badLogin');
    dev = true; return { email };
  },
  async listShops() { return copy(mem.shops); },
  async createShop(loginId, shopName, password) {
    if (mem.shops.some(s => s.loginId === loginId)) throw new AppError('idUsed');
    mem.shops.push({ id: newId(), loginId, shopName, password, active: true }); save();
  },
  async resetPassword(s, password) { mem.shops.find(x => x.id === s.id).password = password; save(); },
  async setActive(s, active) { mem.shops.find(x => x.id === s.id).active = active; save(); },
};
