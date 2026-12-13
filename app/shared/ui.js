import { t } from './i18n.js';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const dmy = s => s ? s.split('-').reverse().join('-') : '';
export const $ = (s, el = document) => el.querySelector(s);
export const field = (name, label, attrs = '', value = '') => `<label>${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;

export function toast(msg) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; d.setAttribute('role', 'status');
  document.body.append(d); setTimeout(() => d.remove(), 3000);
}
export const fail = e => { console.error(e); toast(t(e.code && t(e.code) !== e.code ? e.code : 'netError')); };

export function dialog(html, onSubmit) {
  const d = document.createElement('dialog');
  d.innerHTML = `<form>${html}<div class="row end"><button type="button" class="ghost" data-x>${t('cancel')}</button><button>${t('save')}</button></div></form>`;
  document.body.append(d); d.showModal();
  d.addEventListener('close', () => d.remove());
  $('[data-x]', d).onclick = () => d.close();
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    await busy(e.submitter, async () => { if (await onSubmit(Object.fromEntries(new FormData(e.target)), d) !== false) d.close(); });
  };
  return d;
}
export async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { fail(e); } finally { if (btn) btn.disabled = false; }
}

// फोटो को छोटा करके JPEG बनाते हैं जब तक maxKB के अंदर न आ जाए
export async function compress(file, maxKB, size) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const c = document.createElement('canvas');
    for (;;) {
      const k = Math.min(1, size / Math.max(img.width, img.height));
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.7, 0.55, 0.4]) {
        const out = c.toDataURL('image/jpeg', q);
        if (out.length * 0.75 <= maxKB * 1024) return out;
      }
      size = Math.round(size * 0.8);
    }
  } finally { URL.revokeObjectURL(url); }
}
