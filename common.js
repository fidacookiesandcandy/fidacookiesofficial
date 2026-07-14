// Shared data + helpers (localStorage persistence)

// IMPORTANT: karena halaman admin/customer menggunakan ES Module, konstanta harus ditempel ke window
window.FIDA_STORAGE = {
  products: "fida_products_v1",
  orders: "fida_orders_v1",
  adminSession: "fida_admin_session_v1",
  adminUsers: "fida_admin_users_v1",
  businessSettings: "fida_business_settings_v1",
};

window.FIDA_ADMIN = {
  username: "fidacookies",
  password: "co0kie5",
};

window.FIDA_CONTACT = {
  whatsapp: "085727074901",
};

window.FIDA_DEFAULTS = {
  businessSettings: {
    storeName: "Fida Candy & Cookies",
    logoDataUrl: "",
    transferNumber: "",
    transferName: "",
    address: "",
    copyrightText: "© 2026 rel_drian",
    promoBanners: [],
  },
};

function seedProducts() {
  return [
    // Cookies (Kue kering)
    { id: "cookies-nastar", category: "Cookies (Kue kering)", name: "Nastar", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cookies-castengel", category: "Cookies (Kue kering)", name: "Castengel", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cookies-putri-salju", category: "Cookies (Kue kering)", name: "Putri Salju", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cookies-coklat", category: "Cookies (Kue kering)", name: "Cookies Coklat", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cookies-palm-cheese", category: "Cookies (Kue kering)", name: "Palm Cheese", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cookies-sagu-keju", category: "Cookies (Kue kering)", name: "Sagu Keju", price: 0, stock: 10, imageDataUrl: "" },

    // Cake (Kue / Bolu-boluan)
    { id: "cake-brownies", category: "Cake (Kue / Bolu-boluan)", name: "Brownies", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cake-cookies-bar", category: "Cake (Kue / Bolu-boluan)", name: "Cookies Bar", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cake-bolu-pisang-kukus", category: "Cake (Kue / Bolu-boluan)", name: "Bolu Pisang (Kukus)", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cake-banana-bread", category: "Cake (Kue / Bolu-boluan)", name: "Banana Bread (Panggang)", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cake-bolu-tape", category: "Cake (Kue / Bolu-boluan)", name: "Bolu Tape", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cake-bolu-ketan-hitam", category: "Cake (Kue / Bolu-boluan)", name: "Bolu Ketan Hitam", price: 0, stock: 10, imageDataUrl: "" },
    { id: "cake-bolu-lapis-keju", category: "Cake (Kue / Bolu-boluan)", name: "Bolu Lapis Keju", price: 0, stock: 10, imageDataUrl: "" },

    // Puding
    { id: "puding-cincau-capucino", category: "Puding", name: "Puding Cincau Capucino", price: 0, stock: 10, imageDataUrl: "" },

    // Minuman
    { id: "minuman-pudod", category: "Minuman", name: "Pudod (Puding Sedot Kopi Jelly)", price: 0, stock: 10, imageDataUrl: "" },
    { id: "minuman-kopi-susu", category: "Minuman", name: "Kopi Susu Gula Aren", price: 0, stock: 10, imageDataUrl: "" },
  ];
}

function ensureSeed() {
  const existing = localStorage.getItem(window.FIDA_STORAGE.products);
  if (!existing) {
    localStorage.setItem(window.FIDA_STORAGE.products, JSON.stringify(seedProducts()));
  }
  const existingOrders = localStorage.getItem(window.FIDA_STORAGE.orders);
  if (!existingOrders) {
    localStorage.setItem(window.FIDA_STORAGE.orders, JSON.stringify([]));
  }

  // daftar admin tambahan (untuk mode lokal)
  const existingAdmins = localStorage.getItem(window.FIDA_STORAGE.adminUsers);
  if (!existingAdmins) {
    localStorage.setItem(
      window.FIDA_STORAGE.adminUsers,
      JSON.stringify([{ username: window.FIDA_ADMIN.username, password: window.FIDA_ADMIN.password }])
    );
  }

  const existingSettings = localStorage.getItem(window.FIDA_STORAGE.businessSettings);
  if (!existingSettings) {
    localStorage.setItem(
      window.FIDA_STORAGE.businessSettings,
      JSON.stringify(window.FIDA_DEFAULTS.businessSettings)
    );
  }
}

function getProducts() {
  ensureSeed();
  try {
    return JSON.parse(localStorage.getItem(window.FIDA_STORAGE.products)) || [];
  } catch {
    return seedProducts();
  }
}
function setProducts(products) {
  localStorage.setItem(window.FIDA_STORAGE.products, JSON.stringify(products));
}

function getOrders() {
  ensureSeed();
  try {
    return JSON.parse(localStorage.getItem(window.FIDA_STORAGE.orders)) || [];
  } catch {
    return [];
  }
}
function setOrders(orders) {
  localStorage.setItem(window.FIDA_STORAGE.orders, JSON.stringify(orders));
}

function getAdminUsers() {
  ensureSeed();
  try {
    return JSON.parse(localStorage.getItem(window.FIDA_STORAGE.adminUsers)) || [];
  } catch {
    return [{ username: window.FIDA_ADMIN.username, password: window.FIDA_ADMIN.password }];
  }
}
function setAdminUsers(admins) {
  localStorage.setItem(window.FIDA_STORAGE.adminUsers, JSON.stringify(admins || []));
}

function getBusinessSettings() {
  ensureSeed();
  try {
    return {
      ...window.FIDA_DEFAULTS.businessSettings,
      ...(JSON.parse(localStorage.getItem(window.FIDA_STORAGE.businessSettings)) || {}),
    };
  } catch {
    return { ...window.FIDA_DEFAULTS.businessSettings };
  }
}
function setBusinessSettings(settings) {
  const next = {
    ...window.FIDA_DEFAULTS.businessSettings,
    ...(settings || {}),
  };
  localStorage.setItem(window.FIDA_STORAGE.businessSettings, JSON.stringify(next));
}

function formatTanggalWaktuID(date) {
  const dt = date instanceof Date ? date : new Date(date);
  // Contoh: Kamis, 21 Mei 2026 05.38
  const s = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
  // Perapihan: beberapa browser menggunakan ":"; kita pakai "." untuk jam (umum Indonesia)
  return s.replace(":", ".");
}

function uid(prefix = "id") {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// expose helper ke window untuk modul
window.getAdminUsers = getAdminUsers;
window.setAdminUsers = setAdminUsers;
window.getBusinessSettings = getBusinessSettings;
window.setBusinessSettings = setBusinessSettings;
