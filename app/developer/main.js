import { checkAndroidUpdate } from '../shared/update.js';
import { api, DEMO, cleanLoginId, validLoginId, AppError } from '../shared/data.js';
import { t, toggleLang, langButton } from '../shared/i18n.js';
import { esc, $, field, toast, dialog, busy, fail } from '../shared/ui.js';

const root = document.getElementById('app');
let session = null, shops = [];

function passwordField(name, label, attrs = '') {
  return `
    <div class="password-wrap">
      ${field(name, label, `type="password" ${attrs}`)}
      <button type="button" class="password-toggle" aria-label="Show password">👁</button>
    </div>`;
}

function enablePasswordToggle() {
  document.querySelectorAll('.password-toggle').forEach(button => {
    button.onclick = () => {
      const input = button.parentElement.querySelector('input');
      if (!input) return;

      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      button.textContent = visible ? '🙈' : '👁';
      button.setAttribute(
        'aria-label',
        visible ? 'Hide password' : 'Show password'
      );
    };
  });
}

function isShopOnline(shop) {
  const lastSeen = shop.lastSeenAt?.toMillis?.();

  if (!lastSeen) return false;

  return Date.now() - lastSeen <= 12 * 60 * 1000;
}

function render() {
  if (!session) {
    root.innerHTML = `
      <main>
        <form class="card login">
          <div class="row">
            <h2 class="grow">${t('devApp')}</h2>
            ${langButton()}
          </div>
          ${DEMO ? `<p class="demo">${t('demoDev')}</p>` : ''}
          ${field('email', t('email'), 'type="email" required')}
          ${passwordField('password', t('password'), 'required')}
          <div class="row end">
            <button>${t('login')}</button>
          </div>
        </form>
      </main>`;

    enablePasswordToggle();

    $('form').onsubmit = e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));

      busy(e.submitter, async () => {
        session = await api.devLogin(f.email, f.password);
        await refresh();
      });
    };
    return;
  }

  root.innerHTML = `
    <header class="top">
      <h1>${t('devApp')}</h1>
      ${langButton()}
      <button class="ghost" data-act="logout">${t('logout')}</button>
    </header>

    <main>
      <form class="card" id="new">
        <h3>${t('newShop')}</h3>

        <div class="grid2">
          ${field('shopName', t('shopName'), 'required maxlength="60"')}
          ${field('loginId', t('loginId'), 'required autocapitalize="none" autocomplete="off"')}
          ${passwordField('password', t('password'), 'required minlength="6" autocomplete="new-password"')}
        </div>

        <small>${t('idHint')} · ${t('passHint')}</small>

        <div class="row end">
          <button>${t('create')}</button>
        </div>
      </form>

      <h3>${t('shops')} (${shops.length})</h3>

      ${shops.map(s => `
        <div class="card row">
          <div class="grow">
            <b>${esc(s.shopName)}</b><br>
            ID: ${esc(s.loginId)}
           <span class="badge ${s.active ? 'ok' : 'no'}">
  ${t(s.active ? 'active' : 'inactive')}
</span>



<span class="badge ${isShopOnline(s) ? 'ok' : 'no'}">
  ${isShopOnline(s) ? '🟢 Online' : '⚫ Offline'}
</span>
</div>
          <button class="alt" data-act="reset" data-id="${esc(s.id)}">
            ${t('reset')}
          </button>
          <button class="alt" data-act="edit" data-id="${esc(s.id)}">
          Edit
          </button>

          <button class="ghost" data-act="toggle" data-id="${esc(s.id)}">
            ${t(s.active ? 'block' : 'unblock')}
          </button>

          <button
  class="alt" data-act="delete" data-id="${esc(s.id)}" style="color:#dc2626"> Delete
</button>
        </div>
      `).join('')}
    </main>`;

  enablePasswordToggle();

  $('#new').onsubmit = e => {
    e.preventDefault();

    const f = Object.fromEntries(new FormData(e.target));
    const id = cleanLoginId(f.loginId);

    busy(e.submitter, async () => {
      if (!validLoginId(id)) {
        return toast(t('idHint'));
      }

      await api.createShop(id, f.shopName.trim(), f.password);
      toast(t('created'));
      await refresh();
    });
  };
}

async function refresh() {
  shops = (await api.listShops()).sort(
    (a, b) => a.shopName.localeCompare(b.shopName)
  );
  render();
}
setInterval(() => {
  if (session && document.visibilityState === 'visible') {
    refresh().catch(fail);
  }
}, 60000);


root.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;

  const s = shops.find(x => x.id === b.dataset.id);

  const acts = {
    lang: () => {
      toggleLang();
      render();
    },

    logout: async () => {
      await api.logout();
      session = null;
      render();
    },

    reset: () => dialog(
      `<h3>${t('reset')}: ${esc(s.loginId)}</h3>
       ${field('password', t('newPass'), 'required minlength="6" autocomplete="new-password"')}`,
      async f => {
        await api.resetPassword(s, f.password);
        toast(t('resetDone'));
        await refresh();
      }
    ),

   delete: () => dialog(
  `<h3>दुकान डिलीट करें?</h3>
   <p>क्या आप <b>${esc(s.shopName)}</b> और उसका पूरा डेटा स्थायी रूप से हटाना चाहते हैं?</p>`,
  async () => {
    await api.deleteShop(s);
    toast('दुकान डिलीट हो गई');
    await refresh();
  }
),
 edit: () => dialog(
  `<h3>दुकान Edit करें</h3>
   ${field('shopName', 'दुकान का नाम', 'required maxlength="60"', s.shopName)}
   ${field('loginId', 'Login ID', 'required autocapitalize="none"', s.loginId)}`,
  async f => {
    await api.updateShop(s, f.shopName, f.loginId);
    toast('दुकान अपडेट हो गई');
    await refresh();
  }
),
    toggle: () => busy(b, async () => {
      await api.setActive(s, !s.active);
      await refresh();
    }),
  };

  acts[b.dataset.act]?.();
});

try {
  session = await api.devRestore();

  if (session) {
    await refresh();
  } else {
    render();
  }
} catch (e) {
  fail(e);
  render();
}

// ऐप खुलने पर नया Android अपडेट उपलब्ध है या नहीं, जाँचें।
checkAndroidUpdate('developer');