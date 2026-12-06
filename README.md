# BrezzSMP Season 6

Website BrezzSMP Season 6 dengan backend Discord Bot Node.js. Website tetap statis dan dipublikasikan melalui GitHub Pages. Bot menjalankan HTTP API dan menggunakan private Discord channels sebagai penyimpanan utama laporan dan notifikasi pesanan.

## Struktur

```text
BrezzSMP-Season-6/
├── index.html
├── bot/
│   ├── package.json
│   ├── package-lock.json
│   ├── .env.example
│   └── src/
│       ├── index.js
│       ├── config.js
│       ├── bot.js
│       ├── api.js
│       ├── reportManager.js
│       ├── orderManager.js
│       ├── ticketManager.js
│       ├── scheduler.js
│       ├── storage.js
│       ├── permissions.js
│       ├── validation.js
│       ├── interactionHandlers.js
│       └── events/ready.js
├── .github/workflows/validate.yml
├── .gitignore
└── .nojekyll
```

## Arsitektur dan batasan

- GitHub Pages hanya meng-host `index.html`; ia tidak menjalankan Node.js.
- Bot harus berjalan sebagai proses Node.js persisten pada VPS atau layanan hosting Node.js yang mendukung proses 24/7 dan port HTTP publik.
- Discord private report channel adalah sumber data laporan. Status dan timestamp disimpan sebagai metadata terstruktur pada footer embed pesan bot. Bot memuat ulang metadata tersebut saat startup dan menjadwalkan ulang penghapusan ticket `DONE`.
- Private order channel menerima notifikasi pesanan. Order ID acak berentropi tinggi disiapkan oleh API sebelum QR preview ditampilkan dan dipakai kembali saat submit. Reservasi order ID berlaku 15 menit. Notifikasi pesanan bukan bukti pembayaran dan tidak mengubah status menjadi PAID.
- Tidak ada Supabase, Firebase, Cloudflare Worker, atau database eksternal.
- Discord bukan database relasional. Hindari menghapus/mengedit embed bot secara manual. Penghapusan manual pesan aktif membuat isi laporan tidak dapat dipulihkan dari Discord; cache publik direkonsiliasi setiap 60 detik dan scheduler menangani pesan DONE yang sudah hilang dengan aman. Rate limit Discord tetap berlaku.
- API publik hanya mengembalikan ticket ID, kategori, status, timestamp, dan keputusan yang boleh dilihat pelapor. Nama pelapor, bukti, deskripsi lengkap, dan detail staff tetap di private Discord channel.
- Rate limit API berjalan di memori proses. Restart bot mengosongkan bucket rate limit. Untuk trafik publik tinggi, pasang reverse-proxy/WAF atau CAPTCHA di depan API tanpa memindahkan penyimpanan laporan dari Discord.

## 1. Persyaratan

- Node.js 20.11 atau lebih baru.
- npm yang sesuai dengan versi Node.js.
- Discord Application dan bot token.
- Satu Discord server, private report channel, private order channel, dan staff role.
- Hosting yang mendukung proses Node.js terus berjalan serta menyediakan HTTPS untuk endpoint API.

## 2. Buat Discord Application dan bot

1. Buka Discord Developer Portal: https://discord.com/developers/applications.
2. Buat application bernama `BrezzSMP Bot`.
3. Buka tab **Bot**, buat bot, lalu salin token ke password manager. Jangan kirim token ke chat, jangan commit token, dan jangan tempel token di `index.html`.
4. Aktifkan **Server Members Intent** hanya jika kelak diperlukan. Bot ini menggunakan Guilds, Guild Messages, dan interaksi; Message Content Intent tidak diperlukan.
5. Di OAuth2 → URL Generator pilih scope `bot` dan `applications.commands` bila ingin menambahkan slash commands di masa depan. Untuk fitur saat ini, bot buttons/modals berjalan melalui `Guilds` interactions.
6. Pilih permission minimal: View Channels, Send Messages, Embed Links, Read Message History. Pastikan bot memiliki akses ke dua private channels. Bot menghapus pesan laporannya sendiri setelah timer; berikan Manage Messages jika kebijakan server/konfigurasi channel mengharuskannya.
7. Undang bot ke server melalui URL OAuth2 yang dihasilkan.

## 3. Siapkan Discord channels dan IDs

1. Aktifkan Developer Mode di Discord: User Settings → Advanced → Developer Mode.
2. Buat dua private text channels, misalnya `#brezz-report-queue` dan `#brezz-orders`.
3. Berikan akses View Channel, Send Messages, Embed Links, dan Read Message History kepada bot dan staff. Jangan beri akses publik.
4. Klik kanan channel → Copy Channel ID.
5. Klik kanan server → Copy Server ID.
6. Klik kanan staff role → Copy Role ID.
7. ID user staff tambahan (opsional) dapat dimasukkan ke `DISCORD_STAFF_USER_IDS`, dipisahkan koma.

## 4. Konfigurasi bot

```bash
cd bot
cp .env.example .env
```

Isi `.env` secara lokal atau masukkan environment variables melalui secret manager hosting:

- `DISCORD_BOT_TOKEN`
- `DISCORD_CLIENT_ID`
- `DISCORD_GUILD_ID`
- `DISCORD_REPORT_CHANNEL_ID`
- `DISCORD_ORDER_CHANNEL_ID`
- `DISCORD_STAFF_ROLE_ID`
- `DISCORD_STAFF_USER_IDS` (opsional)
- `WEBSITE_ORIGIN` (origin GitHub Pages, contoh `https://nama-akun.github.io`; tanpa path)
- `PORT` (umumnya disediakan hosting)
- `HOST` (default `0.0.0.0`)

Jangan pernah commit `.env`. File `.env.example` tidak berisi credential.

## 5. Install dan jalankan lokal

```bash
cd bot
npm install
npm run check
npm test
npm start
```

Health check:

```bash
curl http://localhost:3000/api/health
```

Daftar laporan aktif yang aman untuk publik:

```bash
curl http://localhost:3000/api/reports
```

Endpoint submit report `POST /api/reports`, lookup ticket `GET /api/reports/BRZ-ABCDE`, prepare order ID `POST /api/orders/prepare`, dan submit order `POST /api/orders`. Request POST memakai JSON. API membatasi body 12 KB, memvalidasi field, memeriksa Origin browser, dan menerapkan rate limit.

## 6. Deploy bot 24/7

1. Buat service Node.js pada VPS atau platform hosting Node.js persisten. Jangan gunakan GitHub Pages atau GitHub Actions sebagai proses bot permanen.
2. Hubungkan repository dan set working directory ke `bot/`.
3. Build/install command: `npm install`.
4. Start command: `npm start`.
5. Tambahkan seluruh environment variables pada panel secrets/environment hosting. Jangan upload `.env`.
6. Expose port yang disediakan hosting melalui HTTPS.
7. Pastikan proses restart otomatis ketika crash/redeploy.
8. Uji `https://HOST-API/api/health`.

## 7. Hubungkan website ke API

Di `index.html`, cari konfigurasi `window.BREZZ_API_BASE` dan ganti placeholder dengan URL HTTPS publik bot, misalnya `https://api.example.com`. URL ini bukan secret. Jangan memasukkan token Discord atau webhook ke frontend.

Set `WEBSITE_ORIGIN` di hosting bot sama persis dengan origin GitHub Pages. Untuk project site, origin tetap hanya scheme + hostname, misalnya `https://nama-akun.github.io`, bukan path repository.

## 8. Deploy frontend ke GitHub Pages

1. Push isi folder project ke repository GitHub.
2. Buka repository → Settings → Pages.
3. Pilih deploy dari branch `main`, folder `/ (root)`.
4. Simpan dan tunggu GitHub Pages selesai publish.
5. Pastikan `window.BREZZ_API_BASE` sudah menunjuk ke API HTTPS bot.

GitHub Actions workflow `validate.yml` menjalankan pemeriksaan sintaks JavaScript dan HTML ringan. Workflow bukan host bot.

## 9. Uji alur report dan moderasi

1. Jalankan bot dan pastikan log menunjukkan bot online dan metadata laporan dipulihkan.
2. Kirim report dari website. Website harus menerima ticket ID dari API setelah pesan Discord berhasil dibuat.
3. Pastikan embed muncul di private report channel.
4. Uji sebagai user non-staff: tombol moderasi harus ditolak.
5. Sebagai staff dengan role yang dikonfigurasi, klik **TERIMA LAPORAN**, lalu **MULAI TINJAU**.
6. Pilih **BERI SANKSI** dan isi jenis hukuman serta pesan, atau pilih **TIDAK ADA SANKSI** dan isi alasan.
7. Pastikan embed berubah, identitas staff/timestamp tersimpan, dan lookup ticket menampilkan keputusan.
8. Klik **DONE**. Status website berubah menjadi selesai dan bot menjadwalkan penghapusan lima menit sejak timestamp DONE.
9. Tunggu lima menit, lalu pastikan pesan terhapus dan ticket tidak lagi muncul di daftar aktif/lookup.
10. Uji restart bot sebelum timer habis. Saat startup, bot membaca `deleteAt` dari embed dan menjadwalkan ulang sisa waktu.

## 10. Uji order

1. Pilih rank dan kirim pesanan dari website.
2. Pastikan order ID muncul dan embed masuk ke private order channel.
3. Pastikan status tertulis menunggu verifikasi staff/belum dibayar.
4. Pembayaran harus diverifikasi secara terpisah oleh staff. QR yang ada pada versi website asal dibangkitkan dari teks invoice umum melalui QR image service; itu bukan integrasi payment gateway dan tidak boleh dianggap QRIS valid. Hubungkan QRIS resmi/payment provider sebelum menerima pembayaran sungguhan. Form submission tidak pernah menandai order sebagai PAID atau memberikan rank otomatis.

## Catatan pengujian

Pemeriksaan sintaks dan tes validasi lokal dapat dijalankan tanpa credential Discord. Login bot, permission server, interaksi tombol/modal, pengiriman pesan Discord, API publik melalui hosting, dan penghapusan lima menit memerlukan Discord Application, server, channel, role, dan hosting yang dikonfigurasi oleh pemilik project. Jangan menganggap pengujian integrasi tersebut berhasil sebelum dilakukan pada server milikmu.


### Lockfile note

The archive build environment could not reach the npm registry, so `bot/package-lock.json` contains the root dependency manifest but not the resolved transitive package graph. Run `npm install` in `bot/` once with network access before adopting a strict `npm ci` production workflow; `npm install` and the GitHub validation workflow resolve dependencies from `package.json`.
