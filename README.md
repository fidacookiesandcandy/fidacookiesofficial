# Fida Candy & Cookies — Web Pemesanan (PO)

Ini adalah web sederhana (tanpa backend) untuk:
- **Customer**: melihat menu, memasukkan produk ke keranjang, lalu membuat **pre-order (PO)**.
- **Admin**: login untuk **update stok**, **upload gambar** tiap produk, mengubah **status pesanan** (realtime), serta melihat daftar order.

## Cara menjalankan
1. Buka file **`index.html`** untuk laman pemesanan.
2. Buka file **`admin.html`** untuk laman admin.

Jika ingin menjalankan sebagai website lokal:
- Jalankan server statis (contoh): `python3 -m http.server 8000` di folder ini, lalu buka `http://localhost:8000/`.
Atau jalankan server Node (cocok untuk Railway):
- `npm install`
- `npm start` (default port 3000)

## Login Admin
- Username: **fidacookies**
- Password: **co0kie5**

## Mode Realtime (lintas perangkat) — Firebase (Recommended)
Web ini mendukung realtime lintas perangkat via **Firebase Firestore**.

### 1) Setup Firebase
1. Buat project di Firebase Console.
2. Aktifkan **Firestore Database**.
3. Aktifkan **Authentication → Email/Password**.
4. Buat user admin di Authentication:
   - **Email:** `fidacookies@admin.local`
   - **Password:** `co0kie5`
   > Di UI admin tetap login pakai username `fidacookies`, tapi sistem memetakan ke email di atas.

### 2) Isi konfigurasi
Edit file **`firebase-config.js`** dan isi sesuai config web app dari Firebase:
- Firebase Console → Project settings → Your apps (Web app) → config

### 3) Security Rules (wajib untuk produksi)
Minimal yang direkomendasikan:
- **Hanya admin yang bisa write** (update stok, upload gambar, update status order)
- Customer hanya boleh **membuat order** dan **membaca produk**

Karena aturan keamanan bisa berbeda-beda, atur Firestore Rules di Firebase Console sesuai kebutuhan bisnis Anda.

## Status pesanan
Admin bisa mengubah status:
**Baru → Diproses → Sudah jadi → Siap diantar**

## Pembayaran
Admin dapat memberi tanda:
- **Sudah bayar / Belum bayar**
yang akan terlihat oleh customer pada fitur cek status dan di nota.

## Produk & harga
- Produk memiliki field **harga** dan **stok**.
- Customer akan melihat **subtotal** dan **total otomatis** saat menambah ke keranjang.
- Admin bisa menambah produk baru (kategori, nama, harga, stok, gambar) dari halaman admin.

Customer dapat cek status secara realtime melalui:
- ID Order, atau
- No. WhatsApp

## Catatan penting
- Jika **Firebase belum dikonfigurasi**, aplikasi otomatis jalan di **mode lokal (demo)** (data di `localStorage` browser).
- Upload gambar produk & bukti transfer saat ini disimpan sebagai **data URL (base64)**. Untuk produksi skala besar, sebaiknya pakai **Firebase Storage** agar tidak cepat penuh.

## Deploy via GitHub + Railway
### A) GitHub (repo)
1. Buat repository baru di GitHub.
2. Upload/push folder project ini (termasuk `package.json` dan `server.js`).

### B) Railway
1. Railway → **New Project** → **Deploy from GitHub repo**.
2. Railway akan mendeteksi Node.js otomatis.
3. Pastikan build berhasil, lalu buka domain yang diberikan Railway.

Catatan: Firebase tetap dipakai sebagai database realtime, Railway hanya untuk hosting web-nya.

## Tambah akun admin (fitur admin)
Di halaman admin terdapat menu **Kelola Admin** untuk membuat admin baru.
- Username baru → akan menjadi email: `username@admin.local`
- Password minimal 6 karakter (aturan Firebase)
