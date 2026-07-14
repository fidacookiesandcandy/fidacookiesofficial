// Konfigurasi Firebase
// 1) Buat project Firebase
// 2) Aktifkan Firestore Database
// 3) (Untuk admin login) aktifkan Authentication → Email/Password
// 4) Isi object di bawah dari Firebase Console → Project settings → Your apps (Web app)
//
// Catatan: file ini memang berisi key publik (normal untuk web app).
// Keamanan akses diatur lewat Firestore Security Rules + Firebase Auth.

export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};

