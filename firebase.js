// Data layer: Firestore realtime (lintas perangkat).
// Fallback: jika firebaseConfig belum diisi, app akan berjalan mode lokal (localStorage).

import { firebaseConfig } from "./firebase-config.js";

const SEED = (window.seedProducts || (() => []));
const ensureSeedLocal = window.ensureSeed;
const getProductsLocal = window.getProducts;
const setProductsLocal = window.setProducts;
const getOrdersLocal = window.getOrders;
const setOrdersLocal = window.setOrders;
const readFileAsDataURL = window.readFileAsDataURL;
const getBusinessSettingsLocal = window.getBusinessSettings;
const setBusinessSettingsLocal = window.setBusinessSettings;
const pad6 = (n) => String(Number(n) || 0).padStart(6, "0");
function makeSerial(n) {
  return `FIDA-${pad6(n)}`;
}

function isFirebaseConfigured() {
  return firebaseConfig && typeof firebaseConfig.apiKey === "string" && !firebaseConfig.apiKey.startsWith("YOUR_");
}

export const MODE = isFirebaseConfigured() ? "firebase" : "local";

// ---------- Local mode (fallback) ----------
function subscribeProductsLocal(cb) {
  ensureSeedLocal?.();
  cb(getProductsLocal());
  const onStorage = (e) => {
    if (e.key === window.FIDA_STORAGE?.products) cb(getProductsLocal());
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function subscribeOrdersByIdLocal(orderId, cb) {
  ensureSeedLocal?.();
  const orders = getOrdersLocal();
  cb(orders.find(o => o.id === orderId) || null);
  const onStorage = (e) => {
    if (e.key === window.FIDA_STORAGE?.orders) {
      const o2 = (getOrdersLocal() || []).find(o => o.id === orderId) || null;
      cb(o2);
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function subscribeOrdersByWhatsAppLocal(whatsapp, cb) {
  ensureSeedLocal?.();
  const list = (getOrdersLocal() || []).filter(o => (o.customer?.whatsapp || "") === whatsapp);
  cb(list);
  const onStorage = (e) => {
    if (e.key === window.FIDA_STORAGE?.orders) {
      const list2 = (getOrdersLocal() || []).filter(o => (o.customer?.whatsapp || "") === whatsapp);
      cb(list2);
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function subscribeAllOrdersLocal(cb) {
  ensureSeedLocal?.();
  cb(getOrdersLocal());
  const onStorage = (e) => {
    if (e.key === window.FIDA_STORAGE?.orders) cb(getOrdersLocal());
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function subscribeBusinessSettingsLocal(cb) {
  ensureSeedLocal?.();
  cb(getBusinessSettingsLocal());
  const onStorage = (e) => {
    if (e.key === window.FIDA_STORAGE?.businessSettings) cb(getBusinessSettingsLocal());
  };
  const onCustom = () => cb(getBusinessSettingsLocal());
  window.addEventListener("storage", onStorage);
  window.addEventListener("fida_business_settings_changed", onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("fida_business_settings_changed", onCustom);
  };
}

async function createOrderLocal({ customer, schedule, payment, items, notes }) {
  ensureSeedLocal?.();
  const counterKey = "fida_order_counter_v1";
  const current = Number(localStorage.getItem(counterKey) || "0") || 0;
  const next = current + 1;
  localStorage.setItem(counterKey, String(next));
  const serialId = makeSerial(next);

  // Stock check & decrement (mirip implementasi sebelumnya)
  const products = getProductsLocal();
  const byId = new Map(products.map(p => [p.id, p]));
  for (const it of items) {
    const p = byId.get(it.productId);
    if (!p) throw new Error("Produk tidak ditemukan.");
    const stock = Number(p.stock) || 0;
    if ((Number(it.qty) || 0) > stock) throw new Error("Stok berubah. Silakan cek ulang keranjang.");
  }
  for (const it of items) {
    const p = byId.get(it.productId);
    p.stock = Math.max(0, (Number(p.stock) || 0) - (Number(it.qty) || 0));
    it.name = String(p.name || it.productId);
    it.price = Number(p.price) || 0;
  }
  setProductsLocal(products);

  const now = new Date();
  const order = {
    id: serialId,
    createdAtISO: now.toISOString(),
    createdAtLabel: window.formatTanggalWaktuID ? window.formatTanggalWaktuID(now) : now.toISOString(),
    customer,
    schedule,
    payment,
    items: items.map(x => ({
      productId: x.productId,
      name: x.name || x.productId,
      price: Number(x.price) || 0,
      qty: Number(x.qty) || 0,
    })),
    notes,
    status: "baru",
    paid: false,
  };
  const orders = getOrdersLocal();
  orders.unshift(order);
  setOrdersLocal(orders);
  return order;
}

async function updateOrderStatusLocal(orderId, status) {
  const orders = getOrdersLocal();
  const o = orders.find(x => x.id === orderId);
  if (!o) throw new Error("Order tidak ditemukan.");
  o.status = status;
  setOrdersLocal(orders);
}

async function updateOrderLocal(orderId, patch) {
  const orders = getOrdersLocal();
  const o = orders.find(x => x.id === orderId);
  if (!o) throw new Error("Order tidak ditemukan.");
  Object.assign(o, patch || {});
  setOrdersLocal(orders);
}

async function upsertProductsLocal(products) {
  setProductsLocal(products);
}

async function updateBusinessSettingsLocal(settings) {
  const current = getBusinessSettingsLocal();
  setBusinessSettingsLocal({ ...current, ...(settings || {}) });
  try { window.dispatchEvent(new Event("fida_business_settings_changed")); } catch {}
}

// ---------- Firebase mode ----------
let firebase = null;
let db = null;
let auth = null;

async function loadFirebase() {
  if (firebase) return firebase;
  const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js");
  const firestore = await import("https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js");
  const authMod = await import("https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js");
  const app = initializeApp(firebaseConfig);
  db = firestore.getFirestore(app);
  auth = authMod.getAuth(app);
  firebase = { ...firestore, ...authMod, app };
  return firebase;
}

export async function ensureSeedRemote() {
  if (MODE !== "firebase") return;
  const fb = await loadFirebase();
  const { collection, getDocs, limit, query, writeBatch, doc, serverTimestamp } = fb;

  const col = collection(db, "products");
  const snap = await getDocs(query(col, limit(1)));
  if (!snap.empty) return;

  const batch = writeBatch(db);
  const seed = SEED();
  for (const p of seed) {
    batch.set(doc(db, "products", p.id), {
      category: p.category,
      name: p.name,
      price: Number(p.price) || 0,
      stock: Number(p.stock) || 0,
      imageDataUrl: p.imageDataUrl || "",
      createdAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function subscribeProducts(cb) {
  if (MODE !== "firebase") return subscribeProductsLocal(cb);
  const fb = await loadFirebase();
  const { collection, onSnapshot } = fb;
  await ensureSeedRemote();
  const unsub = onSnapshot(collection(db, "products"), (snap) => {
    const products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    cb(products);
  });
  return unsub;
}

export async function upsertProducts(products) {
  if (MODE !== "firebase") return upsertProductsLocal(products);
  const fb = await loadFirebase();
  const { writeBatch, doc, serverTimestamp } = fb;
  const batch = writeBatch(db);
  for (const p of products) {
    batch.set(doc(db, "products", p.id), {
      category: p.category,
      name: p.name,
      price: Number(p.price) || 0,
      stock: Number(p.stock) || 0,
      imageDataUrl: p.imageDataUrl || "",
      updatedAt: serverTimestamp(),
    }, { merge: true });
  }
  await batch.commit();
}

export async function deleteProduct(productId) {
  if (!productId) return;
  if (MODE !== "firebase") {
    const products = getProductsLocal();
    setProductsLocal(products.filter(p => p.id !== productId));
    return;
  }
  const fb = await loadFirebase();
  const { doc, deleteDoc } = fb;
  await deleteDoc(doc(db, "products", productId));
}

export async function subscribeBusinessSettings(cb) {
  if (MODE !== "firebase") return subscribeBusinessSettingsLocal(cb);
  const fb = await loadFirebase();
  const { doc, onSnapshot, serverTimestamp, setDoc } = fb;
  const ref = doc(db, "settings", "business");
  await setDoc(ref, {
    ...window.FIDA_DEFAULTS?.businessSettings,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return onSnapshot(ref, (snap) => {
    cb({
      ...window.FIDA_DEFAULTS?.businessSettings,
      ...(snap.exists() ? snap.data() : {}),
    });
  });
}

export async function updateBusinessSettings(settings) {
  if (MODE !== "firebase") return updateBusinessSettingsLocal(settings);
  const fb = await loadFirebase();
  const { doc, setDoc, serverTimestamp } = fb;
  await setDoc(doc(db, "settings", "business"), {
    ...(settings || {}),
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function createOrder({ customer, schedule, payment, items, notes }) {
  if (MODE !== "firebase") return createOrderLocal({ customer, schedule, payment, items, notes });
  const fb = await loadFirebase();
  const { doc, collection, runTransaction, serverTimestamp } = fb;
  await ensureSeedRemote();

  const counterRef = doc(db, "meta", "orderCounter");
  let serialId = "";
  let orderRef = null;
  const nowISO = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    // Generate ID serial (atomic counter)
    const counterSnap = await tx.get(counterRef);
    const current = counterSnap.exists() ? (Number(counterSnap.data().seq) || 0) : 0;
    const next = current + 1;
    serialId = makeSerial(next);
    tx.set(counterRef, { seq: next, updatedAt: serverTimestamp() }, { merge: true });

    orderRef = doc(db, "orders", serialId);

    // cek stok & update
    for (const it of items) {
      const pRef = doc(db, "products", it.productId);
      const pSnap = await tx.get(pRef);
      if (!pSnap.exists()) throw new Error("Produk tidak ditemukan.");
      const stock = Number(pSnap.data().stock) || 0;
      const name = String(pSnap.data().name || it.productId);
      const price = Number(pSnap.data().price) || 0;
      const qty = Number(it.qty) || 0;
      if (qty > stock) throw new Error("Stok berubah. Silakan cek ulang keranjang.");
      tx.update(pRef, { stock: stock - qty, updatedAt: serverTimestamp() });
      it.name = name;
      it.price = price;
    }

    tx.set(orderRef, {
      createdAt: serverTimestamp(),
      createdAtClientISO: nowISO,
      customer,
      schedule,
      payment,
      items: items.map(x => ({
        productId: x.productId,
        name: x.name || x.productId,
        price: Number(x.price) || 0,
        qty: Number(x.qty) || 0,
      })),
      notes,
      status: "baru",
      paid: false,
    });
  });

  return { id: serialId };
}

export async function subscribeOrderById(orderId, cb) {
  if (MODE !== "firebase") return subscribeOrdersByIdLocal(orderId, cb);
  const fb = await loadFirebase();
  const { doc, onSnapshot } = fb;
  const unsub = onSnapshot(doc(db, "orders", orderId), (snap) => {
    cb(snap.exists() ? ({ id: snap.id, ...snap.data() }) : null);
  });
  return unsub;
}

export async function subscribeOrdersByWhatsApp(whatsapp, cb) {
  if (MODE !== "firebase") return subscribeOrdersByWhatsAppLocal(whatsapp, cb);
  const fb = await loadFirebase();
  const { collection, onSnapshot, query, where } = fb;
  const q = query(collection(db, "orders"), where("customer.whatsapp", "==", whatsapp));
  const unsub = onSnapshot(q, (snap) => {
    const orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    cb(orders);
  });
  return unsub;
}

export async function subscribeAllOrders(cb) {
  if (MODE !== "firebase") return subscribeAllOrdersLocal(cb);
  const fb = await loadFirebase();
  const { collection, onSnapshot } = fb;
  const unsub = onSnapshot(collection(db, "orders"), (snap) => {
    const orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    cb(orders);
  });
  return unsub;
}

export async function updateOrderStatus(orderId, status) {
  if (MODE !== "firebase") return updateOrderStatusLocal(orderId, status);
  const fb = await loadFirebase();
  const { doc, updateDoc, serverTimestamp } = fb;
  await updateDoc(doc(db, "orders", orderId), { status, updatedAt: serverTimestamp() });
}

export async function updateOrder(orderId, patch) {
  if (MODE !== "firebase") return updateOrderLocal(orderId, patch);
  const fb = await loadFirebase();
  const { doc, updateDoc, serverTimestamp } = fb;
  await updateDoc(doc(db, "orders", orderId), { ...(patch || {}), updatedAt: serverTimestamp() });
}

export function statusLabel(status) {
  switch (status) {
    case "baru": return "Baru";
    case "diproses": return "Diproses";
    case "sudah_jadi": return "Sudah jadi";
    case "siap_diantar": return "Siap diantar";
    default: return status || "-";
  }
}

export function isSudahJadi(status) {
  return status === "sudah_jadi" || status === "siap_diantar";
}

export function isSiapDiantar(status) {
  return status === "siap_diantar";
}

export async function signInAdmin(username, password) {
  if (MODE !== "firebase") {
    // mode lokal: cek dari daftar admin (bisa ditambah)
    const u = String(username || "").trim();
    const p = String(password || "");
    const admins = (window.getAdminUsers ? window.getAdminUsers() : []) || [];
    const ok = admins.some(a => a?.username === u && a?.password === p);
    if (ok) {
      // simpan session lokal agar admin page tetap bisa dipakai
      try { localStorage.setItem(window.FIDA_STORAGE?.adminSession || "fida_admin_session_v1", "1"); } catch {}
      // storage event tidak terpanggil pada tab yang sama, jadi pakai custom event
      try { window.dispatchEvent(new Event("fida_admin_auth_changed")); } catch {}
      return { ok: true };
    }
    throw new Error("Username atau password salah.");
  }
  const fb = await loadFirebase();
  const { signInWithEmailAndPassword } = fb;

  // Untuk memenuhi request "username: fidacookies", kita mapping ke email admin.
  // Buat user ini di Firebase Auth:
  // email: fidacookies@admin.local
  const u = String(username || "").trim();
  const email = u.includes("@") ? u : `${u}@admin.local`;
  await signInWithEmailAndPassword(auth, email, password);
  return { ok: true };
}

export async function createAdminUser(username, password) {
  if (MODE !== "firebase") {
    // mode lokal: simpan ke localStorage
    const u = String(username || "").trim();
    const pass = String(password || "");
    if (!u || !pass) throw new Error("Username/password tidak valid.");
    const admins = (window.getAdminUsers ? window.getAdminUsers() : []) || [];
    if (admins.some(a => a?.username === u)) throw new Error("Username sudah ada.");
    admins.push({ username: u, password: pass });
    window.setAdminUsers?.(admins);
    return { ok: true };
  }
  if (!username || !password) throw new Error("Username/password tidak valid.");

  // Buat user baru tanpa mengganggu session admin yang sedang login:
  // - buat secondary app + secondary auth
  const { initializeApp, getApp } = await import("https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js");
  const authMod = await import("https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js");
  const { getAuth, createUserWithEmailAndPassword, signOut } = authMod;

  let secondaryApp;
  try {
    secondaryApp = getApp("secondary");
  } catch {
    secondaryApp = initializeApp(firebaseConfig, "secondary");
  }
  const secondaryAuth = getAuth(secondaryApp);

  const u = String(username || "").trim();
  const email = u.includes("@") ? u : `${u}@admin.local`;
  await createUserWithEmailAndPassword(secondaryAuth, email, password);
  await signOut(secondaryAuth);
  return { ok: true };
}

export async function signOutAdmin() {
  if (MODE !== "firebase") {
    try { localStorage.removeItem(window.FIDA_STORAGE?.adminSession || "fida_admin_session_v1"); } catch {}
    try { window.dispatchEvent(new Event("fida_admin_auth_changed")); } catch {}
    return;
  }
  const fb = await loadFirebase();
  const { signOut } = fb;
  await signOut(auth);
}

export async function onAdminAuthChange(cb) {
  if (MODE !== "firebase") {
    const key = window.FIDA_STORAGE?.adminSession || "fida_admin_session_v1";
    const emit = () => cb(localStorage.getItem(key) === "1");
    emit();
    const onStorage = (e) => {
      if (e.key === key) emit();
    };
    const onCustom = () => emit();
    window.addEventListener("storage", onStorage);
    window.addEventListener("fida_admin_auth_changed", onCustom);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("fida_admin_auth_changed", onCustom);
    };
  }
  const fb = await loadFirebase();
  const { onAuthStateChanged } = fb;
  return onAuthStateChanged(auth, (user) => cb(!!user));
}

export { readFileAsDataURL };
