# Carbon 101

> **Konsep Utama:** Aplikasi desktop (Electron) perancangan software berbasis node 3 lapis (**Browser – Server – Database**) yang menerjemahkan alur visual menjadi file konteks terstruktur (`PRD.md`, `GEMINI.md`, `AGENTS.md`, `ARCHITECTURE.md`, `SCHEMA.md`, aset desain) dan prompt siap pakai untuk AI coding agent (Gemini, Codex, Claude Code, dll.).

---

## 1. Masalah yang Diselesaikan

Saat orang awam (maupun developer) melakukan *vibe coding* menggunakan AI agent lewat chat linear, sering muncul tiga masalah utama:
1. **AI mudah halusinasi & lupa konteks** — Struktur database, hak akses, dan tampilan halaman sering tidak sinkron karena instruksi tercecer di riwayat chat.
2. **Hambatan teknis file & folder** — Pengguna tidak perlu membuka editor kode, menulis Markdown manual, atau mengelola struktur folder spesifikasi proyek.
3. **Prompt terlalu borongan** — Menyuruh AI membuat seluruh aplikasi dalam satu prompt sering menghasilkan kode berantakan dan sulit diuji.

**Solusi:** Memisahkan urusan *merancang alur* dari urusan *mengelola file*. User cukup menyusun blok visual di kanvas; aplikasi otomatis menyinkronkan seluruh dokumentasi proyek di belakang layar.

---

## 2. Prinsip Inti (MVP)

| Prinsip | Penjelasan |
| :--- | :--- |
| **Ramah Orang Awam & Orang Tua** | Tersedia **Mode Terang & Gelap** kontras tinggi, bahasa sehari-hari yang jelas, dan panel properti kanan bertingkat (**Level 1 Wajib → Level 2 Pengaturan → Level 3 Opsional/AI**) agar tidak membingungkan. |
| **0 API Key (Copy-Paste First)** | Aplikasi tidak membutuhkan biaya API atau konfigurasi kunci AI. User menyalin prompt siap pakai ke AI agent atau AI desainer yang sudah mereka gunakan. |
| **1-Way Sync (Kanvas → File)** | Kanvas adalah *Single Source of Truth* untuk desain dan spesifikasi. Perubahan kanvas otomatis memperbarui file proyek tanpa kompleksitas sinkronisasi balik dari kode. |
| **Vertical Slice Prompting** | Eksekusi AI dipecah per jalur fitur (`Page → Endpoint` beserta seluruh Database terhubung), bukan borongan satu aplikasi sekaligus. |

---

## 3. Pusat Komando: Setup PRD

Sebelum mulai menggambar node di kanvas, user mengisi formulir sederhana pada tab **Setup PRD**:
* **Identitas & Tujuan Aplikasi:** Nama proyek dan ringkasan fungsi utama.
* **Bahasa Output:** Pilihan bahasa (`Indonesia` / `Inggris`) untuk seluruh file Markdown tergenerate dan template prompt.
* **Tema & Gaya Visual Global:** Warna utama, mode tema (`Terang` / `Gelap` / `Keduanya`), dan gaya UI agar hasil desain antar-halaman tetap konsisten.
* **Daftar Role (Hak Akses):** Contoh: `Admin`, `Kasir`, `Pelanggan`.

> **Mekanisme Auto-Parse Role & Peringatan Akses:** Daftar Role di PRD otomatis tersedia pada pengaturan akses `Private` di Node Page dan Node Endpoint (yang secara default bernilai `Public`). Jika Node Page dan Node Endpoint yang terhubung memiliki aturan akses yang tidak cocok, aplikasi langsung menampilkan **peringatan visual**.

---

## 4. Arsitektur 3 Lapis Node (Kanvas Hybrid 3 Zona)

Kanvas menggunakan tata letak **Hybrid** (*pan & zoom* dengan 3 zona tetap dari kiri ke kanan):

```text
[ Lapis 1: BROWSER ] ──( Page → Endpoint / Bounded Context )──> [ Lapis 2: SERVER ]       [ Lapis 3: DATABASE (SCHEMA.md) ]
   Halaman / Page                                            Bounded Context & Endpoint    Tabel, Kolom, & Relasi (Auto-mapped AI)
```

### Lapis 1: Browser (Node Page)
Merepresentasikan layar yang dilihat dan diklik oleh pengguna akhir.
* **Atribut Node:**
  * Nama halaman (contoh: `Halaman Kasir`)
  * 1 kolom deskripsi singkat alur & interaksi penting
  * Hak akses halaman: default **`Public`**, atau **`Private`** (`All Roles` / Role tertentu dari PRD)
  * Slot gambar desain UI (PNG)
* **Output untuk AI:** Spesifikasi halaman, aturan akses, *user flow*, dan referensi visual.

### Lapis 2: Server (Bounded Context & Node Endpoint)
Menggunakan konsep **Bounded Context** untuk mengelompokkan endpoint per domain bisnis agar struktur backend rapi dan modular.
* **Group Box Bounded Context (Opsional):** Kotak pengelompokan domain, misalnya *Bounded Context Produk*, *Bounded Context Stok*, atau *Bounded Context Transaksi*. Node Endpoint boleh berada di dalam kotak maupun di luar (*unbounded/standalone*).
* **Node Endpoint:**
  * Nama aksi (contoh: `Buat Transaksi`)
  * Tipe operasi **CRUD** (*multi-select*: `Create`, `Read`, `Update`, `Delete`) — **tanpa** memetakan HTTP Method (`GET`/`POST`/dll.) atau URL route agar AI coding agent menentukannya secara optimal
  * Hak akses endpoint: default **`Public`**, atau **`Private`** (`All Roles` / Role tertentu dari PRD)
  * Deskripsi proses, aturan bisnis, dan hasil yang diharapkan
  * Domain/Bounded Context *(otomatis mengikuti kotak induknya jika berada di dalam Bounded Context)*
* **Output untuk AI:** Pemecahan folder backend per Bounded Context, logika bisnis, kontrak operasi CRUD, dan validasi otorisasi.

### Lapis 3: Database (Node Penyimpanan Data & Relasi)
Merepresentasikan data yang disimpan permanen oleh sistem.
* **Atribut Node:** Nama entitas/tabel (contoh: `products`, `orders`), dan daftar field/kolom dengan tipe data sederhana ramah awam. Kolom sistem standar (`id`, `created_at`, `updated_at`) otomatis diasumsikan ada di `SCHEMA.md` tanpa perlu diinput manual.
* **Relasi Antar-Tabel:** Dibuat dengan menarik garis antar-node Database dan memilih kalimat relasi awam (mis. *"1 Produk punya banyak Detail Transaksi"*).
* **Output untuk AI:** Skema tabel, tipe data, kolom sistem standar, dan relasi database.

---

## 5. Alur Desain UI Tanpa Figma

Karena target pengguna awam tidak menguasai Figma—dan integrasi seperti Figma MCP memiliki batasan kuota, setup, serta ketergantungan pada kerapian *Auto Layout*—referensi visual difokuskan pada **gambar (PNG)** hasil AI desainer maupun *screenshot* referensi.

### A. Tombol "Salin Prompt Desain" di Node Page
Setiap Node Page menyediakan generator prompt desain yang otomatis menggabungkan:
1. **Tema & Warna Global** dari PRD.
2. **Nama, Hak Akses, & Deskripsi Alur Halaman** dari Node Page.
3. **Daftar Elemen Wajib** yang ditarik otomatis dari garis yang terhubung ke Node Endpoint (misalnya jika terhubung ke `Buat Transaksi`, tombol *Bayar* otomatis masuk ke prompt; tetap bisa disalin meski belum terhubung ke Endpoint).

**Contoh Prompt Desain yang Dihasilkan:**
```text
Buatkan desain UI web full-page vertikal (memanjang dari atas ke bawah, rasio portrait/tinggi) untuk halaman "Halaman Kasir" (Akses: Private — Role: Kasir).
Gunakan gaya desain [Tema & Warna dari PRD].
Alur & Interaksi Halaman:
[Isi kolom deskripsi alur Node Page]

Pastikan elemen/aksi berikut tampil lengkap dari atas sampai bawah tanpa ada yang terpotong:
- Aksi "Ambil Daftar Produk" & "Buat Transaksi" (tampilkan daftar produk, keranjang, ringkasan total, dan tombol bayar).
Gunakan teks Bahasa Indonesia yang jelas dan mudah dibaca.
```

> **Opsi Mode Preview Canvas:** Tersedia toggle prompt untuk meminta AI merender *mockup* dalam bentuk **Preview Canvas (HTML + Tailwind)** bagi halaman yang sangat panjang agar bisa di-scroll penuh tanpa typo teks, lalu di-*screenshot* dan ditempel (`Ctrl+V`) ke node.

### B. Slot Gambar Tumpuk (Multi-Section PNG)
Jika satu halaman terlalu panjang untuk dimuat dalam satu gambar, Node Page mendukung penempelan (`Ctrl+V`), *drag-and-drop*, maupun pilih file untuk **beberapa gambar secara berurutan** (Atas → Tengah → Bawah). File otomatis tersimpan berurutan (`{slug}-{3-angka-unik}-{urutan}.png`) dan ikut terhapus otomatis jika gambar atau halaman dihapus.

---

## 6. Mekanisme Auto-Sync Folder Lokal (1 Arah)

User memilih satu folder proyek **kosong** di komputer untuk proyek baru (aplikasi memberi peringatan dan menolak jika folder non-kosong dan bukan proyek Carbon), atau membuka proyek Carbon yang sudah ada (termasuk lewat *Recent Projects*). Setiap perubahan di kanvas langsung memperbarui isi folder tanpa user perlu menyentuh file secara manual:

```text
proyek-aplikasi/
├── .carbon/
│   └── project.json          # State internal kanvas Carbon
├── PRD.md                    # Ringkasan app, tema visual, bahasa, daftar Role, & daftar fitur
├── GEMINI.md                 # Aturan main AI agent, tech stack, & instruksi baca spek
├── AGENTS.md                 # Mirror standar lintas AI coding agent (selalu digenerate)
├── ARCHITECTURE.md           # Peta koneksi 3 lapis, CRUD, akses, & Bounded Context
├── SCHEMA.md                 # Spesifikasi tabel (+ auto id/timestamps) & relasi database
└── docs/
    └── designs/
        ├── halaman-kasir-482-01.png
        └── halaman-kasir-482-02.png
```

---

## 7. Sistem Salin Prompt (Coding Agent)

Agar AI agent bekerja terukur dan tidak kewalahan, penyalinan prompt mengikuti **Bahasa Output** proyek dan dibagi menjadi dua mode:

### 1. Mode Bootstrap (Inisialisasi)
Digunakan sekali di awal proyek untuk menyuruh AI membaca `GEMINI.md` / `AGENTS.md` dan `PRD.md`, menyiapkan struktur folder proyek sesuai pembagian `Bounded Context`, serta membuat skema awal database dari `SCHEMA.md`.

### 2. Mode Per Garis (*Vertical Slice*) — Fitur Utama
User mengklik satu **garis `Page → Endpoint` atau `Page → Bounded Context`** di kanvas:
`1 Halaman (Browser)` → `1 Endpoint atau Bounded Context (Server)` → `Auto-map Database via SCHEMA.md`

Aplikasi menyorot jalur tersebut dan menyalin prompt atomik yang siap ditempel ke AI coding agent:

```text
Kerjakan vertical slice fitur "Buat Transaksi" dari halaman "Halaman Kasir".
Baca aturan proyek di GEMINI.md / AGENTS.md dan konteks lengkap di PRD.md, ARCHITECTURE.md, serta SCHEMA.md.

Lingkup Pekerjaan:
- Frontend (Page): "Halaman Kasir" (Akses: Private — Role: Kasir; ikuti urutan desain pada docs/designs/halaman-kasir-482-01.png dan 02.png)
- Backend (Endpoint): "Buat Transaksi" pada Bounded Context "Transaksi" (Operasi CRUD: Create, Update; Akses: Private — Role: Kasir)
- Database (Otomatis oleh AI dari SCHEMA.md): Tentukan sendiri tabel & relasi dari SCHEMA.md yang perlu dibaca/diperbarui (tabel tersedia: orders, products)

Kriteria Selesai:
1. Integrasi end-to-end berjalan sesuai alur.
2. Validasi hak akses sesuai Role yang ditentukan.
3. Buatkan automated test untuk memverifikasi alur ini.
```

### Visual Progress Tracker
Setiap garis `Page → Endpoint` maupun `Page → Bounded Context` memiliki 3 status warna: **Abu-abu** (*To Do*), **Kuning/Biru** (*In Progress*), dan **Hijau** (*Done*). Setelah fitur pada satu garis selesai dikerjakan dan lulus uji, user menandai garis tersebut sehingga kanvas sekaligus berfungsi sebagai papan progres proyek.

---

## 8. Keputusan Arsitektur MVP (Terkunci)

Keputusan desain utama yang telah ditetapkan untuk implementasi MVP:
- [x] **UX Lapis 3 (Database):** Menarik garis antar-node Database dan memilih kalimat relasi awam tanpa jargon teknis (*Primary/Foreign Key*), dengan asumsi otomatis kolom sistem (`id`, `created_at`, `updated_at`) di `SCHEMA.md`.
- [x] **Layout Kanvas:** Menggunakan **Hybrid (Pan & Zoom dengan 3 zona tetap dari kiri ke kanan: Browser | Server | Database)** agar alur tetap rapi namun fleksibel.
- [x] **Platform & Tech Stack MVP:** Dibangun sebagai **Desktop App berbasis Electron** (akses file system lokal mulus lintas OS tanpa reset izin folder).

---

## 9. Lisensi & Atribusi

Proyek ini dirilis di bawah lisensi **Apache License 2.0** ([LICENSE](./LICENSE)) dengan berkas atribusi wajib ([NOTICE](./NOTICE)).

Siapa pun bebas menggunakan, memodifikasi, dan mendistribusikan ulang proyek ini (baik untuk keperluan pribadi maupun komersial), **dengan syarat wajib tetap mencantumkan atribusi (mention)** kepada:
- **Carbon**
- **Derza Andreas**

Sesuai ketentuan Section 4(c) dan 4(d) pada Apache License 2.0, setiap distribusi ulang maupun karya turunan (*Derivative Works*) wajib mempertahankan pemberitahuan hak cipta serta isi berkas `NOTICE` di dalam kode sumber, dokumentasi, atau tampilan kredit aplikasi.
