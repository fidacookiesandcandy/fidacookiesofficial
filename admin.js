/* Laman admin (realtime): login (Firebase Auth) + update stok/gambar + update status order */

import {
  MODE,
  ensureSeedRemote,
  subscribeProducts,
  upsertProducts,
  deleteProduct,
  subscribeBusinessSettings,
  updateBusinessSettings,
  subscribeAllOrders,
  updateOrderStatus,
  updateOrder,
  signInAdmin,
  signOutAdmin,
  onAdminAuthChange,
  createAdminUser,
  statusLabel,
  isSudahJadi,
  isSiapDiantar,
  readFileAsDataURL,
} from "./firebase.js";

window.ensureSeed?.(); // local fallback
await ensureSeedRemote();

const loginCard = document.getElementById("loginCard");
const adminCard = document.getElementById("adminCard");
const businessCard = document.getElementById("businessCard");
const promoCard = document.getElementById("promoCard");
const ordersCard = document.getElementById("ordersCard");
const loginForm = document.getElementById("loginForm");
const loginMsg = document.getElementById("loginMsg");
const logoutBtn = document.getElementById("logoutBtn");
const productsAdmin = document.getElementById("productsAdmin");
const saveProductsBtn = document.getElementById("saveProductsBtn");
const resetSeedBtn = document.getElementById("resetSeedBtn");
const productsMsg = document.getElementById("productsMsg");
const addProductForm = document.getElementById("addProductForm");
const addProductMsg = document.getElementById("addProductMsg");
const businessForm = document.getElementById("businessForm");
const businessMsg = document.getElementById("businessMsg");
const logoPreview = document.getElementById("logoPreview");
const promoForm = document.getElementById("promoForm");
const promoMsg = document.getElementById("promoMsg");
const promoAdminList = document.getElementById("promoAdminList");

const adminUsersCard = document.getElementById("adminUsersCard");
const addAdminForm = document.getElementById("addAdminForm");
const addAdminMsg = document.getElementById("addAdminMsg");
const ordersArea = document.getElementById("ordersArea");
const exportBtn = document.getElementById("exportBtn");
const clearOrdersBtn = document.getElementById("clearOrdersBtn");
const ordersMsg = document.getElementById("ordersMsg");

let draftProducts = [];
let latestOrders = [];
let latestProducts = [];
let currentBusinessSettings = { ...(window.FIDA_DEFAULTS?.businessSettings || {}) };
let unsubProducts = null;
let unsubOrders = null;
let unsubBusiness = null;

function showAuthedUI() {
  loginCard.style.display = "none";
  adminCard.style.display = "block";
  businessCard.style.display = "block";
  promoCard.style.display = "block";
  ordersCard.style.display = "block";
  adminUsersCard.style.display = "block";
  logoutBtn.style.display = "inline-flex";
}
function showLoginUI() {
  loginCard.style.display = "block";
  adminCard.style.display = "none";
  businessCard.style.display = "none";
  promoCard.style.display = "none";
  ordersCard.style.display = "none";
  adminUsersCard.style.display = "none";
  logoutBtn.style.display = "none";
}

function renderBusinessForm(settings) {
  currentBusinessSettings = {
    ...(window.FIDA_DEFAULTS?.businessSettings || {}),
    ...(settings || {}),
  };
  businessForm.storeName.value = currentBusinessSettings.storeName || "";
  businessForm.transferNumber.value = currentBusinessSettings.transferNumber || "";
  businessForm.transferName.value = currentBusinessSettings.transferName || "";
  businessForm.storeAddress.value = currentBusinessSettings.address || "";
  businessForm.copyrightText.value = currentBusinessSettings.copyrightText || "";
  logoPreview.src = currentBusinessSettings.logoDataUrl || "./assets/logo.png";
  renderPromoAdminList(currentBusinessSettings.promoBanners || []);
}

function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function renderPromoAdminList(banners) {
  const list = Array.isArray(banners) ? banners : [];
  if (list.length === 0) {
    promoAdminList.innerHTML = `<div class="cart-empty">Belum ada iklan foto. Tambahkan foto promo agar slider tampil di halaman customer.</div>`;
    return;
  }

  promoAdminList.innerHTML = list
    .map((item, index) => `
      <div class="promo-admin-item" data-promo-id="${window.escapeHtml(item.id || "")}">
        <img class="promo-admin-thumb" src="${window.escapeHtml(item.imageDataUrl || "./assets/logo.png")}" alt="Promo ${window.escapeHtml(item.title || `Promo ${index + 1}`)}" />
        <div class="promo-admin-meta">
          <strong>${window.escapeHtml(item.title || `Promo ${index + 1}`)}</strong>
          <span class="muted">${window.escapeHtml(item.caption || "Tanpa caption")}</span>
        </div>
        <div class="promo-admin-actions">
          <button class="btn btn-ghost btn-small" type="button" data-promo-move="up" ${index === 0 ? "disabled" : ""}>Naik</button>
          <button class="btn btn-ghost btn-small" type="button" data-promo-move="down" ${index === list.length - 1 ? "disabled" : ""}>Turun</button>
          <button class="btn btn-danger btn-small" type="button" data-promo-del="${window.escapeHtml(item.id || "")}">Hapus</button>
        </div>
      </div>
    `)
    .join("");
}

async function savePromoBanners(banners, successMessage = "Iklan promo berhasil disimpan.") {
  try {
    await updateBusinessSettings({ promoBanners: banners });
    promoMsg.innerHTML = `<div class="notice">${window.escapeHtml(successMessage)}</div>`;
    setTimeout(() => (promoMsg.innerHTML = ""), 2500);
  } catch (err) {
    promoMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal menyimpan iklan promo.")}</div>`;
  }
}

function renderProductsAdmin(products) {
  draftProducts = products.map(p => ({ ...p }));
  const cats = [...new Set(draftProducts.map(p => p.category))];
  let html = "";
  for (const cat of cats) {
    html += `<div class="section-title">${window.escapeHtml(cat)} <span class="pill">realtime</span></div>`;
    html += `
      <table class="table" aria-label="Tabel produk ${window.escapeHtml(cat)}">
        <thead>
          <tr>
            <th style="width:56px;">Foto</th>
            <th>Produk</th>
            <th style="width:140px;">Harga</th>
            <th style="width:120px;">Stok</th>
            <th style="width:220px;">Upload Gambar</th>
            <th style="width:90px;">Aksi</th>
          </tr>
        </thead>
        <tbody>
    `;
    for (const p of draftProducts.filter(x => x.category === cat)) {
      const img = p.imageDataUrl || "./assets/logo.png";
      html += `
        <tr data-id="${p.id}">
          <td><img class="img-mini" src="${window.escapeHtml(img)}" alt="Foto ${window.escapeHtml(p.name)}"/></td>
          <td>
            <strong>${window.escapeHtml(p.name)}</strong><br/>
            <span class="muted">${window.escapeHtml(p.id)}</span>
          </td>
          <td>
            <input type="number" min="0" step="1000" value="${Number(p.price) || 0}" data-field="price" style="width:100%;"/>
          </td>
          <td>
            <input type="number" min="0" step="1" value="${Number(p.stock) || 0}" data-field="stock" style="width:100%;"/>
          </td>
          <td>
            <input type="file" accept="image/*" data-field="image" />
            <div class="hint">Kosongkan jika tidak mengganti.</div>
          </td>
          <td>
            <button class="btn btn-danger btn-small" type="button" data-del="${p.id}">Hapus</button>
          </td>
        </tr>
      `;
    }
    html += `</tbody></table>`;
  }
  productsAdmin.innerHTML = html;
}

productsAdmin.addEventListener("click", async (e) => {
  const del = e.target.closest("button[data-del]");
  if (!del) return;
  const id = del.getAttribute("data-del");
  if (!id) return;
  if (!confirm("Hapus produk ini?")) return;
  try {
    await deleteProduct(id);
    draftProducts = draftProducts.filter(p => p.id !== id);
    renderProductsAdmin(draftProducts);
    productsMsg.innerHTML = `<div class="notice">Produk <strong>${window.escapeHtml(id)}</strong> dihapus.</div>`;
    setTimeout(() => (productsMsg.innerHTML = ""), 2500);
  } catch (err) {
    productsMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal menghapus produk.")}</div>`;
  }
});

productsAdmin.addEventListener("change", async (e) => {
  const row = e.target.closest("tr[data-id]");
  if (!row) return;
  const id = row.getAttribute("data-id");
  const p = draftProducts.find(x => x.id === id);
  if (!p) return;

  if (e.target.matches("input[data-field='stock']")) {
    p.stock = Math.max(0, Number(e.target.value || 0));
  }
  if (e.target.matches("input[data-field='price']")) {
    p.price = Math.max(0, Number(e.target.value || 0));
  }
  if (e.target.matches("input[data-field='image']")) {
    const file = e.target.files?.[0];
    if (file) {
      const dataUrl = await readFileAsDataURL(file);
      p.imageDataUrl = dataUrl;
      const imgEl = row.querySelector("img.img-mini");
      if (imgEl) imgEl.src = dataUrl;
    }
  }
});

saveProductsBtn.addEventListener("click", async () => {
  try {
    await upsertProducts(draftProducts);
    productsMsg.innerHTML = `<div class="notice">Perubahan produk tersimpan (realtime).</div>`;
    setTimeout(() => (productsMsg.innerHTML = ""), 2500);
  } catch (e) {
    productsMsg.innerHTML = `<div class="error">${window.escapeHtml(e?.message || "Gagal menyimpan produk.")}</div>`;
  }
});

resetSeedBtn.addEventListener("click", async () => {
  if (!confirm("Reset produk ke data awal? Gambar akan hilang.")) return;
  try {
    await upsertProducts((window.seedProducts ? window.seedProducts() : []));
    productsMsg.innerHTML = `<div class="notice">Produk berhasil di-reset.</div>`;
  } catch (e) {
    productsMsg.innerHTML = `<div class="error">${window.escapeHtml(e?.message || "Gagal reset produk.")}</div>`;
  }
});

addProductForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  addProductMsg.innerHTML = "";
  const category = addProductForm.pCategory.value.trim();
  const name = addProductForm.pName.value.trim();
  const price = Math.max(0, Number(addProductForm.pPrice.value || 0));
  const stock = Math.max(0, Number(addProductForm.pStock.value || 0));
  if (!category || !name) {
    addProductMsg.innerHTML = `<div class="error">Kategori dan nama produk wajib diisi.</div>`;
    return;
  }
  const base = slugify(name) || "produk";
  const id = `custom-${base}-${Date.now()}`;
  let imageDataUrl = "";
  const file = addProductForm.pImage.files?.[0];
  if (file) imageDataUrl = await readFileAsDataURL(file);

  draftProducts.unshift({ id, category, name, price, stock, imageDataUrl });
  addProductForm.reset();
  addProductMsg.innerHTML = `<div class="notice">Produk ditambahkan ke daftar (jangan lupa klik “Simpan Perubahan”).</div>`;
  renderProductsAdmin(draftProducts);
});

addAdminForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  addAdminMsg.innerHTML = "";
  let username = addAdminForm.aUser.value.trim();
  // jika user memasukkan email, ambil bagian sebelum "@admin.local"
  if (username.includes("@")) username = username.split("@")[0];
  const password = addAdminForm.aPass.value;
  if (!username || !password) {
    addAdminMsg.innerHTML = `<div class="error">Username dan password wajib diisi.</div>`;
    return;
  }
  try {
    await createAdminUser(username, password);
    addAdminForm.reset();
    addAdminMsg.innerHTML = `<div class="notice">Admin baru berhasil dibuat: <strong>${window.escapeHtml(username)}</strong></div>`;
  } catch (err) {
    addAdminMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal membuat admin baru.")}</div>`;
  }
});

businessForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  businessMsg.innerHTML = "";
  let logoDataUrl = currentBusinessSettings.logoDataUrl || "";
  const file = businessForm.storeLogo.files?.[0];
  if (file) logoDataUrl = await readFileAsDataURL(file);

  try {
    await updateBusinessSettings({
      storeName: businessForm.storeName.value.trim() || "Fida Candy & Cookies",
      logoDataUrl,
      transferNumber: businessForm.transferNumber.value.trim(),
      transferName: businessForm.transferName.value.trim(),
      address: businessForm.storeAddress.value.trim(),
      copyrightText: businessForm.copyrightText.value.trim() || "© 2026 rel_drian",
    });
    businessForm.storeLogo.value = "";
    businessMsg.innerHTML = `<div class="notice">Pengaturan toko berhasil disimpan.</div>`;
    setTimeout(() => (businessMsg.innerHTML = ""), 2500);
  } catch (err) {
    businessMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal menyimpan pengaturan toko.")}</div>`;
  }
});

promoForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  promoMsg.innerHTML = "";
  const title = promoForm.promoTitle.value.trim();
  const caption = promoForm.promoCaption.value.trim();
  const file = promoForm.promoImage.files?.[0];
  if (!title || !file) {
    promoMsg.innerHTML = `<div class="error">Judul promo dan foto wajib diisi.</div>`;
    return;
  }
  try {
    const imageDataUrl = await readFileAsDataURL(file);
    const nextBanners = [
      ...(currentBusinessSettings.promoBanners || []),
      {
        id: `promo-${Date.now()}`,
        title,
        caption,
        imageDataUrl,
      },
    ];
    await savePromoBanners(nextBanners, "Iklan promo ditambahkan.");
    promoForm.reset();
  } catch (err) {
    promoMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal membaca foto promo.")}</div>`;
  }
});

promoAdminList.addEventListener("click", async (e) => {
  const delBtn = e.target.closest("button[data-promo-del]");
  const moveBtn = e.target.closest("button[data-promo-move]");
  const current = [...(currentBusinessSettings.promoBanners || [])];

  if (delBtn) {
    const id = delBtn.getAttribute("data-promo-del");
    if (!id) return;
    const nextBanners = current.filter((item) => item.id !== id);
    await savePromoBanners(nextBanners, "Iklan promo dihapus.");
    return;
  }

  if (!moveBtn) return;
  const card = moveBtn.closest("[data-promo-id]");
  const id = card?.getAttribute("data-promo-id");
  const dir = moveBtn.getAttribute("data-promo-move");
  const index = current.findIndex((item) => item.id === id);
  if (index < 0) return;

  const swapIndex = dir === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= current.length) return;
  [current[index], current[swapIndex]] = [current[swapIndex], current[index]];
  await savePromoBanners(current, "Urutan iklan promo diperbarui.");
});

function statusOptionsHtml(current) {
  const opts = [
    { v: "baru", t: "Baru" },
    { v: "diproses", t: "Diproses" },
    { v: "sudah_jadi", t: "Sudah jadi" },
    { v: "siap_diantar", t: "Siap diantar" },
  ];
  return opts
    .map(o => `<option value="${o.v}" ${o.v === current ? "selected" : ""}>${o.t}</option>`)
    .join("");
}

function renderOrders(orders) {
  latestOrders = orders || [];
  if (latestOrders.length === 0) {
    ordersArea.innerHTML = `<div class="cart-empty">Belum ada order.</div>`;
    return;
  }

  // Sort by newest (client ISO)
  const sorted = [...latestOrders].sort((a, b) => String(b.createdAtClientISO || "").localeCompare(String(a.createdAtClientISO || "")));

  let html = `
    <table class="table" aria-label="Tabel order masuk">
      <thead>
        <tr>
          <th>ID / Waktu</th>
          <th>Pemesan</th>
          <th>Jadwal (PO)</th>
          <th>Item</th>
          <th>Pembayaran</th>
          <th>Bukti</th>
          <th style="width:140px;">Sudah bayar?</th>
          <th style="width:170px;">Status</th>
          <th>Sudah jadi?</th>
          <th>Siap diantar?</th>
        </tr>
      </thead>
      <tbody>
  `;

  for (const o of sorted.slice(0, 200)) {
    const proof = o.payment?.proofDataUrl || "";
    const proofLink = proof
      ? `<a class="btn btn-ghost btn-small" href="${window.escapeHtml(proof)}" target="_blank" rel="noreferrer">Lihat</a>`
      : `<span class="muted">-</span>`;
    const createdLabel = o.createdAt?.toDate ? window.formatTanggalWaktuID(o.createdAt.toDate()) : "";
    const total = (o.items || []).reduce((a, it) => a + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
    const st = o.status || "baru";
    const paid = !!o.paid;
    html += `
      <tr data-order-id="${o.id}">
        <td>
          <strong>${window.escapeHtml(o.id)}</strong><br/>
          <span class="muted">${window.escapeHtml(createdLabel || o.createdAtClientISO || "")}</span>
        </td>
        <td>
          <strong>${window.escapeHtml(o.customer?.name || "")}</strong><br/>
          <span class="muted">${window.escapeHtml(o.customer?.whatsapp || "")}</span><br/>
          ${o.notes ? `<span class="muted">Catatan: ${window.escapeHtml(o.notes)}</span>` : `<span class="muted">Catatan: -</span>`}
        </td>
        <td><strong>${window.escapeHtml(o.schedule?.label || "")}</strong></td>
        <td>
          ${(o.items || []).map(it => {
            const nm = window.escapeHtml(it.name || it.productId);
            const qty = Number(it.qty) || 0;
            const price = Number(it.price) || 0;
            const sub = qty * price;
            const pr = price ? ` @ ${new Intl.NumberFormat("id-ID").format(price)}` : "";
            const sb = price ? ` = <strong>${new Intl.NumberFormat("id-ID").format(sub)}</strong>` : "";
            return `${nm} × <strong>${qty}</strong><span class="muted">${pr}${sb}</span>`;
          }).join("<br/>") || "<span class='muted'>-</span>"}
          ${total ? `<div class="badge" style="margin-top:6px;">Total: ${new Intl.NumberFormat("id-ID").format(total)}</div>` : ""}
        </td>
        <td><span class="badge">${window.escapeHtml(o.payment?.method || "-")}</span></td>
        <td>${proofLink}</td>
        <td>
          <label class="radio" style="padding:8px 10px; display:inline-flex;">
            <input type="checkbox" data-order-paid ${paid ? "checked" : ""} />
            ${paid ? "Sudah" : "Belum"}
          </label>
        </td>
        <td>
          <select data-order-status style="width:100%;">
            ${statusOptionsHtml(st)}
          </select>
          <div class="hint">Saat diubah, customer langsung melihat.</div>
        </td>
        <td><strong>${isSudahJadi(st) ? "Ya" : "Belum"}</strong></td>
        <td><strong>${isSiapDiantar(st) ? "Ya" : "Belum"}</strong></td>
      </tr>
    `;
  }

  html += `</tbody></table>`;
  ordersArea.innerHTML = html;
}

ordersArea.addEventListener("change", async (e) => {
  if (e.target.matches("input[data-order-paid]")) {
    const row = e.target.closest("tr[data-order-id]");
    const id = row?.getAttribute("data-order-id");
    if (!id) return;
    const paid = !!e.target.checked;
    try {
      await updateOrder(id, { paid });
      ordersMsg.innerHTML = `<div class="notice">Pembayaran order <strong>${window.escapeHtml(id)}</strong>: <strong>${paid ? "Sudah bayar" : "Belum bayar"}</strong>.</div>`;
      setTimeout(() => (ordersMsg.innerHTML = ""), 2500);
      return;
    } catch (err) {
      ordersMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal update pembayaran.")}</div>`;
      return;
    }
  }
  if (!e.target.matches("select[data-order-status]")) return;
  const row = e.target.closest("tr[data-order-id]");
  const id = row?.getAttribute("data-order-id");
  const next = e.target.value;
  if (!id) return;
  try {
    await updateOrderStatus(id, next);
    ordersMsg.innerHTML = `<div class="notice">Status order <strong>${window.escapeHtml(id)}</strong> diubah menjadi <strong>${window.escapeHtml(statusLabel(next))}</strong>.</div>`;
    setTimeout(() => (ordersMsg.innerHTML = ""), 2500);
  } catch (err) {
    ordersMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal update status.")}</div>`;
  }
});

exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(latestOrders, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `orders_fida_${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  ordersMsg.innerHTML = `<div class="notice">Export JSON dibuat.</div>`;
  setTimeout(() => (ordersMsg.innerHTML = ""), 2500);
});

clearOrdersBtn.addEventListener("click", () => {
  if (MODE === "firebase") {
    ordersMsg.innerHTML = `<div class="error">Untuk keamanan, fitur “hapus semua order” dinonaktifkan di mode realtime. (Bisa dihapus via Firebase Console jika diperlukan.)</div>`;
    return;
  }
  if (!confirm("Hapus semua order?")) return;
  window.setOrders?.([]);
});

logoutBtn.addEventListener("click", async () => {
  await signOutAdmin();
  showLoginUI();
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginMsg.innerHTML = "";
  const u = loginForm.user.value.trim();
  const p = loginForm.pass.value;
  try {
    await signInAdmin(u, p);
    // Beri feedback instan, data akan ter-load via onAdminAuthChange
    showAuthedUI();
    productsMsg.innerHTML = `<div class="notice">Login berhasil. Memuat data…</div>`;
    setTimeout(() => (productsMsg.innerHTML = ""), 2500);
  } catch (err) {
    loginMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal login.")}</div>`;
  }
});

// init auth watcher
await onAdminAuthChange(async (isAuthed) => {
  if (!isAuthed) {
    showLoginUI();
    if (typeof unsubProducts === "function") unsubProducts();
    if (typeof unsubBusiness === "function") unsubBusiness();
    if (typeof unsubOrders === "function") unsubOrders();
    return;
  }
  showAuthedUI();

  unsubBusiness = await subscribeBusinessSettings((settings) => {
    renderBusinessForm(settings);
  });
  unsubProducts = await subscribeProducts((products) => {
    latestProducts = products || [];
    renderProductsAdmin(products.sort((a, b) => String(a.category).localeCompare(String(b.category)) || String(a.name).localeCompare(String(b.name))));
    // Refresh order rendering to update item names if needed
    renderOrders(latestOrders);
  });
  unsubOrders = await subscribeAllOrders((orders) => {
    renderOrders(orders);
  });
});

// Info mode
if (MODE !== "firebase") {
  ordersMsg.innerHTML = `<div class="notice">Mode lokal (demo). Untuk realtime lintas perangkat, isi konfigurasi Firebase di file <strong>firebase-config.js</strong>.</div>`;
}

window.addEventListener("beforeunload", () => {
  if (typeof unsubProducts === "function") unsubProducts();
  if (typeof unsubBusiness === "function") unsubBusiness();
  if (typeof unsubOrders === "function") unsubOrders();
});
