import { checkAndroidUpdate } from '../shared/update.js';
import { api, DEMO, cleanLoginId, validLoginId, AppError } from '../shared/data.js';
import { t, toggleLang, langButton } from '../shared/i18n.js';
import { esc, $, field, toast, dialog, busy, fail } from '../shared/ui.js';

const root = document.getElementById('app');
let session = null, shops = [];

function render() {
  if (!session) {
    root.innerHTML = `<main><form class="card login"><div class="row"><h2 class="grow">${t('devApp')}</h2>${langButton()}</div>
      ${DEMO ? `<p class="demo">${t('demoDev')}</p>` : ''}
      ${field('email', t('email'), 'type="email" required')}${field('password', t('password'), 'type="password" required')}
      <div class="row end"><button>${t('login')}</button></div></form></main>`;
    $('form').onsubmit = e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      busy(e.submitter, async () => { session = await api.devLogin(f.email, f.password); await refresh(); });
    };
    return;
  }
  root.innerHTML = `<header class="top"><h1>${t('devApp')}</h1>${langButton()}<button class="ghost" data-act="logout">${t('logout')}</button></header>
  <main>
    <form class="card" id="new"><h3>${t('newShop')}</h3><div class="grid2">
      ${field('shopName', t('shopName'), 'required maxlength="60"')}
      ${field('loginId', t('loginId'), 'required autocapitalize="none" autocomplete="off"')}
      ${field('password', t('password'), 'required minlength="6" autocomplete="new-password"')}
    </div><small>${t('idHint')} · ${t('passHint')}</small><div class="row end"><button>${t('create')}</button></div></form>
    <h3>${t('shops')} (${shops.length})</h3>
    ${shops.map(s => `<div class="card row"><div class="grow"><b>${esc(s.shopName)}</b><br>ID: ${esc(s.loginId)}
      <span class="badge ${s.active ? 'ok' : 'no'}">${t(s.active ? 'active' : 'inactive')}</span></div>
      <button class="alt" data-act="reset" data-id="${esc(s.id)}">${t('reset')}</button>
      <button class="ghost" data-act="toggle" data-id="${esc(s.id)}">${t(s.active ? 'block' : 'unblock')}</button></div>`).join('')}
  </main>`;
  $('#new').onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), id = cleanLoginId(f.loginId);
    busy(e.submitter, async () => {
      if (!validLoginId(id)) return toast(t('idHint'));
      await api.createShop(id, f.shopName.trim(), f.password);
      toast(t('created')); await refresh();
    });
  };
}

async function refresh() {
  shops = (await api.listShops()).sort((a, b) => a.shopName.localeCompare(b.shopName));
  render();
}

root.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const s = shops.find(x => x.id === b.dataset.id);
  const acts = {
    lang: () => { toggleLang(); render(); },
    logout: async () => { await api.logout(); session = null; render(); },
    reset: () => dialog(`<h3>${t('reset')}: ${esc(s.loginId)}</h3>${field('password', t('newPass'), 'required minlength="6" autocomplete="new-password"')}`,
      async f => { await api.resetPassword(s, f.password); toast(t('resetDone')); await refresh(); }),
    toggle: () => busy(b, async () => { await api.setActive(s, !s.active); await refresh(); }),
  };
  acts[b.dataset.act]?.();
});

try { session = await api.devRestore(); if (session) await refresh(); else render(); }
catch (e) { fail(e); render(); }

// ऐप खुलने पर नया Android अपडेट उपलब्ध है या नहीं, जाँचें।
checkAndroidUpdate('developer');
