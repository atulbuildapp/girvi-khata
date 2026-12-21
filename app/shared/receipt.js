// एक ही data से रंगीन Print (HTML) और Share (PNG image) बनते हैं
import { esc, toast } from './ui.js';
import { t } from './i18n.js';

export function printDoc(r) {
  let box = document.getElementById('print');
  if (!box) { box = document.createElement('div'); box.id = 'print'; document.body.append(box); }
  box.innerHTML = `<header><h1>${esc(r.shop)}</h1><p>${esc(r.title)}</p></header>
    <div class="p-info">${r.info.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
    ${r.tables.map(tb => `<h3>${esc(tb.title)}</h3><table><thead><tr>${tb.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${tb.rows.map(x => `<tr>${x.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}
    <div class="p-total">${r.totals.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
    <div class="p-sign"><span>${t('sign1')}</span><span>${t('sign2')}</span></div>`;
  if (window.AndroidBridge) {
    window.AndroidBridge.print();
  } else if (window.GirviBridge?.savePdf) {
    window.GirviBridge.savePdf().then(result => {
      if (result && !result.canceled) toast('PDF सेव हो गया: ' + result.filePath);
    }).catch(error => {
      console.error('PDF export failed:', error);
      toast('PDF नहीं बन पाया: ' + (error?.message || 'Unknown error'));
    });
  } else {
    window.print();
  }
}

function draw(r) {
  const W = 1080, P = 48, c = document.createElement('canvas'), g = c.getContext('2d');
  const font = (s, w = 400) => { g.font = `${w} ${s}px "Noto Sans Devanagari", "Nirmala UI", system-ui, sans-serif`; };
  const wrap = (text, width) => {
    const out = []; let line = '';
    for (const ch of new Intl.Segmenter().segment(String(text))) {
      if (g.measureText(line + ch.segment).width > width && line) {
        const cut = line.lastIndexOf(' ');
        if (cut > 0) { out.push(line.slice(0, cut)); line = line.slice(cut + 1); } else { out.push(line); line = ''; }
      }
      line += ch.segment;
    }
    out.push(line); return out;
  };
  const paint = () => {
    let y = 0;
    const box = (x, yy, w, h, color) => { g.fillStyle = color; g.fillRect(x, yy, w, h); };
    const text = (s, x, yy, size, color, weight, align = 'left') => { font(size, weight); g.fillStyle = color; g.textAlign = align; g.fillText(s, x, yy); };
    box(0, 0, W, c.height, '#fff');
    box(0, 0, W, 170, '#7a1f3d'); box(0, 170, W, 10, '#e0a526');
    text(r.shop, W / 2, 80, 52, '#fff', 700, 'center'); text(r.title, W / 2, 135, 30, '#ffe3a3', 400, 'center');
    y = 230;
    for (const [k, v] of r.info) {
      text(k, P, y, 28, '#8a6d75');
      font(30, 700);
      for (const line of wrap(v, W - 2 * P - 310)) { text(line, P + 310, y, 30, '#2b1a20', 700); y += 44; }
      y += 4;
    }
    for (const tb of r.tables) {
      const n = tb.head.length, cw = (W - 2 * P) / n, size = n > 4 ? 23 : 27;
      y += 30; text(tb.title, P, y, 34, '#0f6b5c', 700); y += 20;
      [tb.head, ...tb.rows].forEach((cells, i) => {
        font(size, i ? 400 : 700);
        const lines = cells.map(s => wrap(s, cw - 16));
        const h = Math.max(...lines.map(l => l.length)) * (size + 10) + 18;
        box(P, y, W - 2 * P, h, i === 0 ? '#0f6b5c' : i % 2 ? '#fdf3e1' : '#fff');
        lines.forEach((l, col) => l.forEach((s, j) => text(s, P + col * cw + 8, y + size + 8 + j * (size + 10), size, i ? '#2b1a20' : '#fff', i ? 400 : 700)));
        y += h;
      });
    }
    y += 30;
    for (const [k, v] of r.totals) {
      box(P, y, W - 2 * P, 62, '#fbe4ea'); text(k, P + 20, y + 41, 30, '#7a1f3d');
      text(v, W - P - 20, y + 42, 36, '#7a1f3d', 700, 'right'); y += 70;
    }
    y += 110; text(t('sign1'), P, y, 26, '#555'); text(t('sign2'), W - P, y, 26, '#555', 400, 'right');
    return y + 50;
  };
  c.width = W; c.height = 8000; const h = paint(); c.height = h; paint();
  return c;
}

export async function shareDoc(r) {
  const canvas = draw(r), name = 'girvi-hisab.png';
  if (window.AndroidBridge) return window.AndroidBridge.share(canvas.toDataURL('image/png').split(',')[1], name);
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: r.title }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('⬇️ ' + name);
}
