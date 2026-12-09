# Product Requirements Document (PRD): Carbon

| Atribut | Detail |
| :--- | :--- |
| **Nama Produk** | Carbon |
| **Versi** | 1.0 (MVP) |
| **Platform** | Desktop App (Electron — Frontend Web + Node.js) |
| **Sifat Aplikasi** | Local-First, Single-User, 0 API Key |
| **Role Pengguna App** | **1 Role Saja: Builder (Pengguna Tunggal)** — tanpa login, tanpa autentikasi, tanpa multi-user |
| **Target Pengguna** | Orang awam hingga orang tua (non-teknis), solo founder, atau *vibe coder* yang membangun aplikasi menggunakan AI coding agent (Gemini, Codex, Claude Code, dll.) |

---

## 1. Ringkasan Eksekutif

**Carbon** adalah aplikasi desktop perancangan arsitektur berbasis node 3 lapis (**Browser – Server – Database**) yang memungkinkan pengguna merancang alur aplikasi secara visual tanpa perlu membuka, menulis, atau mengatur file dokumentasi secara manual. Carbon menghadirkan tampilan bernuansa *Carbon Paper* (mode Terang) dan *Raw Carbon* (mode Gelap) yang tenang, presisi, serta ramah mata.

Setiap perubahan di kanvas disinkronkan secara otomatis (1 arah) ke folder proyek lokal pengguna dalam bentuk file konteks terstruktur (`PRD.md`, `GEMINI.md`, `AGENTS.md`, `ARCHITECTURE.md`, `SCHEMA.md`, serta aset gambar desain). Pengguna cukup menyalin prompt siap pakai (*per garis fitur* maupun *prompt desain*) lalu menempelkannya ke AI agent pilihan mereka.

---

## 2. Masalah, Tujuan, & Batasan Ruang Lingkup

### Masalah Utama
1. **Konteks tercecer di chat linear:** AI coding agent mudah halusinasi dan membuat kode yang tidak sinkron antara frontend, backend, hak akses, dan database.
2. **Hambatan teknis manajemen file:** Pengguna awam tidak terbiasa menulis Markdown, menjaga konsistensi nama Role, atau mengatur struktur folder proyek.
3. **Prompt borongan sulit dikontrol:** Meminta AI membangun seluruh aplikasi sekaligus menghasilkan kode berantakan dan sulit diuji.

### Tujuan MVP (Goals)
* Menghilangkan kebutuhan menyentuh file dokumentasi/Markdown secara manual.
* Menjamin konsistensi hak akses (Public/Private & Role) serta alur kerja lintas lapisan (Browser $\rightarrow$ Server $\rightarrow$ Database).
* Menyediakan alur desain UI tanpa Figma melalui generator prompt desain + tempel gambar (`Ctrl+V` PNG).
* Memecah eksekusi AI coding agent menjadi tugas kecil yang presisi (*vertical slice* per garis `Page -> Endpoint`).

### Di Luar Ruang Lingkup MVP (Non-Goals)
* **Tidak ada sistem akun/login/RBAC** pada aplikasi Carbon (murni 1 role lokal).
* **Tidak ada integrasi API Key / LLM internal** (0 API Key; murni *copy-paste* prompt).
* **Tidak ada sinkronisasi 2 arah** (membaca balik perubahan kode ke kanvas).
* **Tidak ada integrasi Figma API / Figma MCP**.
* **Tidak ada kolaborasi real-time multi-user** atau penyimpanan cloud.
* **Tidak ada pemetaan HTTP Method (`GET`/`POST`/`PUT`/`DELETE`) atau URL route manual** pada Node Endpoint (penentuan method dan route diserahkan ke AI coding agent).

---

## 3. Pengguna & Hak Akses (Single Role)

Aplikasi ini hanya memiliki **1 Role**:

* **Builder (Pengguna Tunggal)**
  * Membuka aplikasi langsung masuk ke daftar proyek (*Recent Projects* / pilih folder) atau kanvas tanpa layar login.
  * Memiliki akses penuh untuk memilih folder lokal, mengisi Setup PRD, membuat/mengedit/menghapus node dan garis, menempel gambar desain, menyalin prompt, serta menandai progres pengerjaan.

> **Catatan Penting (Pembedaan Role):**
> * **Role Aplikasi Carbon:** Hanya **1 Role** (`Builder`). Jangan membuat fitur registrasi, login, atau manajemen user untuk aplikasi Carbon ini.
> * **Role Proyek Target:** Di dalam tab *Setup PRD*, Builder dapat mendefinisikan daftar Role (misal: `Admin`, `Kasir`, `Pelanggan`) yang akan di-parse sebagai data referensi untuk *aplikasi yang sedang dirancang Builder*, bukan untuk aplikasi Carbon.

---

## 4. Alur Pengguna Utama (Core User Flow)

1. **Pilih Folder Proyek:** Builder memilih satu folder **kosong** di komputer lokal untuk proyek baru (atau membuka proyek Carbon yang sudah memiliki `.carbon/project.json` — maupun proyek lama `.vcm/project.json` — lewat pemilih folder maupun daftar *Recent Projects*). Jika folder yang dipilih tidak kosong dan bukan proyek Carbon, aplikasi menampilkan peringatan dan menolak inisialisasi.
2. **Isi Setup PRD:** Builder mengisi nama proyek target, deskripsi singkat, pilihan **Bahasa Output (`Indonesia` / `Inggris`)**, preferensi tech stack (opsional), tema & warna visual global, serta daftar Role proyek target.
3. **Rancang 3 Lapis Node (Kanvas Hybrid 3 Zona):**
   * Membuat **Node Page (Browser)**, mengisi deskripsi alur, dan mengatur akses (`Public` default, atau `Private`: `All Roles` / Role tertentu).
   * (Opsional) Membuat kotak **Bounded Context** di lapis Server, lalu menambahkan **Node Endpoint** (boleh di dalam `Bounded Context` maupun di luar / *unbounded*) beserta pilihan operasi **CRUD**, pengaturan akses (`Public` / `Private`), dan aturan prosesnya.
   * Membuat **Node Database** berisi entitas dan daftar kolomnya (tanpa perlu mengetik kolom sistem standar `id`, `created_at`, `updated_at`), serta menarik garis **Relasi Antar-Tabel** jika ada keterkaitan antar data.
   * Menarik **Garis Koneksi Alur**: `Page` $\rightarrow$ `Endpoint` atau `Page` $\rightarrow$ `Bounded Context` (pemetaan Server ke Database dilakukan otomatis oleh AI agent berdasarkan `SCHEMA.md`).
4. **Lengkapi Desain UI (Opsional):** Di dalam Node Page, Builder mengklik **"Salin Prompt Desain"**, menempelkannya ke AI desainer (Gemini/ChatGPT), lalu menempel (`Ctrl+V`) hasil PNG (bisa lebih dari satu gambar dari atas ke bawah) ke Node Page.
5. **Auto-Sync Otomatis:** Setiap perubahan langsung memperbarui file Markdown (`PRD.md`, `GEMINI.md`, `AGENTS.md`, `ARCHITECTURE.md`, `SCHEMA.md`) dan menyimpan gambar di `docs/designs/` pada folder proyek lokal.
6. **Eksekusi dengan AI Coding Agent:**
   * Di awal proyek, Builder mengklik **"Salin Prompt Bootstrap"** dan menempelkannya ke AI coding agent.
   * Untuk tiap fitur (*vertical slice*), Builder mengklik **1 Garis `Page -> Endpoint` atau `Page -> Bounded Context`**, mengklik **"Salin Prompt Fitur"**, menempelkannya ke AI agent, lalu menandai status garis menjadi **Done** setelah fitur selesai diuji.

---

## 5. Kebutuhan Fungsional (Functional Requirements)

### FR-01: Manajemen Proyek & Auto-Sync Folder Lokal (1 Arah)
* Builder dapat memilih direktori lokal sebagai *root* proyek melalui dialog native Electron atau membukanya kembali dari daftar **Recent Projects**.
* **Validasi Folder Ketat (*Strict Empty Check*):**
  * Folder proyek baru **wajib benar-benar kosong**.
  * Jika folder berisi file/folder apa pun dan tidak memiliki `.carbon/project.json` (atau `.vcm/project.json`), aplikasi wajib menampilkan peringatan dan menolak membuka/menimpa folder tersebut.
  * Jika folder sudah memiliki `.carbon/project.json` (atau `.vcm/project.json`), aplikasi langsung memuat kanvas proyek tersebut.
* Aplikasi menyimpan *state* internal kanvas pada `.carbon/project.json` agar proyek dapat dibuka kembali secara utuh (termasuk posisi node, koneksi, dan status progres).
* Setiap perubahan pada PRD, node, garis, atau gambar otomatis memperbarui file berikut secara *debounced* (tanpa tombol *export* manual) dalam bahasa sesuai pengaturan **Bahasa Output** proyek:
  * `PRD.md` — Ringkasan proyek target, tema visual, daftar Role, dan daftar halaman/fitur.
  * `GEMINI.md` & `AGENTS.md` — Aturan kerja AI coding agent, tech stack pilihan, dan instruksi wajib membaca `PRD.md`, `ARCHITECTURE.md`, `SCHEMA.md`, serta `.env.example` (`AGENTS.md` selalu digenerate otomatis sebagai standar lintas AI coding agent).
  * `ARCHITECTURE.md` — Pemetaan 3 lapis (`Browser` $\rightarrow$ `Bounded Context / Endpoint` $\rightarrow$ `Database`), tipe operasi CRUD, hak akses, dan peringatan jika ada ketidaksesuaian akses, dalam format teks terstruktur yang mudah dibaca LLM.
  * `SCHEMA.md` — Spesifikasi entitas, kolom (termasuk asumsi otomatis kolom sistem `id`, `created_at`, `updated_at`), relasi antar-tabel, dan referensi *database engine*.
  * `.env` & `.env.example` — Konfigurasi koneksi database asli disimpan **hanya** di `.env` (otomatis dimasukkan ke `.gitignore`), sedangkan struktur variabel tanpa kredensial ditulis ke `.env.example`.
  * `.gitignore` — Memastikan `.env`, `.env.local`, dan `.env.*.local` selalu diabaikan oleh Git sementara `.env.example` tetap diizinkan.
  * `docs/designs/{slug-halaman}-{3-angka-unik}-{urutan}.png` — Aset gambar desain dari setiap Node Page.

### FR-02: Tab Setup PRD (Pusat Komando)
* Menyediakan formulir sederhana berisi:
  * **Nama & Deskripsi Proyek Target**
  * **Bahasa Output (`Indonesia` / `Inggris`)** — menentukan bahasa isi seluruh file konteks tergenerate dan template prompt siap salin.
  * **Preferensi Tech Stack** (opsional/preset sederhana untuk ditulis ke `GEMINI.md` dan `AGENTS.md`)
  * **Tema & Gaya Visual Global** (warna utama, **mode tema aplikasi target: `Terang` / `Gelap` / `Keduanya`**, nuansa minimalis/modern/dll.)
  * **Daftar Role Proyek Target** (tambah, ubah, hapus; contoh: `Admin`, `Kasir`, `Pelanggan`)
  * **Konfigurasi Database (`.env`):** Pilihan engine (`PostgreSQL`, `MySQL`, `SQLite`, `MariaDB`, `MongoDB`), host, port, nama database, username, password, dan opsi SSL. Kredensial asli (`username` dan `password`) **tidak pernah** ditulis ke `.carbon/project.json`, `.env.example`, file Markdown, maupun prompt AI; prompt Bootstrap hanya menyertakan struktur `.env.example`.
* **Auto-Parse & Sinkronisasi Role:**
  * Setiap Role yang ditambahkan langsung tersedia sebagai pilihan pada opsi akses `Private` di semua Node Page dan Node Endpoint.
  * Jika nama Role diubah di PRD, seluruh node yang menggunakannya otomatis ikut terbarui.
  * Jika Role dihapus di PRD saat masih dipakai node, aplikasi memberi tahu node terdampak dan otomatis melepas Role tersebut dari node terkait.

### FR-03: Kanvas 3 Lapis Node (Layout Hybrid)
* **Layout Kanvas Hybrid:** Kanvas mendukung *pan & zoom* dengan **3 zona kolom tetap kiri-ke-kanan** (`Lapis 1: Browser` | `Lapis 2: Server` | `Lapis 3: Database`). Node dibatasi berada pada zona lapisannya agar arsitektur selalu terbaca dari kiri ke kanan, namun posisi X/Y di dalam masing-masing zona bebas diatur oleh Builder.

#### A. Lapis 1 — Browser (Node Page)
* **Atribut:**
  * Nama Halaman (wajib).
  * Deskripsi Alur & Interaksi (1 kolom deskripsi teks bebas).
  * **Hak Akses Halaman:**
    * Default: **`Public`** (dapat diakses tanpa login).
    * Dapat diubah menjadi **`Private`**, dengan pilihan **`All Roles`** (semua Role pada daftar PRD) atau **`Role tertentu`** (*multi-select* dari daftar Role PRD).
  * **Slot Gambar Desain Multi-Section:**
    * Mendukung `Ctrl+V` dari clipboard, *drag-and-drop*, atau pilih file gambar (dikonversi/disimpan sebagai `.png`).
    * Mendukung lebih dari 1 gambar berurutan (`01`, `02`, dst.) serta fitur urutkan ulang dan hapus.
    * Nama file di disk menggunakan pola `docs/designs/{slug-halaman}-{3-angka-unik}-{urutan}.png` (3 angka unik per Node Page mencegah bentrok nama jika ada halaman dengan nama sama/mirip).
    * Perubahan nama Node Page, penghapusan gambar, atau penghapusan Node Page otomatis merename/menghapus file terkait di `docs/designs/`.
* **Aksi Khusus:** Tombol **"Salin Prompt Desain"** (lihat FR-04).

#### B. Lapis 2 — Server (Bounded Context & Node Endpoint)
* **Group Box Bounded Context (Opsional):**
  * Wadah visual untuk mengelompokkan endpoint berdasarkan domain bisnis (contoh: *Bounded Context Produk*, *Bounded Context Stok*, *Bounded Context Transaksi*).
  * Nama Bounded Context otomatis diwariskan sebagai atribut *Domain / Bounded Context* bagi seluruh Node Endpoint di dalamnya.
  * Node Endpoint **boleh berada di dalam** kotak `Bounded Context` maupun **berdiri bebas di luar** (*unbounded/standalone*). Memindahkan Endpoint masuk/keluar kotak otomatis memperbarui atribut Domain-nya.
* **Node Endpoint:**
  * Nama Aksi / Endpoint (contoh: `Buat Transaksi`).
  * **Tipe Operasi CRUD:** Pilihan *multi-select* (`Create`, `Read`, `Update`, `Delete`) — **tanpa** input HTTP Method (`GET`/`POST`/`PUT`/`DELETE`) atau URL path, sehingga AI coding agent yang menentukan kontrak endpoint teknisnya.
  * **Hak Akses Endpoint:**
    * Default: **`Public`**.
    * Dapat diubah menjadi **`Private`**, dengan pilihan **`All Roles`** atau **`Role tertentu`** (*multi-select* dari daftar Role PRD).
  * Deskripsi proses bisnis, validasi/syarat, dan hasil yang diharapkan.

#### C. Lapis 3 — Database (Node Penyimpanan Data & Relasi)
* **Atribut Node Database:**
  * Nama Entitas / Tabel (contoh: `products`, `transactions`).
  * Daftar Field / Kolom (nama data & tipe sederhana ramah awam seperti `Teks`, `Angka`, `Desimal/Harga`, `Tanggal/Waktu`, `Ya/Tidak`, `Pilihan/Status`, `File/URL`).
  * **Kolom Sistem Otomatis:** Kolom standar (`id`, `created_at`, `updated_at`) diasumsikan otomatis ada pada setiap tabel di `SCHEMA.md` tanpa perlu diketik manual oleh Builder.
* **Relasi Antar-Tabel:**
  * Didefinisikan dengan **menarik garis antar-node Database** di Lapis 3, lalu memilih kalimat relasi dalam bahasa sehari-hari tanpa jargon *Primary/Foreign Key* (contoh: *"1 [Produk] punya banyak [Detail Transaksi]"*, *"Setiap [Transaksi] milik 1 [Pelanggan]"*, *"Banyak [Produk] bisa memiliki banyak [Kategori]"* untuk merepresentasikan `1:1`, `1:N`, dan `M:N`).

#### D. Garis Penghubung (Edges), Peringatan Akses, & Progress Tracker
* **Koneksi Valid:**
  1. `Node Page` $\rightarrow$ `Node Endpoint` (API Call / interaksi fitur — unit **Vertical Slice**).
  2. `Node Page` $\rightarrow$ `Bounded Context` (interaksi ke domain backend — unit **Vertical Slice** di mana AI agent merancang endpoint yang diperlukan secara otomatis).
  3. `Node Database` $\leftrightarrow$ `Node Database` (relasi antar-tabel).
  * *(Catatan: Tidak ada garis manual `Endpoint -> Database`; Lapis 3 difokuskan pada desain skema `SCHEMA.md` sehingga AI agent otomatis menentukan tabel yang dibaca/diubah.)*
* **Peringatan Ketidaksesuaian Hak Akses (*Role Mismatch Warning*):**
  * Jika `Node Page` dan `Node Endpoint` (atau Endpoint di dalam `Bounded Context` yang terhubung) memiliki aturan akses yang tidak selaras (mis. Page `Public` terhubung ke Endpoint `Private`, atau Page mengizinkan Role yang ditolak oleh Endpoint tersebut), aplikasi menampilkan **indikator peringatan visual non-blocking** pada garis/node terkait agar ketidaksinkronan tidak terbawa ke AI coding agent.
* **Status Progres (*Vertical Slice*):**
  * Menempel pada setiap garis **`Node Page` $\rightarrow$ `Node Endpoint`** dan **`Node Page` $\rightarrow$ `Bounded Context`** dengan 3 tahap yang dapat diubah Builder:
    * `To Do` (Abu-abu)
    * `In Progress` (Kuning/Biru)
    * `Done` (Hijau)
  * Garis relasi `Node Database` $\leftrightarrow$ `Node Database` tidak memiliki status progres.
* **Sorot Jalur (*Highlight*):**
  * Mengklik satu garis `Page` $\rightarrow$ `Endpoint` atau `Page` $\rightarrow$ `Bounded Context` akan menyorot Page sumber, target Server (Endpoint/Bounded Context beserta endpoint di dalamnya), dan meredupkan node lain yang tidak terlibat.

### FR-04: Generator Prompt Siap Salin (0 API Key)
Seluruh prompt mengikuti pilihan **Bahasa Output (`Indonesia` / `Inggris`)** di Setup PRD.

#### 1. Prompt Desain UI (di dalam Node Page)
* Menggabungkan secara otomatis:
  * Tema & Warna Global dari Setup PRD.
  * Nama Halaman, Hak Akses (`Public`/`Private` + Role), dan Deskripsi Alur dari Node Page.
  * Daftar elemen/aksi wajib yang ditarik otomatis dari semua Node Endpoint dan Bounded Context yang terhubung ke halaman tersebut (tetap dapat disalin meskipun Node Page belum terhubung ke Server).
* Menyediakan 2 mode toggle:
  * **Mode Gambar (PNG Full-Page):** Menginstruksikan AI desainer membuat mockup vertikal memanjang dari atas ke bawah agar tidak terpotong.
  * **Mode Preview Canvas (HTML):** Menginstruksikan AI desainer merender *mockup* HTML + Tailwind yang bisa di-scroll penuh untuk di-*screenshot* Builder lalu ditempel dengan `Ctrl+V`.

#### 2. Prompt Bootstrap Proyek (Global)
* Satu tombol global untuk menyalin prompt inisialisasi proyek: menginstruksikan AI coding agent membaca `GEMINI.md` / `AGENTS.md` dan `PRD.md`, menyiapkan struktur folder backend sesuai pembagian `Bounded Context` (serta modul umum untuk endpoint di luar Bounded Context), serta membangun skema awal database dari `SCHEMA.md` (termasuk kolom standar `id`, `created_at`, `updated_at` dan relasinya).

#### 3. Prompt Fitur Per Garis (*Vertical Slice*)
* Muncul saat Builder memilih satu garis **`Node Page` $\rightarrow$ `Node Endpoint`** maupun **`Node Page` $\rightarrow$ `Bounded Context`**.
* Prompt yang tersalin wajib memuat:
  * Instruksi membaca `GEMINI.md` / `AGENTS.md` dan `PRD.md`.
  * Path file gambar desain halaman secara berurutan jika ada (misal `docs/designs/halaman-kasir-482-01.png`, `02.png`).
  * Detail target Server:
    * Jika terhubung ke `Endpoint`: nama `Bounded Context` (jika ada), tipe operasi **CRUD** (tanpa memaksa HTTP Method/URL), deskripsi proses bisnis, dan aturan hak akses (`Public` atau `Private` Role).
    * Jika terhubung langsung ke `Bounded Context`: deskripsi domain beserta daftar endpoint yang sudah ada (jika ada), dan instruksi agar AI merancang/melengkapi endpoint yang dibutuhkan oleh alur Page tersebut.
  * Instruksi agar AI memetakan sendiri tabel & relasi database dari `SCHEMA.md` secara otomatis (menyertakan daftar tabel tersedia sebagai referensi).
  * Kriteria selesai: integrasi *end-to-end*, validasi hak akses sesuai Role, dan pembuatan *automated test*.

### FR-05: Tema Aplikasi (Gelap & Terang) & Leveling Panel Properti (Ramah Orang Awam / Orang Tua)
* **Toggle Tema Gelap & Terang (`Light` / `Dark` Mode):**
  * Builder dapat mengganti tampilan aplikasi Carbon antara **Mode Terang** (*Carbon Paper*) dan **Mode Gelap** (*Raw Carbon*) melalui tombol 1-klik pada layar awal maupun header workspace, dengan preferensi tersimpan otomatis di mesin lokal.
  * Kedua mode wajib menjaga kontras teks yang nyaman dibaca mata (standar aksesibilitas WCAG AA) baik untuk ruangan terang maupun gelap.
* **Leveling 3 Tingkat pada Panel Kanan Properti (*Progressive Disclosure*):**
  * Untuk mencegah kebingungan pada pengguna awam maupun orang tua, seluruh panel kanan properti node dan garis dibagi secara konsisten menjadi **3 tingkat hierarki visual bernomor**:
    1. **Level 1 — Wajib (Inti):** Identitas paling penting (mis. Nama Halaman, Nama Aksi, Nama Tabel) dengan kartu paling menonjol di paling atas.
    2. **Level 2 — Pengaturan:** Aturan utama (Hak Akses dengan penjelasan manusiawi *"Siapa saja bisa buka"* vs *"Harus login"*, operasi CRUD dengan arti `Tambah / Lihat / Ubah / Hapus`, kolom tabel, status progres).
    3. **Level 3 — Opsional & Aksi AI:** Pengaturan lanjutan (mis. Validasi/Hasil Diharapkan, pratinjau prompt teknis mentah) yang dapat dilipat (*collapsible*) serta tombol salin prompt AI.
  * **Tipografi & Zona Aman:** Menggunakan ukuran huruf dan label yang jelas, kalimat bantuan sehari-hari tanpa jargon membingungkan, serta meletakkan tombol **Hapus** di bagian paling bawah (*Zona Hapus*) agar tidak tertekan secara tidak sengaja.

---

## 6. Struktur Folder Output Proyek Target

Saat Builder memilih folder kosong `proyek-toko-ku/`, Carbon secara otomatis membuat dan menjaga struktur berikut:

```text
proyek-toko-ku/
├── .carbon/
│   └── project.json          # State internal kanvas Carbon (tanpa password/username DB)
├── .env                      # Kredensial database asli (otomatis di-ignore oleh .gitignore)
├── .env.example              # Template struktur variabel koneksi (aman untuk dibaca AI)
├── .gitignore                # Otomatis mengecualikan .env dari Git
├── PRD.md                    # Ringkasan app, tema visual, bahasa, daftar Role, daftar halaman
├── GEMINI.md                 # Instruksi sistem & aturan ngoding untuk AI agent
├── AGENTS.md                 # Mirror standar instruksi untuk lintas AI agent
├── ARCHITECTURE.md           # Pemetaan koneksi 3 lapis, CRUD, akses, & Bounded Context
├── SCHEMA.md                 # Skema entitas, kolom (+ auto id/timestamps), & relasi database
└── docs/
    └── designs/
        ├── halaman-kasir-482-01.png
        └── halaman-kasir-482-02.png
```

---

## 7. Kebutuhan Non-Fungsional (Non-Functional Requirements)

* **Native Desktop File Access (Electron):** Aplikasi berjalan sebagai Electron Desktop App dengan akses baca/tulis disk lokal secara penuh lintas OS tanpa perlu meminta izin folder ulang setiap aplikasi dibuka.
* **Offline-First & Privasi:** Seluruh data proyek, daftar *Recent Projects*, dan gambar tersimpan 100% di mesin lokal Builder tanpa transmisi ke server eksternal.
* **Responsivitas Auto-Sync:** Penulisan file ke disk menggunakan *debounce* (misal 300–500 ms) agar pengetikan dan penggeseran node tetap mulus tanpa *freeze*.
* **Terminologi Jelas, Ramah Orang Awam & Orang Tua (*Low Cognitive Load*):** UI memakai istilah yang jelas disertai penjelasan bahasa sehari-hari, ukuran huruf nyaman dibaca, kontras tinggi di mode Terang maupun Gelap, dan **leveling 3 tingkat pada panel properti** agar pengguna pemula tidak kewalahan melihat detail teknis sekaligus.
* **Integritas Data & Kebersihan File:** Penolakan ketat folder non-kosong (non-Carbon) saat inisialisasi proyek baru, serta penghapusan/rename otomatis file di `docs/designs/` saat gambar atau Node Page diubah atau dihapus agar tidak meninggalkan file sampah.

---

## 8. Kriteria Keberhasilan MVP (Acceptance Criteria)

MVP dinyatakan siap pakai apabila Builder dapat menyelesaikan skenario berikut tanpa membuka editor teks sama sekali:
- [ ] Memilih folder kosong lokal (serta melihat peringatan penolakan jika memilih folder non-kosong non-Carbon) dan melihat `.carbon/project.json`, `PRD.md`, `GEMINI.md`, `AGENTS.md`, `ARCHITECTURE.md`, dan `SCHEMA.md` terbuat otomatis.
- [ ] Mengatur **Bahasa Output** (`Indonesia`/`Inggris`) serta menambahkan Role di tab Setup PRD dan langsung memilihnya di pengaturan akses (`Public`/`Private`) pada Node Page & Node Endpoint, termasuk melihat peringatan saat akses Page dan Endpoint yang terhubung tidak sesuai.
- [ ] Menyusun minimal 1 Node Page, 1 Node Endpoint (di dalam `Bounded Context` maupun di luar) dengan pilihan operasi CRUD, dan 2 Node Database yang memiliki garis relasi antar-tabel di kanvas hybrid 3 zona, lalu menghubungkan `Page -> Endpoint -> Database`.
- [ ] Menyalin **Prompt Desain** dari Node Page, menempel (`Ctrl+V`) minimal 2 gambar desain yang tersimpan berurutan dengan pola `{slug}-{3-angka-unik}-{urutan}.png` di `docs/designs/`, dan memverifikasi file sampah ikut terhapus saat gambar atau halaman dihapus.
- [ ] Menyalin **Prompt Bootstrap** dan **Prompt Per Garis (`Page -> Endpoint`)** yang sudah memuat referensi path gambar, `Bounded Context`, operasi CRUD, Role, dan seluruh tabel database terkait.
- [ ] Mengubah status garis `Page -> Endpoint` atau `Page -> Bounded Context` menjadi **Done** dan melihat seluruh isi kanvas serta progresnya tersimpan saat aplikasi Electron ditutup lalu dibuka kembali (baik lewat pemilih folder maupun *Recent Projects*).
- [ ] Mengganti tampilan aplikasi antara **Mode Terang** dan **Mode Gelap**, serta melihat **Panel Properti** kanan tersusun rapi dalam 3 tingkat hierarki (`1. Wajib`, `2. Pengaturan`, `3. Opsional / Aksi AI`) dengan penjelasan bahasa sehari-hari yang mudah dipahami pengguna awam maupun orang tua.

---

## 9. Keputusan Arsitektur & Desain yang Ditetapkan (Terkunci)

- [x] **UX Lapis 3 (Database):** Builder menarik garis antar-node Database dan memilih kalimat relasi non-jargon (1-to-1, 1-to-Many, Many-to-Many), sementara kolom standar (`id`, `created_at`, `updated_at`) otomatis diasumsikan ada di `SCHEMA.md`.
- [x] **Layout Kanvas:** Menggunakan **Hybrid (Pan & Zoom dengan 3 zona kolom tetap kiri-ke-kanan: Browser | Server | Database)** agar rapi per lapisan dan tetap fleksibel.
- [x] **Platform & Tech Stack Carbon:** Dibangun sebagai **Desktop App berbasis Electron** (Frontend Web + Node.js) untuk akses file system lokal penuh lintas OS.
