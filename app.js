/* Laman customer (realtime): list produk + keranjang + pre-order + cek status */

import {
  MODE,
  ensureSeedRemote,
  subscribeProducts,
  subscribeBusinessSettings,
  createOrder,
  subscribeOrderById,
  subscribeOrdersByWhatsApp,
  statusLabel,
  isSudahJadi,
  isSiapDiantar,
  readFileAsDataURL,
} from "./firebase.js";

window.ensureSeed?.(); // local fallback seed
await ensureSeedRemote();

const productArea = document.getElementById("productArea");
const cartArea = document.getElementById("cartArea");
const orderForm = document.getElementById("orderForm");
const buktiWrap = document.getElementById("buktiWrap");
const waktuInfo = document.getElementById("waktuInfo");
const formMsg = document.getElementById("formMsg");
const clearCartBtn = document.getElementById("clearCartBtn");
const modeLabel = document.getElementById("modeLabel");
const statusArea = document.getElementById("statusArea");
const cekId = document.getElementById("cekId");
const cekWa = document.getElementById("cekWa");
const cekBtn = document.getElementById("cekBtn");
const cekResetBtn = document.getElementById("cekResetBtn");
const transferInfo = document.getElementById("transferInfo");
const headerLogo = document.getElementById("headerLogo");
const heroLogo = document.getElementById("heroLogo");
const brandName = document.getElementById("brandName");
const heroStoreName = document.getElementById("heroStoreName");
const footerStoreName = document.getElementById("footerStoreName");
const footerAddress = document.getElementById("footerAddress");
const footerCopyright = document.getElementById("footerCopyright");
const promoArea = document.getElementById("promoArea");
const productSearch = document.getElementById("productSearch");
const sortSelect = document.getElementById("sortSelect");
const categoryFilters = document.getElementById("categoryFilters");
const catalogStats = document.getElementById("catalogStats");
const catalogCountPill = document.getElementById("catalogCountPill");

document.getElementById("waFooter").textContent = window.FIDA_CONTACT?.whatsapp || "-";
modeLabel.textContent = MODE === "firebase" ? "Realtime (Firebase)" : "Lokal (demo)";

let cart = {}; // { productId: qty }
let latestProducts = [];
let unsubProducts = null;
let unsubStatus = null;
let latestStatusOrders = []; // untuk cetak nota
let latestBusinessSettings = { ...(window.FIDA_DEFAULTS?.businessSettings || {}) };
let unsubBusiness = null;
let activeCategory = "all";
let searchKeyword = "";
let activeSort = "recommended";

const rupiah = (n) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(n) || 0);

function groupByCategory(products) {
  const map = new Map();
  for (const p of products) {
    if (!map.has(p.category)) map.set(p.category, []);
    map.get(p.category).push(p);
  }
  return map;
}

function getCatalogStats(products) {
  const totalProducts = products.length;
  const categories = new Set(products.map((p) => p.category).filter(Boolean)).size;
  const readyStock = products.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);
  return { totalProducts, categories, readyStock };
}

function renderCatalogStats(products) {
  const stats = getCatalogStats(products);
  catalogCountPill.textContent = `${stats.totalProducts} produk`;
  catalogStats.innerHTML = `
    <div class="catalog-stat">
      <strong>${stats.totalProducts}</strong>
      <span>Produk aktif</span>
    </div>
    <div class="catalog-stat">
      <strong>${stats.categories}</strong>
      <span>Kategori</span>
    </div>
    <div class="catalog-stat">
      <strong>${stats.readyStock}</strong>
      <span>Total stok siap PO</span>
    </div>
  `;
}

function renderCategoryFilters(products) {
  const grouped = groupByCategory(products);
  const items = [
    { key: "all", label: "Semua", count: products.length },
    ...[...grouped.entries()].map(([category, list]) => ({
      key: category,
      label: category,
      count: list.length,
    })),
  ];
  categoryFilters.innerHTML = items
    .map((item) => `
      <button
        class="category-chip ${activeCategory === item.key ? "active" : ""}"
        type="button"
        data-category="${window.escapeHtml(item.key)}"
      >
        ${window.escapeHtml(item.label)} <span>${item.count}</span>
      </button>
    `)
    .join("");
}

function getVisibleProducts(products) {
  let filtered = [...products];
  if (activeCategory !== "all") {
    filtered = filtered.filter((p) => p.category === activeCategory);
  }

  const keyword = searchKeyword.trim().toLowerCase();
  if (keyword) {
    filtered = filtered.filter((p) =>
      `${p.name} ${p.category}`.toLowerCase().includes(keyword)
    );
  }

  switch (activeSort) {
    case "name-asc":
      filtered.sort((a, b) => String(a.name).localeCompare(String(b.name)));
      break;
    case "price-asc":
      filtered.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
      break;
    case "price-desc":
      filtered.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
      break;
    case "stock-desc":
      filtered.sort((a, b) => (Number(b.stock) || 0) - (Number(a.stock) || 0));
      break;
    default:
      filtered.sort((a, b) =>
        (Number(b.stock) || 0) - (Number(a.stock) || 0)
        || (Number(a.price) || 0) - (Number(b.price) || 0)
        || String(a.name).localeCompare(String(b.name))
      );
  }
  return filtered;
}

function renderPromoBanners(banners = []) {
  const items = (Array.isArray(banners) ? banners : []).filter((item) => item?.imageDataUrl);
  if (items.length === 0) {
    promoArea.className = "promo-empty";
    promoArea.innerHTML = "Upload foto iklan dari admin untuk menampilkan promo produk di sini.";
    return;
  }

  const loops = items.length === 1 ? [...items, ...items, ...items] : [...items, ...items];
  promoArea.className = "promo-marquee";
  promoArea.innerHTML = `
    <div class="promo-track">
      ${loops.map((item) => `
        <article class="promo-card">
          <img src="${window.escapeHtml(item.imageDataUrl)}" alt="${window.escapeHtml(item.title || "Promo produk")}" loading="lazy" />
          <div class="promo-overlay">
            <strong>${window.escapeHtml(item.title || "Promo produk")}</strong>
            <span>${window.escapeHtml(item.caption || "Cocok untuk pre-order hari ini")}</span>
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

function placeholderSvgDataUrl(label) {
  const safe = window.escapeHtml(label);
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="320" height="320">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#febccd" stop-opacity="0.9"/>
        <stop offset="1" stop-color="#a3ad93" stop-opacity="0.55"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" rx="28" ry="28" fill="url(#g)"/>
    <circle cx="95" cy="120" r="36" fill="#ffffff" fill-opacity="0.7"/>
    <circle cx="220" cy="210" r="44" fill="#ffffff" fill-opacity="0.55"/>
    <text x="50%" y="55%" text-anchor="middle" font-family="ui-sans-serif, system-ui" font-size="20" font-weight="800" fill="#cd2363">${safe}</text>
    <text x="50%" y="66%" text-anchor="middle" font-family="ui-sans-serif, system-ui" font-size="12" font-weight="700" fill="#1a1a1a" fill-opacity="0.65">Fida Candy & Cookies</text>
  </svg>
  `.trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function clampCartToStock(products) {
  const byId = new Map(products.map(p => [p.id, p]));
  let changed = false;
  for (const [id, qty] of Object.entries(cart)) {
    const p = byId.get(id);
    if (!p) continue;
    const stock = Number(p.stock) || 0;
    if (qty > stock) { cart[id] = stock; changed = true; }
    if (cart[id] <= 0) { delete cart[id]; changed = true; }
  }
  return changed;
}

function renderProducts(products) {
  const visibleProducts = getVisibleProducts(products);
  const grouped = groupByCategory(visibleProducts);
  let html = "";
  if (visibleProducts.length === 0) {
    productArea.innerHTML = `<div class="cart-empty">Produk tidak ditemukan. Coba ubah kata kunci pencarian atau filter kategori.</div>`;
    return;
  }
  for (const [cat, items] of grouped.entries()) {
    html += `<div class="section-title">${window.escapeHtml(cat)} <span class="pill">${items.length} item</span></div>`;
    html += `<div class="products">`;
    for (const p of items) {
      const qty = cart[p.id] || 0;
      const img = p.imageDataUrl ? window.escapeHtml(p.imageDataUrl) : placeholderSvgDataUrl(p.name);
      const stockClass = Number(p.stock) <= 0 ? "stock zero" : "stock";
      const dotTitle = Number(p.stock) <= 0 ? "Stok habis" : "Stok tersedia";
      const price = Number(p.price) || 0;
      html += `
        <div class="product">
          <div class="product-img">
            <img src="${img}" alt="Foto ${window.escapeHtml(p.name)}" loading="lazy" />
          </div>
          <div class="product-meta">
            <div class="product-headline">
              <p class="product-name">${window.escapeHtml(p.name)}</p>
              <span class="badge">${window.escapeHtml(p.category || "Produk")}</span>
            </div>
            <div class="product-sub">
              <div class="${stockClass}" title="${dotTitle}">
                <span class="stock-dot"></span>
                <span>Stok: <strong>${Number(p.stock) || 0}</strong></span>
              </div>
              <span class="product-state">${Number(p.stock) > 0 ? "Siap dipesan" : "Stok habis"}</span>
            </div>
            <div class="product-price-row">
              <div class="hint" style="margin:0;">
                Harga mulai
              </div>
              <strong class="product-price">${rupiah(price)}</strong>
            </div>
            <div class="product-actions">
              <button class="btn btn-ghost btn-small" type="button" data-action="dec" data-id="${p.id}" ${qty<=0 ? "disabled" : ""}>−</button>
              <span class="qty" aria-label="Jumlah di keranjang">${qty}</span>
              <button class="btn btn-primary btn-small" type="button" data-action="inc" data-id="${p.id}" ${(Number(p.stock)||0)<=0 ? "disabled" : ""}>+ Tambah</button>
            </div>
          </div>
        </div>
      `;
    }
    html += `</div>`;
  }
  productArea.innerHTML = html;
}

function renderCart(products) {
  const productById = new Map(products.map(p => [p.id, p]));
  const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
  if (entries.length === 0) {
    cartArea.innerHTML = `<div class="cart-empty">Keranjang masih kosong. Tambahkan produk dulu ya.</div>`;
    return;
  }
  let total = 0;
  let totalQty = 0;
  let html = "";
  for (const [id, qty] of entries) {
    const p = productById.get(id);
    if (!p) continue;
    const price = Number(p.price) || 0;
    const line = price * (Number(qty) || 0);
    total += line;
    totalQty += Number(qty) || 0;
    html += `
      <div class="cart-item">
        <div>
          <strong>${window.escapeHtml(p.name)}</strong><br/>
          <span class="muted">Harga: ${rupiah(price)} • Stok: ${Number(p.stock) || 0}</span><br/>
          <span class="badge">Subtotal: ${rupiah(line)}</span>
        </div>
        <div class="cart-controls">
          <button class="btn btn-ghost btn-small" type="button" data-cart="dec" data-id="${id}">−</button>
          <span class="qty">${qty}</span>
          <button class="btn btn-ghost btn-small" type="button" data-cart="inc" data-id="${id}">+</button>
          <button class="btn btn-danger btn-small" type="button" data-cart="del" data-id="${id}">Hapus</button>
        </div>
      </div>
    `;
  }
  html += `
    <div style="margin-top:10px; padding-top:10px; border-top:1px dashed rgba(0,0,0,.18);">
      <div class="row" style="grid-template-columns: 1fr;">
        <div class="notice" style="margin:0;">
          <strong>Ringkasan</strong><br/>
          Total item: <strong>${totalQty}</strong><br/>
          Total harga: <strong>${rupiah(total)}</strong>
        </div>
      </div>
    </div>
  `;
  cartArea.innerHTML = html;
}

function renderBusinessSettings(settings) {
  latestBusinessSettings = {
    ...(window.FIDA_DEFAULTS?.businessSettings || {}),
    ...(settings || {}),
  };
  const storeName = latestBusinessSettings.storeName || "Fida Candy & Cookies";
  const logo = latestBusinessSettings.logoDataUrl || "./assets/logo.png";
  brandName.textContent = storeName;
  heroStoreName.textContent = storeName;
  footerStoreName.textContent = storeName;
  headerLogo.src = logo;
  heroLogo.src = logo;
  footerAddress.textContent = latestBusinessSettings.address || "Alamat akan tampil di sini.";
  footerCopyright.textContent = latestBusinessSettings.copyrightText || "© 2026 rel_drian";
  document.title = `${storeName} — Pre Order`;
  const favicon = document.querySelector("link[rel='icon']");
  if (favicon) favicon.href = logo;
  renderPromoBanners(latestBusinessSettings.promoBanners || []);
  updateTransferInfo();
}

function updateTransferInfo() {
  const pay = document.querySelector("input[name='pay']:checked")?.value || "cash";
  const transferNumber = latestBusinessSettings.transferNumber || "";
  const transferName = latestBusinessSettings.transferName || "";
  if (pay !== "transfer") {
    transferInfo.style.display = "none";
    transferInfo.innerHTML = "";
    return;
  }
  transferInfo.style.display = "block";
  if (!transferNumber) {
    transferInfo.innerHTML = `Pembayaran transfer tersedia, tetapi nomor transfer belum diisi admin.`;
    return;
  }
  transferInfo.innerHTML = `
    <strong>Nomor transfer:</strong> ${window.escapeHtml(transferNumber)}<br/>
    ${transferName ? `<span class="muted">Atas nama:</span> <strong>${window.escapeHtml(transferName)}</strong>` : ""}
  `;
}

function renderOrderStatus(order) {
  if (!order) return `<div class="error">Order tidak ditemukan. Pastikan ID/No WA benar.</div>`;
  const st = order.status || "baru";
  const sudahJadi = isSudahJadi(st);
  const siapDiantar = isSiapDiantar(st);
  const paid = !!order.paid;
  const createdLabel = order.createdAt?.toDate ? window.formatTanggalWaktuID(order.createdAt.toDate()) : (order.createdAtLabel || "");
  const payMethod = order.payment?.method || "-";
  return `
    <div class="notice">
      <strong>Status:</strong> ${window.escapeHtml(statusLabel(st))}<br/>
      <span class="muted">Sudah jadi:</span> <strong>${sudahJadi ? "Ya" : "Belum"}</strong> •
      <span class="muted">Siap diantar:</span> <strong>${siapDiantar ? "Ya" : "Belum"}</strong><br/>
      <span class="muted">Pembayaran:</span> <strong>${window.escapeHtml(payMethod)}</strong> •
      <span class="muted">Sudah bayar:</span> <strong>${paid ? "Ya" : "Belum"}</strong><br/>
      <span class="muted">ID:</span> <strong>${window.escapeHtml(order.id || "-")}</strong>${createdLabel ? ` • <span class="muted">Dibuat:</span> ${window.escapeHtml(createdLabel)}` : ""}<br/>
      <button class="btn btn-ghost btn-small" type="button" data-receipt="${window.escapeHtml(order.id || "")}">Bukti Nota (Cetak/Save PDF)</button>
      <a class="btn btn-primary btn-small" href="${buildWhatsAppUrl(order)}" target="_blank" rel="noreferrer">Konfirmasi WhatsApp</a>
    </div>
  `;
}

function renderOrdersList(orders) {
  if (!orders || orders.length === 0) return `<div class="error">Belum ada order untuk nomor ini.</div>`;
  // sort newest first
  const sorted = [...orders].sort((a, b) => String(b.createdAtClientISO || "").localeCompare(String(a.createdAtClientISO || "")));
  latestStatusOrders = sorted;
  let html = `<div class="notice"><strong>Ditemukan ${sorted.length} order</strong> (realtime)</div>`;
  for (const o of sorted.slice(0, 10)) {
    html += renderOrderStatus(o);
  }
  return html;
}

function attachStatusListener(unsubPromiseOrFn) {
  // helper: store unsubscribe (bisa async)
  if (typeof unsubStatus === "function") unsubStatus();
  unsubStatus = null;
  Promise.resolve(unsubPromiseOrFn).then((unsub) => {
    unsubStatus = unsub;
  });
}

// Product click handlers
productArea.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const id = btn.getAttribute("data-id");
  const action = btn.getAttribute("data-action");
  const p = latestProducts.find(x => x.id === id);
  if (!p) return;

  const current = cart[id] || 0;
  const stock = Number(p.stock) || 0;
  if (action === "inc") {
    if (current + 1 > stock) return;
    cart[id] = current + 1;
  } else if (action === "dec") {
    if (current - 1 <= 0) delete cart[id];
    else cart[id] = current - 1;
  }
  renderProducts(latestProducts);
  renderCart(latestProducts);
});

cartArea.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-cart]");
  if (!btn) return;
  const id = btn.getAttribute("data-id");
  const action = btn.getAttribute("data-cart");
  const current = cart[id] || 0;
  const p = latestProducts.find(x => x.id === id);
  const stock = Number(p?.stock) || 0;

  if (action === "inc") cart[id] = Math.min(current + 1, stock);
  if (action === "dec") {
    const next = current - 1;
    if (next <= 0) delete cart[id];
    else cart[id] = next;
  }
  if (action === "del") delete cart[id];

  renderProducts(latestProducts);
  renderCart(latestProducts);
});

productSearch.addEventListener("input", (e) => {
  searchKeyword = e.target.value || "";
  renderProducts(latestProducts);
});

sortSelect.addEventListener("change", (e) => {
  activeSort = e.target.value || "recommended";
  renderProducts(latestProducts);
});

categoryFilters.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-category]");
  if (!btn) return;
  activeCategory = btn.getAttribute("data-category") || "all";
  renderCategoryFilters(latestProducts);
  renderProducts(latestProducts);
});

document.querySelectorAll("input[name='pay']").forEach((el) => {
  el.addEventListener("change", () => {
    const v = document.querySelector("input[name='pay']:checked")?.value;
    buktiWrap.style.display = v === "transfer" ? "block" : "none";
    updateTransferInfo();
  });
});

function updateWaktuInfo() {
  const now = new Date();
  waktuInfo.textContent = `Keterangan waktu: ${window.formatTanggalWaktuID(now)}`;
}
updateWaktuInfo();
setInterval(updateWaktuInfo, 10_000);

clearCartBtn.addEventListener("click", () => {
  cart = {};
  formMsg.innerHTML = "";
  renderProducts(latestProducts);
  renderCart(latestProducts);
});

orderForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  formMsg.innerHTML = "";

  const items = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([productId, qty]) => ({ productId, qty: Number(qty) || 0 }));

  if (items.length === 0) {
    formMsg.innerHTML = `<div class="error">Keranjang kosong. Silakan pilih produk terlebih dahulu.</div>`;
    return;
  }

  const nama = orderForm.nama.value.trim();
  const wa = orderForm.wa.value.trim();
  const tgl = orderForm.tgl.value;
  const jam = orderForm.jam.value;
  const pay = document.querySelector("input[name='pay']:checked")?.value || "cash";
  const catatan = orderForm.catatan.value.trim();

  if (!nama || !wa || !tgl || !jam) {
    formMsg.innerHTML = `<div class="error">Mohon lengkapi data pemesan dan jadwal pre-order.</div>`;
    return;
  }
  const scheduleDt = new Date(`${tgl}T${jam}:00`);
  if (Number.isNaN(scheduleDt.getTime())) {
    formMsg.innerHTML = `<div class="error">Tanggal/jam pre-order tidak valid.</div>`;
    return;
  }

  let proofDataUrl = "";
  if (pay === "transfer") {
    const file = orderForm.bukti.files?.[0];
    if (file) proofDataUrl = await readFileAsDataURL(file);
  }

  try {
    const productById = new Map(latestProducts.map(p => [p.id, p]));
    const orderPreview = {
      id: "",
      createdAtLabel: window.formatTanggalWaktuID(new Date()),
      customer: { name: nama, whatsapp: wa },
      schedule: { date: tgl, time: jam, label: `${tgl} ${jam}` },
      payment: { method: pay, proofDataUrl },
      items: items.map((it) => {
        const p = productById.get(it.productId);
        return {
          productId: it.productId,
          name: p?.name || it.productId,
          price: Number(p?.price) || 0,
          qty: Number(it.qty) || 0,
        };
      }),
      notes: catatan,
      paid: false,
    };
    const res = await createOrder({
      customer: { name: nama, whatsapp: wa },
      schedule: { date: tgl, time: jam, label: `${tgl} ${jam}` },
      payment: { method: pay, proofDataUrl },
      items,
      notes: catatan,
    });
    orderPreview.id = res.id;

    // Reset UI
    cart = {};
    orderForm.reset();
    document.querySelector("input[name='pay'][value='cash']").checked = true;
    buktiWrap.style.display = "none";

    formMsg.innerHTML = `
      <div class="notice">
        Pesanan berhasil dikirim!<br/>
        <span class="muted">ID Order:</span> <strong>${window.escapeHtml(res.id)}</strong><br/>
        Silakan simpan ID order untuk cek status.<br/>
        <a class="btn btn-primary btn-small" href="${buildWhatsAppUrl(orderPreview)}" target="_blank" rel="noreferrer">Konfirmasi via WhatsApp</a>
      </div>
    `;
    try { window.open(buildWhatsAppUrl(orderPreview), "_blank"); } catch {}

    // auto-fill cek status
    cekId.value = res.id;
    cekWa.value = wa;
    cekBtn.click();
  } catch (err) {
    formMsg.innerHTML = `<div class="error">${window.escapeHtml(err?.message || "Gagal mengirim order.")}</div>`;
  }
});

cekBtn.addEventListener("click", async () => {
  statusArea.innerHTML = "";
  const id = cekId.value.trim();
  const wa = cekWa.value.trim();
  latestStatusOrders = [];

  if (!id && !wa) {
    statusArea.innerHTML = `<div class="error">Isi ID order atau No. WhatsApp untuk cek status.</div>`;
    return;
  }

  if (id) {
    attachStatusListener(subscribeOrderById(id, (order) => {
      latestStatusOrders = order ? [order] : [];
      statusArea.innerHTML = renderOrderStatus(order);
    }));
    return;
  }

  attachStatusListener(subscribeOrdersByWhatsApp(wa, (orders) => {
    statusArea.innerHTML = renderOrdersList(orders);
  }));
});

cekResetBtn.addEventListener("click", () => {
  cekId.value = "";
  cekWa.value = "";
  statusArea.innerHTML = "";
  if (typeof unsubStatus === "function") unsubStatus();
  unsubStatus = null;
});

// Subscribe products realtime
unsubProducts = await subscribeProducts((products) => {
  latestProducts = products.sort((a, b) => String(a.category).localeCompare(String(b.category)) || String(a.name).localeCompare(String(b.name)));
  if (activeCategory !== "all" && !latestProducts.some((product) => product.category === activeCategory)) {
    activeCategory = "all";
  }
  if (clampCartToStock(latestProducts)) {
    formMsg.innerHTML = `<div class="notice">Info: stok berubah, keranjang disesuaikan otomatis.</div>`;
  }
  renderCatalogStats(latestProducts);
  renderCategoryFilters(latestProducts);
  renderProducts(latestProducts);
  renderCart(latestProducts);
});

unsubBusiness = await subscribeBusinessSettings((settings) => {
  renderBusinessSettings(settings);
});

window.addEventListener("beforeunload", () => {
  if (typeof unsubProducts === "function") unsubProducts();
  if (typeof unsubBusiness === "function") unsubBusiness();
  if (typeof unsubStatus === "function") unsubStatus();
});

function buildReceiptHtml(order) {
  const createdLabel = order.createdAt?.toDate ? window.formatTanggalWaktuID(order.createdAt.toDate()) : (order.createdAtLabel || order.createdAtClientISO || "");
  const st = statusLabel(order.status || "baru");
  const paid = !!order.paid;
  const payMethod = order.payment?.method || "-";
  const storeName = latestBusinessSettings.storeName || "Fida Candy & Cookies";
  const address = latestBusinessSettings.address || "-";
  const transferText = latestBusinessSettings.transferNumber
    ? `${latestBusinessSettings.transferNumber}${latestBusinessSettings.transferName ? ` a/n ${latestBusinessSettings.transferName}` : ""}`
    : "-";

  const itemsArr = (order.items || []).map(it => ({
    name: it.name || it.productId,
    qty: Number(it.qty) || 0,
    price: Number(it.price) || 0,
  }));
  const total = itemsArr.reduce((a, x) => a + x.qty * x.price, 0);
  const items = itemsArr.map(it => {
    const sub = it.qty * it.price;
    return `<tr>
      <td>${window.escapeHtml(it.name)}</td>
      <td style="text-align:right;">${it.qty}</td>
      <td style="text-align:right;">${rupiah(it.price)}</td>
      <td style="text-align:right;">${rupiah(sub)}</td>
    </tr>`;
  }).join("") || `<tr><td colspan="4">-</td></tr>`;

  const notes = order.notes ? window.escapeHtml(order.notes) : "-";
  const schedule = window.escapeHtml(order.schedule?.label || `${order.schedule?.date || ""} ${order.schedule?.time || ""}`.trim());

  return `
  <!doctype html>
  <html lang="id">
    <head>
      <meta charset="utf-8"/>
      <meta name="viewport" content="width=device-width, initial-scale=1"/>
      <title>Nota ${window.escapeHtml(order.id || "")}</title>
      <style>
        body{ font-family: ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial; padding:16px; color:#111; }
        .wrap{ max-width:520px; margin:0 auto; border:1px solid #e5e5e5; border-radius:14px; padding:14px; }
        h1{ font-size:16px; margin:0 0 6px; color:#cd2363; }
        .muted{ color:#666; font-size:12px; }
        table{ width:100%; border-collapse:collapse; margin-top:10px; }
        th,td{ padding:8px 0; border-bottom:1px dashed #ddd; font-size:13px; }
        th{ text-align:left; font-size:12px; color:#333; }
        .row{ display:flex; justify-content:space-between; gap:12px; font-size:13px; margin-top:6px; }
        @media print{ .no-print{ display:none; } body{ padding:0; } .wrap{ border:0; } }
      </style>
    </head>
    <body>
      <div class="wrap">
        <h1>${window.escapeHtml(storeName)} — Nota Pesanan</h1>
        <div class="muted">ID: <strong>${window.escapeHtml(order.id || "")}</strong> • Dibuat: ${window.escapeHtml(createdLabel)}</div>
        <div class="row"><span>Status</span><strong>${window.escapeHtml(st)}</strong></div>
        <div class="row"><span>Sudah bayar</span><strong>${paid ? "Ya" : "Belum"}</strong></div>
        <div class="row"><span>Metode bayar</span><strong>${window.escapeHtml(payMethod)}</strong></div>
        ${payMethod === "transfer" ? `<div class="row"><span>No. transfer</span><strong>${window.escapeHtml(transferText)}</strong></div>` : ``}
        <div class="row"><span>Order kapan (PO)</span><strong>${schedule || "-"}</strong></div>
        <div class="row"><span>Nama</span><strong>${window.escapeHtml(order.customer?.name || "-")}</strong></div>
        <div class="row"><span>WhatsApp</span><strong>${window.escapeHtml(order.customer?.whatsapp || "-")}</strong></div>
        <table>
          <thead><tr><th>Item</th><th style="text-align:right;">Qty</th><th style="text-align:right;">Harga</th><th style="text-align:right;">Subtotal</th></tr></thead>
          <tbody>${items}</tbody>
        </table>
        <div class="row"><span>Total</span><strong>${rupiah(total)}</strong></div>
        <div class="row"><span>Catatan</span><strong style="text-align:right;">${notes}</strong></div>
        <div class="row"><span>Alamat</span><strong style="text-align:right;">${window.escapeHtml(address)}</strong></div>
        <div class="muted" style="margin-top:10px;">Silakan simpan/cetak nota ini sebagai bukti pemesanan.</div>
        <div class="no-print" style="margin-top:12px;">
          <button onclick="window.print()" style="padding:10px 12px;border-radius:10px;border:0;background:#cd2363;color:#fff;font-weight:700;cursor:pointer;">Cetak / Save PDF</button>
        </div>
      </div>
    </body>
  </html>
  `;
}

function buildWhatsAppMessage(order) {
  const storeName = latestBusinessSettings.storeName || "Fida Candy & Cookies";
  const createdLabel = order.createdAt?.toDate ? window.formatTanggalWaktuID(order.createdAt.toDate()) : (order.createdAtLabel || order.createdAtClientISO || "");
  const itemsArr = (order.items || []).map(it => ({
    name: it.name || it.productId,
    qty: Number(it.qty) || 0,
    price: Number(it.price) || 0,
  }));
  const total = itemsArr.reduce((a, x) => a + x.qty * x.price, 0);
  const lines = itemsArr.map((it) => `- ${it.name} x${it.qty} = ${rupiah(it.qty * it.price)}`).join("\n");
  const transferPart = order.payment?.method === "transfer" && latestBusinessSettings.transferNumber
    ? `\nNomor transfer: ${latestBusinessSettings.transferNumber}${latestBusinessSettings.transferName ? `\nAtas nama: ${latestBusinessSettings.transferName}` : ""}`
    : "";
  return [
    `Halo ${storeName}, saya ingin konfirmasi pesanan.`,
    ``,
    `ID Order: ${order.id || "-"}`,
    `Nama: ${order.customer?.name || "-"}`,
    `WhatsApp: ${order.customer?.whatsapp || "-"}`,
    `Waktu order: ${createdLabel || "-"}`,
    `Jadwal PO: ${order.schedule?.label || "-"}`,
    `Metode bayar: ${order.payment?.method || "-"}`,
    `Status bayar: ${order.paid ? "Sudah bayar" : "Belum bayar"}${transferPart}`,
    ``,
    `Detail pesanan:`,
    lines || "-",
    ``,
    `Total: ${rupiah(total)}`,
    `Catatan: ${order.notes || "-"}`,
  ].join("\n");
}

function buildWhatsAppUrl(order) {
  const number = String(window.FIDA_CONTACT?.whatsapp || "")
    .replace(/\D/g, "");
  const text = encodeURIComponent(buildWhatsAppMessage(order));
  return `https://wa.me/${number}?text=${text}`;
}

function openReceipt(order) {
  const w = window.open("", "_blank");
  if (!w) {
    alert("Popup diblokir. Izinkan popup untuk mencetak nota.");
    return;
  }
  w.document.open();
  w.document.write(buildReceiptHtml(order));
  w.document.close();
}

statusArea.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-receipt]");
  if (!btn) return;
  const id = btn.getAttribute("data-receipt");
  const order = (latestStatusOrders || []).find(o => o.id === id);
  if (!order) return;
  openReceipt(order);
});
