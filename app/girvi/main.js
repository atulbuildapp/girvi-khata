import { checkAndroidUpdate } from "../shared/update.js";
import { api, DEMO, newId } from "../shared/data.js";
import { t, toggleLang, langButton } from "../shared/i18n.js";
import {
  esc,
  money,
  dmy,
  $,
  field,
  toast,
  dialog,
  busy,
  fail,
  compress,
} from "../shared/ui.js";
import { compute, today, monthsBetween, addDays } from "../shared/calc.js";
import { printDoc, shareDoc } from "../shared/receipt.js";

const root = document.getElementById("app");
// Windows Electron App: Enter से अगली फील्ड पर जाएँ
const isWindowsApp =
  navigator.userAgent.includes("Windows") &&
  navigator.userAgent.includes("Electron");

if (isWindowsApp) {
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.altKey) {
      return;
    }

    const current = e.target;

    if (!(current instanceof HTMLInputElement)) return;

    // इन फील्ड में Enter का सामान्य व्यवहार रहने दें
    const type = (current.type || "text").toLowerCase();

    if (
      ["button", "submit", "reset", "file", "checkbox", "radio", "hidden", "image"]
        .includes(type)
    ) {
      return;
    }

    const form = current.closest("form");
    if (!form) return;

    const fields = [...form.querySelectorAll(
      'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])'
    )].filter((el) => {
      return el.getClientRects().length > 0;
    });

    const index = fields.indexOf(current);
    if (index < 0) return;

    e.preventDefault();

    const next = fields[index + 1];

    if (next) {
      next.focus();
    } else {
      form.requestSubmit();
    }
  });
}
let session = null,
  clients = [],
  loans = [],
  view = { page: "home" },
  query = "";

const client = () => clients.find((c) => c.id === view.id);
const loanById = (id) => loans.find((l) => l.id === id);
const loansOf = (id) =>
  loans
    .filter((l) => l.clientId === id)
    .sort((a, b) => b.date.localeCompare(a.date));
const go = (page, id, loanId) => {
  history.pushState({ page, id, loanId }, "");
  view = { page, id, loanId };
  render();
  scrollTo(0, 0);
};
addEventListener("popstate", (e) => {
  view = e.state || { page: "home" };
  render();
});

function passwordField(name, label, attrs = "") {
  return `<div class="password-wrap">
    ${field(name, label, `type="password" ${attrs}`)}
    <button type="button" class="password-toggle" aria-label="Show password">👁</button>
  </div>`;
}

function enablePasswordToggle() {
  document.querySelectorAll(".password-toggle").forEach((button) => {
    button.onclick = () => {
      const input = button.parentElement.querySelector("input");
      if (!input) return;
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.textContent = visible ? "🙈" : "👁";
      button.setAttribute(
        "aria-label",
        visible ? "Hide password" : "Show password",
      );
    };
  });
}

const shell = (body, back) => {
  root.innerHTML = `<header class="top">${back ? `<button class="ghost" data-act="back">${t("back")}</button>` : ""}
    <h1>${esc(session.shopName)}</h1>
    ${langButton()}
<button class="ghost" data-act="changePassword">पासवर्ड बदलें</button>
${back ? "" : `<button class="ghost" data-act="logout">${t("logout")}</button>`}
    </header><main>${body}</main>`;
};

function render() {
  if (!session) return renderLogin();
  if (view.page === "home") return renderHome();
  if (view.page === "clientForm") return renderClientForm();
  if (view.page === "search") return renderSearch();
  if (!client()) {
    view = { page: "home" };
    return renderHome();
  }
  if (view.page === "client") return renderClient();
  if (view.page === "loanForm") return renderLoanForm();
  if (view.page === "ledger" && loanById(view.loanId)) return renderLedger();
  view = { page: "home" };
  renderHome();
}

function renderLogin() {
  root.innerHTML = `<main><form class="card login"><div class="row"><h2 class="grow">${t("app")}</h2>${langButton()}</div>
    ${DEMO ? `<p class="demo">${t("demoShop")}</p>` : ""}
    ${field("loginId", t("loginId"), 'required autocapitalize="none" autocomplete="username"')}
    ${passwordField("password", t("password"), 'required autocomplete="current-password"')}
    <div class="row end"><button>${t("login")}</button></div></form></main>`;

  enablePasswordToggle();

  $("form").onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    busy(e.submitter, async () => {
      session = await api.login(f.loginId, f.password);
      await start();
    });
  };
}

async function start() {
  ({ clients, loans } = await api.load());
  view = { page: "home" };
  query = "";
  history.replaceState(view, "");
  render();
}

function renderHome() {
  const sums = loans.map((l) => compute(l));
  const total = (k) => sums.reduce((a, s) => a + Number(s[k] || 0), 0);

  const totalClients = clients.length;
  const totalDue = total("total");
  const totalInterest = total("interest");

  shell(`
    <div class="stats" style="
      display:grid;
      grid-template-columns:repeat(auto-fit,minmax(220px,1fr));
      gap:12px;
      margin-bottom:16px;
    ">

      <div class="stat">
        <small>कुल Clients</small>
        <b>${totalClients}</b>
      </div>

      <div class="stat">
        <small>कुल बाकी रकम</small>
        <b>${money(totalDue)}</b>
      </div>

      <div class="stat">
        <small>कुल बाकी ब्याज (आज तक)</small>
        <b>${money(totalInterest)}</b>
      </div>

      <button class="stat" data-act="addClient" type="button">
        <small>＋ नया क्लाइंट</small>
        <b>क्लाइंट जोड़ें</b>
      </button>

   <button class="stat" data-act="openSearch" type="button">
  <small>सर्च क्लाइंट</small>
  <b>क्लाइंट खोजें 🔍</b>
</button>
</div>

    </div>

   
  `);


  }
function renderSearch() {
  shell(`
    <div class="card">
      <h3>सर्च क्लाइंट</h3>
      <input
        type="search"
        id="q"
        placeholder="नाम, मोबाइल या खाता नंबर खोजें"
        aria-label="सर्च क्लाइंट"
        value="${esc(query)}"
        style="width:100%;"
      >
    </div>

    <div id="list" style="margin-top:12px"></div>
  `, true);

  const draw = () => {
    const q = query.trim().toLowerCase();

   const found = q
  ? clients
      .filter(c =>
        [c.name, c.mobile, c.khata].some(v =>
          String(v || "").toLowerCase().includes(q)
        )
      )
      .sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""))
      )
  : [];
    $("#list").innerHTML = found
      .map(c => {
        const due = loansOf(c.id).reduce(
          (sum, l) => sum + compute(l).total,
          0
        );

        return `
          <button class="client"
            data-act="client"
            data-id="${esc(c.id)}">

            <span class="grow">
              <b>${esc(c.name)}</b><br>
              ${t("khata")}: ${esc(c.khata)}
              · 📱 ${esc(c.mobile)}
            </span>

            <b>${money(due)}</b>
          </button>
        `;
      })
      .join("") || `<p>${q ? "कोई क्लाइंट नहीं मिला" : "क्लाइंट खोजने के लिए ऊपर लिखें"}</p>`;
  };

  $("#q").oninput = e => {
    query = e.target.value;
    draw();
  };

  draw();
}
const ID_TYPES = [
  "Aadhaar",
  "PAN",
  "Voter ID",
  "Driving Licence",
  "Ration Card",
  "Passport",
  "Other",
];

function renderClientForm() {
  const c = view.id ? client() : null;

  const photoField = (key, label) => `
    <div class="photo-picker">
      <label><strong>${label}</strong></label>
      <div class="row">
        <label>
          📷 Camera
          <input type="file" id="${key}Camera" accept="image/*" capture="environment">
        </label>
        <label>
          🖼️ Gallery
          <input type="file" id="${key}Gallery" accept="image/*">
        </label>
      </div>
      <img id="${key}Preview" style="display:none;max-width:180px;max-height:180px;object-fit:contain;margin-top:10px;border-radius:10px;">
      <button type="button" id="${key}Retake" style="display:none;margin-top:8px;">
        Retake / Change Photo
      </button>
    </div>
  `;

  shell(
    `<form class="card" id="cf">
      <h3>${t(c ? "editClient" : "addClient")}</h3>
      <div class="grid2">
        ${field("name", t("name"), 'required maxlength="60"', c?.name)}
        ${field("mobile", t("mobile"), 'required inputmode="numeric" maxlength="10"', c?.mobile)}
        ${field("khata", t("khata"), `required maxlength="20" ${c ? "readonly" : ""}`, c?.khata)}
        <label>${t("idType")}
          <select name="idType">
            ${ID_TYPES.map((x) => `<option ${c?.idType === x ? "selected" : ""}>${x}</option>`).join("")}
          </select>
        </label>
        ${field("idNo", t("idNo"), 'maxlength="30"', c?.idNo)}
      </div>

      <label>${t("address")}
        <textarea name="address" rows="2" maxlength="200" required>${esc(c?.address)}</textarea>
      </label>

      <div class="grid2">
        ${photoField("photo", "Client Photo")}
        ${photoField("idPhoto", "ID Proof Photo")}
      </div>

      <div class="row end">
        <button>${t("save")}</button>
      </div>
    </form>`,
    true,
  );

  const selectedPhotos = {};

  ["photo", "idPhoto"].forEach((key) => {
    const camera = $(`#${key}Camera`);
    const gallery = $(`#${key}Gallery`);
    const preview = $(`#${key}Preview`);
    const retake = $(`#${key}Retake`);

    const showPreview = (file, source) => {
      if (!file) return;

      selectedPhotos[key] = file;
      preview.src = URL.createObjectURL(file);
      preview.style.display = "block";
      retake.style.display = "inline-block";

      // दूसरे विकल्प की पुरानी फाइल हटाएँ
      if (source === "camera") gallery.value = "";
      else camera.value = "";
    };

    camera.onchange = () => showPreview(camera.files[0], "camera");
    gallery.onchange = () => showPreview(gallery.files[0], "gallery");

    retake.onclick = () => {
      camera.value = "";
      gallery.value = "";
      delete selectedPhotos[key];
      preview.removeAttribute("src");
      preview.style.display = "none";
      retake.style.display = "none";
    };
  });

  $("#cf").onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);

    busy(e.submitter, async () => {
      const data = Object.fromEntries(
        ["name", "mobile", "khata", "idType", "idNo", "address"].map((k) => [
          k,
          String(f.get(k) || "").trim(),
        ]),
      );

      if (!/^\d{10}$/.test(data.mobile)) return toast(t("badMobile"));

      const photos = {};

      if (selectedPhotos.photo?.size) {
        photos.photo = await compress(selectedPhotos.photo, 20, 320);
      }

      if (selectedPhotos.idPhoto?.size) {
        photos.idPhoto = await compress(selectedPhotos.idPhoto, 60, 900);
      }

      if (c) {
        await api.updateClient(c.id, data, photos);
        Object.assign(c, data);
        history.back();
      } else {
        const made = await api.addClient(data, photos);
        clients.push(made);
        view = { page: "client", id: made.id };
        history.replaceState(view, "");
        render();
      }
    });
  };
}
function clientReceipt(c, list) {
  const calcs = list.map((l) => [l, compute(l)]);
  return {
    shop: session.shopName,
    title: `${t("statement")} — ${dmy(today())}`,
    info: [
      [t("name"), c.name],
      [t("mobile"), c.mobile],
      [t("address"), c.address],
      [t("khata"), c.khata],
      [t("idProof"), `${c.idType} ${c.idNo}`],
    ],
    tables: [
      {
        title: t("loan"),
        head: [t("date"), t("khata"), t("amount"), t("rate"), t("balance")],
        rows: calcs.map(([l, s]) => [
          dmy(l.date),
          l.khata,
          money(l.amount),
          l.rate + "%",
          money(s.total),
        ]),
      },
      {
        title: t("items"),
        head: [t("itemName"), t("tag"), t("weight"), t("value"), t("status")],
        rows: list.flatMap((l) =>
          l.items.map((i) => [
            i.name,
            i.tag,
            i.weight,
            money(i.value),
            i.releasedOn ? `${t("released")} ${dmy(i.releasedOn)}` : t("held"),
          ]),
        ),
      },
    ],
    totals: [
      [t("principal"), money(calcs.reduce((a, [, s]) => a + s.principal, 0))],
      [t("interest"), money(calcs.reduce((a, [, s]) => a + s.interest, 0))],
      [t("toDate"), money(calcs.reduce((a, [, s]) => a + s.total, 0))],
    ],
  };
}

const itemRows = (l) =>
  l.items
    .map(
      (i) => `
  <div class="pledged-item">
    <div class="pledged-item-details">
      <b>${esc(i.name)}</b>
      <div class="pledged-item-meta">
        ${esc(i.weight)} g · ${money(i.value)}${i.tag ? " · " + esc(i.tag) : ""}
        ${i.photo ? `<img class="pledged-photo" src="${i.photo}" alt="सामान की फोटो">` : ""}
      </div>
    </div>
    <div class="pledged-item-actions">
      ${
        i.releasedOn
          ? `<span class="badge ok">${t("released")} ${dmy(i.releasedOn)}</span>
           <button class="ghost" data-act="unrelease" data-loan="${l.id}" data-item="${i.id}">${t("undo")}</button>`
          : `<button class="ghost" data-act="release" data-loan="${l.id}" data-item="${i.id}">${t("release")}</button>`
      }
    </div>
  </div>
`,
    )
    .join("");

function renderClient() {
  const c = client(),
    list = loansOf(c.id);
  shell(
    `<div class="card row"><img class="avatar" id="ph" alt=""><div class="grow"><h2 style="margin:0">${esc(c.name)}</h2>
      📱 <a href="tel:${esc(c.mobile)}">${esc(c.mobile)}</a><br>${t("khata")}: <b>${esc(c.khata)}</b><br>${esc(c.address)}<br>${esc(c.idType)} ${esc(c.idNo)}
      <div id="idp"></div></div><button class="ghost" data-act="editClient">${t("editClient")}</button></div>
    <div class="row" style="margin-bottom:12px"><button data-act="newLoan">${t("newLoan")}</button>
      ${
        list.length
          ? `<button class="alt" data-act="printClient">${t("print")}</button><button class="alt" data-act="shareClient">${t("share")}</button>`
          : `<button class="ghost danger" data-act="deleteClient">${t("delete")}</button>`
      }</div>
    <h3>${t("oldLoans")}</h3>${
      list
        .map((l) => {
          const s = compute(l);
          return `<div class="card"><div class="row"><b class="grow">${t("loan")} ${money(l.amount)} · ${dmy(l.date)} · ${esc(l.rate)}%</b>
        <span class="badge ${s.closed ? "ok" : ""}">${t(s.closed ? "closed" : "open")}</span></div>
        <div class="nums"><div><small>${t("principal")}</small><b>${money(s.principal)}</b></div><div><small>${t("interest")}</small><b>${money(s.interest)}</b></div><div><small>${t("balance")}</small><b>${money(s.total)}</b></div></div>
       ${itemRows(l)}
<div class="row" style="margin-top:8px">
  <button class="alt" data-act="editLoan" data-loan="${l.id}">लोन एडिट</button>
  ${s.closed ? "" : `<button class="alt" data-act="advance" data-loan="${l.id}">+ ग्राहक को रकम दें</button>`}
  ${s.closed ? "" : `<button class="alt" data-act="addItem" data-loan="${l.id}">+ सामान जोड़ें</button>`}
  ${s.closed ? "" : `<button class="alt" data-act="pay" data-loan="${l.id}">${t("addPayment")}</button>`}
  <button class="alt" data-act="ledger" data-loan="${l.id}">${t("ledger")}</button>
</div>
</div>`;
        })
        .join("") || `<p>${t("noLoans")}</p>`
    }
  `,
    true,
  );
  api
    .getPhotos(c.id)
    .then((p) => {
      if (view.page !== "client" || view.id !== c.id || !p) return;
      if (p.photo) $("#ph").src = p.photo;
      if (p.idPhoto) {
        $("#idp").innerHTML =
          `<details><summary>${t("idPhoto")}</summary><img style="max-width:100%" alt="ID"></details>`;
        $("#idp img").src = p.idPhoto;
      }
    })
    .catch(fail);
}

const itemForm = () => `<div class="item-form">
  <div class="grid2">
    ${field("iname", t("itemName"), 'required maxlength="50"')}
    ${field("iweight", t("weight"), 'required type="number" step="0.001" min="0"')}
    ${field("ivalue", t("value"), 'required type="number" min="0"')}
    ${field("itag", t("tag"), 'maxlength="30"')}
  </div>

  <label>📷 कैमरा से फोटो लें (वैकल्पिक)
    <input type="file" name="itemCamera" accept="image/*" capture="environment">
  </label>

  <label>🖼️ गैलरी से फोटो चुनें (वैकल्पिक)
    <input type="file" name="itemGallery" accept="image/*">
  </label>
</div>`;
function renderLoanForm() {
  const c = client();
  shell(
    `<form class="card" id="lf"><h3>${t("newLoan")} — ${esc(c.name)}</h3><h4>${t("items")}</h4><div id="items">${itemForm()}</div>
    <button type="button" class="ghost" id="more">${t("addItem")}</button><div class="grid2">
    ${field("khata", t("khata"), 'required maxlength="20"', c.khata)}${field("amount", t("amount"), 'required type="number" min="1" step="0.01"')}
    ${field("date", t("date"), `required type="date" max="${today()}"`, today())}${field("rate", t("rate"), 'required type="number" min="0" max="20" step="0.01"', "2")}
    </div><div class="row end"><button>${t("save")}</button></div></form>`,
    true,
  );
  $("#more").onclick = () =>
    $("#items").insertAdjacentHTML("beforeend", itemForm());
  $("#lf").onsubmit = (e) => {
    e.preventDefault();

    const f = new FormData(e.target);
    const names = f.getAll("iname");
    const cameras = f.getAll("itemCamera");
    const galleries = f.getAll("itemGallery");

    const amount = Number(f.get("amount"));

    if (f.get("date") > today()) return toast(t("badDate"));

    busy(e.submitter, async () => {
      const items = await Promise.all(
        names.map(async (n, k) => {
          const photoFile = cameras[k]?.size ? cameras[k] : galleries[k];

          return {
            id: newId(),
            name: n.trim(),
            weight: Number(f.getAll("iweight")[k]),
            value: Number(f.getAll("ivalue")[k]),
            tag: f.getAll("itag")[k].trim(),
            photo: photoFile?.size ? await compress(photoFile, 20, 320) : "",
            releasedOn: null,
          };
        }),
      );

      const value = items.reduce((a, i) => a + i.value, 0);

      if (value && amount > value && !confirm(t("overValue"))) return;

      loans.push(
        await api.addLoan({
          clientId: c.id,
          khata: f.get("khata").trim(),
          amount,
          date: f.get("date"),
          rate: Number(f.get("rate")),
          items,
          payments: [],
        }),
      );

      history.back();
    });
  };
}

function ledgerRows(l) {
  const s = compute(l);
  const rows = [...s.rows];
  for (const i of (l.items || [])) if (i.releasedOn) {
    const at = compute(l, i.releasedOn);
    rows.push({ date: i.releasedOn, type: "item", name: i.name, principal: at.principal, interest: at.interest, balance: at.total });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  rows.push({ date: today(), type: "now", principal: s.principal, interest: s.interest, balance: s.total });
  return rows;
}

const label = r =>
  r.type === "loan" ? `${t("loanGiven")} ${money(r.amount)}`
  : r.type === "payment" ? `भुगतान ${money(r.amount)} (ब्याज में ${money(r.toInterest || 0)} और मूलधन में ${money(r.toPrincipal || 0)} समायोजित)`
  : r.type === "advance" ? `ग्राहक को अतिरिक्त रकम ${money(r.amount)} (ब्याज ${money(r.accruedInterest || 0)} मूलधन में जोड़ा)`
  : r.type === "compound" ? `${t("compound")}: ${money(r.amount)}`
  : r.type === "item" ? `${t("itemReturned")}: ${r.name}` : t("toDate");

function ledgerReceipt(c, l) {
  const base = clientReceipt(c, [l]);
  base.tables.push({
    title: t("ledger"),
    head: [t("date"), t("entry"), t("principal"), t("interest"), t("balance")],
    rows: ledgerRows(l).map(r => [dmy(r.date), label(r), money(r.principal), money(r.interest), money(r.balance)])
  });
  return base;
}

function ledgerDetailDialog(l, r) {
  const s = compute(l, r.date);

  // एंट्री से पहले का मूलधन
  const oldPrincipal = Number(
    r.oldPrincipal ?? (r.type === "loan" ? 0 : r.principal)
  );

  // ब्याज अवधि
  const periodStart = r.periodStart || r.anchor || l.date;
  // compute() में periodEnd exclusive है। Popup में ग्राहक को inclusive
  // अंतिम दिन दिखाएँ: सालाना एंट्री की तारीख से एक दिन पहले।
 const periodEndExclusive =
  r.type === "compound" || r.type === "advance"
    ? r.date
    : addDays(r.date, 1);
  const periodEndDisplay = addDays(periodEndExclusive, -1);

  const months = monthsBetween(periodStart, periodEndExclusive);

  // लागू ब्याज दर
  const rate = Number(l.rate) / 100;

  // Formula से ब्याज
  const calculatedInterest = r2ForDisplay(
    oldPrincipal * rate * months
  );

  const accrued = Number(r.accruedInterest || 0);
  const amount = Number(r.amount || 0);

  let details = "";

  if (r.type === "loan") {
    details = `
      <p><b>शुरुआती लोन:</b> ${money(r.amount)}</p>
      <p>यही शुरुआती मूलधन है।</p>
    `;
  } else if (r.type === "compound") {
    details = `
      <p><b>ब्याज अवधि:</b> ${dmy(periodStart)} से ${dmy(periodEndDisplay)}</p>
      <p><b>पुराना मूलधन:</b> ${money(oldPrincipal)}</p>
      <p><b>ब्याज दर:</b> ${l.rate}% प्रति माह</p>
      <p><b>कुल महीने:</b> ${months.toFixed(4)}</p>
      <hr>
      <p><b>Formula:</b></p>
      <p>मूलधन × ब्याज दर ÷ 100 × महीने</p>
      <p>${money(oldPrincipal)} × ${l.rate} ÷ 100 × ${months.toFixed(4)}</p>
      <p><b>जुड़ा ब्याज:</b> ${money(amount)}</p>
      <p><b>नया मूलधन:</b> ${money(r.principal)}</p>
      <p><b>भुगतान के बाद कुल बकाया:</b> ${money(r.balance)}</p>
    `;
 } else if (r.type === "payment") {
  const paidInterest = r2ForDisplay(Math.min(amount, accrued));
  const remainingPayment = r2ForDisplay(amount - paidInterest);
  const paidPrincipal = r2ForDisplay(
    Math.min(remainingPayment, oldPrincipal)
  );
 const remainingInterest = Number(r.interest || 0);

  details = `
    <p><b>ब्याज अवधि:</b> ${dmy(periodStart)} से ${dmy(r.date)}</p>
    <p><b>पुराना मूलधन:</b> ${money(oldPrincipal)}</p>
    <p><b>ब्याज दर:</b> ${l.rate}% प्रति माह</p>
    <p><b>कुल महीने:</b> ${months.toFixed(4)}</p>
    <hr>
    <p><b>कुल ब्याज:</b> ${money(accrued)}</p>
    <p><b>प्राप्त भुगतान:</b> ${money(amount)}</p>
    <p><b>ब्याज में समायोजित:</b> ${money(paidInterest)}</p>
    <p><b>मूलधन में समायोजित:</b> ${money(paidPrincipal)}</p>
    <p><b>बचा ब्याज:</b> ${money(remainingInterest)}</p>
    <p><b>नया मूलधन:</b> ${money(r.principal)}</p>
    <p><b>भुगतान के बाद कुल बकाया:</b> ${money(r.balance)}</p>
    <p><b>नई ब्याज अवधि:</b> ${dmy(addDays(r.date, 1))} से</p>
  `;
  } else if (r.type === "advance") {
    const advanceInterest = r2ForDisplay(
      Number(r.accruedInterest || 0)
    );

    const advanceAmount = r2ForDisplay(
      Number(r.amount || 0)
    );

    details = `
      <p><b>ब्याज अवधि:</b> ${dmy(periodStart)} से ${dmy(periodEndDisplay)}</p>
      <p><b>पुराना मूलधन:</b> ${money(oldPrincipal)}</p>
      <p><b>ब्याज दर:</b> ${l.rate}% प्रति माह</p>
      <p><b>कुल महीने:</b> ${months.toFixed(4)}</p>
      <hr>
      <p><b>Formula:</b></p>
      <p>मूलधन × ब्याज दर ÷ 100 × महीने</p>
      <p>${money(oldPrincipal)} × ${l.rate} ÷ 100 × ${months.toFixed(4)}</p>
      <p><b>पुराना जुड़ा ब्याज:</b> ${money(advanceInterest)}</p>
      <p><b>ग्राहक को दी गई रकम:</b> ${money(advanceAmount)}</p>
      <p><b>नया मूलधन:</b> ${money(r.principal)}</p>
      <p><b>नई ब्याज अवधि:</b> ${dmy(addDays(r.date, 1))} से</p>
    `;
  } else if (r.type === "now") {
    const events = s.rows.filter(
      x => ["loan", "payment", "advance", "compound"].includes(x.type)
    );
    const last = events[events.length - 1];
    const start = last?.type === "loan" ? l.date : last?.date || l.date;

    details = `
      <p><b>वर्तमान ब्याज अवधि:</b> ${dmy(start)} से ${dmy(today())}</p>
      <p><b>मूलधन:</b> ${money(s.principal)}</p>
      <p><b>ब्याज दर:</b> ${l.rate}% प्रति माह</p>
      <p><b>ब्याज:</b> ${money(s.interest)}</p>
      <p>Formula: मूलधन × ब्याज दर ÷ 100 × महीने</p>
      <p>यह ब्याज अभी मूलधन में नहीं जोड़ा गया है।</p>
    `;
  }

  dialog(`
    <h3>पूरा हिसाब और Formula</h3>
    <p><b>तारीख:</b> ${dmy(r.date)}</p>
    <p><b>एंट्री:</b> ${esc(label(r))}</p>
    ${details}
    <hr>
    <h3>इस एंट्री के बाद का हिसाब</h3>
    <p><b>मूलधन:</b> ${money(r.principal)}</p>
    <p><b>बचा ब्याज:</b> ${money(r.interest)}</p>
    <p><b>कुल बकाया:</b> ${money(r.balance)}</p>
    ${r.note ? `<p><b>नोट:</b> ${esc(r.note)}</p>` : ""}
  `, async () => true);
}

// रुपये में दो दशमलव तक
function r2ForDisplay(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function renderLedger() {
  const c = client(), l = loanById(view.loanId), s = compute(l);
  const rows = ledgerRows(l);
  shell(
    `<div class="row" style="margin-bottom:12px"><h3 class="grow" style="margin:0">${t("ledger")} — ${esc(c.name)}</h3>
    <button class="alt" data-act="printLedger">${t("print")}</button><button class="alt" data-act="shareLedger">${t("share")}</button></div>
    <div class="card scroll ledger-scroll"><table><thead><tr>${["date", "entry", "principal", "interest", "balance"].map(k => `<th>${t(k)}</th>`).join("")}</tr></thead><tbody>
    ${rows.map((r, index) => `<tr><td style="white-space:nowrap"><button class="ghost" data-act="ledgerDetail" data-row="${index}">${dmy(r.date)} ⓘ</button></td><td style="min-width:180px">${esc(label(r))}
     ${r.type === "payment" ? `
  <br>
  <button class="alt" data-act="editPayment"
    data-loan="${l.id}" data-pay="${r.id}">Edit</button>
  <button class="ghost danger" data-act="deletePayment"
    data-loan="${l.id}" data-pay="${r.id}">${t("delete")}</button>
` : ""}

${r.type === "advance" ? `
  <br>
  <button class="alt" data-act="editAdvance"
    data-loan="${l.id}" data-pay="${r.id}">Edit</button>
  <button class="ghost danger" data-act="deleteAdvance"
    data-loan="${l.id}" data-pay="${r.id}">${t("delete")}</button>
` : ""}
</td>
      <td>${money(r.principal)}</td><td>${money(r.interest)}</td><td><b>${money(r.balance)}</b></td></tr>`).join("")}</tbody></table></div>
    <div class="row">${s.closed ? `<span class="badge ok">${t("closed")}</span>` : `<button data-act="pay" data-loan="${l.id}">${t("addPayment")}</button><button class="alt" data-act="advance" data-loan="${l.id}">+ ग्राहक को रकम दें</button>`}
      ${l.payments.length || (l.transactions || []).length || l.items.some(i => i.releasedOn) ? "" : `<button class="ghost danger" data-act="deleteLoan" data-loan="${l.id}">${t("delete")} ${t("loan")}</button>`}</div>`,
    true
  );
}

async function changeitemphoto(id, fn) {
  const next = await api.updateLoan(id, fn);
  loans[loans.findIndex((l) => l.id === id)] = next;
  render();
}

function changePasswordDialog() {
  dialog(
    `<h3>पासवर्ड बदलें</h3>
    ${field("currentPassword", "पुराना पासवर्ड", 'required type="password" autocomplete="current-password"')}
    ${field("newPassword", "नया पासवर्ड", 'required type="password" minlength="6" autocomplete="new-password"')}
    ${field("confirmPassword", "नया पासवर्ड दोबारा लिखें", 'required type="password" minlength="6" autocomplete="new-password"')}`,
    async (f) => {
      if (f.newPassword.length < 6) {
        toast("पासवर्ड कम से कम 6 अक्षर का होना चाहिए");
        return false;
      }

      if (f.newPassword !== f.confirmPassword) {
        toast("दोनों नए पासवर्ड एक जैसे नहीं हैं");
        return false;
      }

      if (f.currentPassword === f.newPassword) {
        toast("नया पासवर्ड पुराने पासवर्ड से अलग रखें");
        return false;
      }

      await api.changePassword(
        f.currentPassword,
        f.newPassword
      );

      toast("पासवर्ड सफलतापूर्वक बदल गया");
    }
  );
}

function payDialog(l) {
  const all = [...(l.transactions || []), ...(l.payments || []).map(p => ({ ...p, type: "payment" }))];
  const last = all.reduce((a, p) => p.date > a ? p.date : a, l.date);
  const d = dialog(
    `<h3>${t("addPayment")}</h3>
    ${field("date", t("date"), `required type="date" min="${last}" max="${today()}"`, today())}
    <p>इस तारीख तक कुल बकाया: <b id="due"></b>
    <button type="button" class="ghost" id="full">${t("fullPay")}</button></p>
    ${field("amount", t("payAmount"), 'required type="number" min="0.01" step="0.01"')}
    ${field("note", t("note"), 'maxlength="80"')}`,
    async f => {
      if (f.date < last || f.date > today()) { toast(t("badDate")); return false; }
      const amount = Number(f.amount);
      if (!Number.isFinite(amount) || amount <= 0) return false;
      const tx = { id: newId(), date: f.date, type: "payment", amount, note: (f.note || "").trim() };
      const next = { ...l, transactions: [...(l.transactions || []), tx] };
      if (compute(next, f.date).excess > 0) { toast(t("tooMuch")); return false; }
      await changeitemphoto(l.id, cur => ({ ...cur, transactions: [...(cur.transactions || []), tx] }));
    }
  );
  const due = () => compute(l, $("[name=date]", d).value || today()).total;
  const show = () => { $("#due", d).textContent = money(due()); };
  $("[name=date]", d).oninput = show;
  $("#full", d).onclick = () => { $("[name=amount]", d).value = due().toFixed(2); };
  show();
}
function editPaymentDialog(l, id) {
  const tx = [
    ...(l.transactions || []),
    ...(l.payments || []).map(p => ({ ...p, type: "payment" }))
  ].find(
    x => String(x.id) === String(id) && x.type === "payment"
  );

  if (!tx) {
    toast("Payment रिकॉर्ड नहीं मिला");
    return;
  }

  dialog(`<h3>भुगतान एडिट करें</h3>
    ${field("date", t("date"),
      `required type="date" min="${l.date}" max="${today()}"`, tx.date)}
    ${field("amount", t("payAmount"),
      'required type="number" min="0.01" step="0.01"', tx.amount)}
    ${field("note", t("note"), 'maxlength="80"', tx.note || "")}`,
    async f => {
      if (f.date < l.date || f.date > today()) {
        toast(t("badDate"));
        return false;
      }

      const amount = Number(f.amount);

      if (!Number.isFinite(amount) || amount <= 0) {
        toast("सही भुगतान राशि डालें");
        return false;
      }

      await changeitemphoto(l.id, cur => ({
        ...cur,

        transactions: (cur.transactions || []).map(x =>
          String(x.id) === String(id)
            ? {
                ...x,
                type: "payment",
                date: f.date,
                amount,
                note: (f.note || "").trim()
              }
            : x
        ),

        payments: (cur.payments || []).map(x =>
          String(x.id) === String(id)
            ? {
                ...x,
                date: f.date,
                amount,
                note: (f.note || "").trim()
              }
            : x
        )
      }));
    }
  );
}
function advanceDialog(l) {
  const all = [...(l.transactions || []), ...(l.payments || []).map(p => ({ ...p, type: "payment" }))];
  const last = all.reduce((a, p) => p.date > a ? p.date : a, l.date);
  dialog(`<h3>ग्राहक को अतिरिक्त रकम दें</h3>
    ${field("date", t("date"), `required type="date" min="${last}" max="${today()}"`, today())}
    ${field("amount", "दी गई अतिरिक्त रकम", 'required type="number" min="0.01" step="0.01"')}
    ${field("note", t("note"), 'maxlength="80"')}`,
    async f => {
      if (f.date < last || f.date > today()) { toast(t("badDate")); return false; }
      const amount = Number(f.amount);
      if (!Number.isFinite(amount) || amount <= 0) return false;
      const tx = { id: newId(), date: f.date, type: "advance", amount, note: (f.note || "").trim() };
      await changeitemphoto(l.id, cur => ({ ...cur, transactions: [...(cur.transactions || []), tx] }));
    });
}
function editAdvanceDialog(l, id) {
  const tx = (l.transactions || []).find(
    x => String(x.id) === String(id) && x.type === "advance"
  );

  if (!tx) {
    toast("Advance रिकॉर्ड नहीं मिला");
    return;
  }

  dialog(`<h3>Advance एडिट करें</h3>
    ${field("date", t("date"),
      `required type="date" min="${l.date}" max="${today()}"`, tx.date)}
    ${field("amount", "दी गई अतिरिक्त रकम",
      'required type="number" min="0.01" step="0.01"', tx.amount)}
    ${field("note", t("note"), 'maxlength="80"', tx.note || "")}`,
    async f => {
      if (f.date < l.date || f.date > today()) {
        toast(t("badDate"));
        return false;
      }

      const amount = Number(f.amount);
      if (!Number.isFinite(amount) || amount <= 0) return false;

      await changeitemphoto(l.id, cur => ({
        ...cur,
        transactions: (cur.transactions || []).map(x =>
          String(x.id) === String(id)
            ? {
                ...x,
                date: f.date,
                amount,
                note: (f.note || "").trim()
              }
            : x
        )
      }));
    }
  );
}
function editLoanDialog(l) {
  dialog(`<h3>पुराना लोन एडिट करें</h3>
    ${field("khata", t("khata"), 'required maxlength="20"', l.khata)}
    ${field("amount", t("amount"), 'required type="number" min="0.01" step="0.01"', l.amount)}
    ${field("date", t("date"), `required type="date" max="${today()}"`, l.date)}
    ${field("rate", t("rate"), 'required type="number" min="0" max="20" step="0.01"', l.rate)}
    <p>ध्यान दें: मूल लोन की तारीख/रकम/ब्याज दर बदलने से पुरानी और आगे की गणना दोबारा होगी।</p>`,
    async f => {
      if (f.date > today()) { toast(t("badDate")); return false; }
      const amount = Number(f.amount), rate = Number(f.rate);
      if (!(amount > 0) || !Number.isFinite(rate) || rate < 0 || rate > 20) return false;
      const earliestEntry = [...(l.transactions || []), ...(l.payments || [])]
        .reduce((min, x) => x.date < min ? x.date : min, "9999-12-31");
      if (f.date > earliestEntry) {
        toast("लोन की तारीख किसी पुरानी एंट्री के बाद नहीं रख सकते। पहले पुरानी एंट्री ठीक करें।");
        return false;
      }
      await changeitemphoto(l.id, cur => ({ ...cur, khata: f.khata.trim(), amount, date: f.date, rate }));
    });
}

function addItemDialog(l) {
  dialog(
    `<h3>पुराने लोन में सामान जोड़ें</h3>
     ${itemForm()}`,
    async (f) => {
      const photoFile = f.itemCamera?.size ? f.itemCamera : f.itemGallery;

      const newItem = {
        id: newId(),
        name: f.iname.trim(),
        weight: Number(f.iweight),
        value: Number(f.ivalue),
        tag: (f.itag || "").trim(),
        photo: photoFile?.size ? await compress(photoFile, 20, 320) : "",
        releasedOn: null,
      };

      await api.updateLoan(l.id, (cur) => ({
        ...cur,
        items: [...(cur.items || []), newItem],
      }));
    },
  );
}
function releaseDialog(l, itemId) {
  const item = l.items.find((i) => i.id === itemId);
  dialog(
    `<h3>${t("release")}: ${esc(item.name)}</h3>${field("date", t("date"), `required type="date" min="${l.date}" max="${today()}"`, today())}`,
    async (f) => {
      if (f.date < l.date || f.date > today()) {
        toast(t("badDate"));
        return false;
      }
      if (compute(l, f.date).total > 0 && !confirm(t("releaseDue")))
        return false;
      await changeitemphoto(l.id, (cur) => ({
        ...cur,
        items: (cur.items || []).map((i) =>
          i.id === itemId
            ? { ...i, releasedOn: f.date }
            : i,
        ),
      }));
    },
  );
}

root.addEventListener("click", (e) => {
 const photo = e.target.closest(".pledged-photo, #ph, #idp img");

if (photo && photo.src) {
  const overlay = document.createElement("div");
  overlay.className = "photo-preview";

  const img = document.createElement("img");
  img.src = photo.src;
  img.alt = "फोटो";

  overlay.appendChild(img);
  document.body.appendChild(overlay);

  overlay.onclick = () => overlay.remove();
  return;
}

  if (photo) {
    const overlay = document.createElement("div");
    overlay.className = "photo-preview";

    const img = document.createElement("img");
    img.src = photo.src;
    img.alt = "गिरवी रखे सामान की फोटो";

    overlay.appendChild(img);
    document.body.appendChild(overlay);

    overlay.onclick = () => overlay.remove();
    return;
  }

  const b = e.target.closest("[data-act]");
  if (!b) return;
  const { act, id, loan, item, pay } = b.dataset,
    l = loan && loanById(loan);
  const acts = {
    changePassword: () => changePasswordDialog(),
    lang: () => {
      toggleLang();
      render();
    },
    logout: () =>
      busy(b, async () => {
        await api.logout();
        session = null;
        clients = [];
        loans = [];
        view = { page: "home" };
        render();
      }),
    back: () => history.back(),
    addClient: () => go("clientForm"),
    openSearch: () => { query = ""; go("search"); },
    client: () =>  go("client", id),
    editClient: () => go("clientForm", view.id),
    newLoan: () => go("loanForm", view.id),
    ledger: () => go("ledger", view.id, loan),
    pay: () => payDialog(l),
    editPayment: () => editPaymentDialog(l, pay),
    advance: () => advanceDialog(l),
    editAdvance: () => editAdvanceDialog(l, pay),

deleteAdvance: () => {
  if (!confirm(t("confirmDelete"))) return;

  busy(b, async () => {
    await changeitemphoto(loan, cur => ({
      ...cur,
      transactions: (cur.transactions || []).filter(
        x => String(x.id) !== String(pay) || x.type !== "advance"
      )
    }));
  });
},
    editLoan: () => editLoanDialog(l),
   ledgerDetail: () => {
  try {
    const l = loanById(view.loanId);

    if (!l) {
      console.error("Ledger loan not found:", view.loanId);
      toast("लोन का रिकॉर्ड नहीं मिला");
      return;
    }

    const rows = ledgerRows(l);
    const index = Number(b.dataset.row);
    const r = rows[index];

    console.log("LEDGER DETAIL CLICK:", {
      loanId: l.id,
      index,
      row: r
    });

    if (!r) {
      toast("इस तारीख का हिसाब नहीं मिला");
      return;
    }

    ledgerDetailDialog(l, r);

  } catch (error) {
    console.error("Ledger popup error:", error);
    toast("हिसाब खोलने में त्रुटि हुई। Console देखें।");
  }
},
    release: () => releaseDialog(l, item),
    unrelease: () =>
      confirm(t("undo") + "?") &&
      busy(b, () =>
        changeitemphoto(loan, (cur) => ({
          ...cur,
          items: cur.items.map((i) =>
            i.id === item ? { ...i, releasedOn: null } : i,
          ),
        })),
      ),
   deletePayment: () => {
  console.log("DELETE CLICK:", { loan, pay });

  if (!confirm(t("confirmDelete"))) return;

  busy(b, async () => {
    await changeitemphoto(loan, (cur) => {
      console.log("FIREBASE PAYMENTS:", cur.payments);
      console.log("MATCHING ID:", pay);

      return {
        ...cur,
        payments: (cur.payments || []).filter(p => String(p.id) !== String(pay)),
        transactions: (cur.transactions || []).filter(p => String(p.id) !== String(pay)),
      };
    });
  });
},
    deleteLoan: () =>
      confirm(t("confirmDelete")) &&
      busy(b, async () => {
        await api.deleteLoan(loan);
        loans = loans.filter((x) => x.id !== loan);
        history.back();
      }),
    deleteClient: () =>
      confirm(t("confirmDelete")) &&
      busy(b, async () => {
        const c = client();
        await api.deleteClient(c);
        clients = clients.filter((x) => x !== c);
        history.back();
      }),
    printClient: () => printDoc(clientReceipt(client(), loansOf(view.id))),
    shareClient: () =>
      busy(b, () => shareDoc(clientReceipt(client(), loansOf(view.id)))),
    printLedger: () => printDoc(ledgerReceipt(client(), loanById(view.loanId))),
    shareLedger: () =>
      busy(b, () => shareDoc(ledgerReceipt(client(), loanById(view.loanId)))),
    addItem: () => {
      if (l && !compute(l).closed) addItemDialog(l);
    },
  };
  acts[act]?.();
});

try {
  session = await api.restore();
  if (session) await start();
  else render();
} catch (e) {
  fail(e);
  render();
}

// ऐप खुलने पर नया Android अपडेट उपलब्ध है या नहीं, जाँचें।
checkAndroidUpdate("girvi");
