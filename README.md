# Rangkum.in — Meeting Notes Summarizer

Males baca notulensi? Lempar catatan berantakan, file teks, atau rekaman rapat biar dirapihin sama **Rangkum.in**!

- **Transkripsi audio/video** → Groq Whisper
- **Ringkasan & analisis** → Google Gemini
- **Export** hasil ke `.md` atau PDF (print browser)

Dibangun dengan [Next.js 16](https://nextjs.org) (App Router), React 19, Tailwind CSS v4, dan TypeScript.

> 📘 Untuk detail arsitektur, alur data, dan kontrak internal, lihat **[dokumentasi teknis](docs/technical.md)**.

---

## 1. Prasyarat

Pastikan sudah terpasang:

- **Node.js 20.9+** (disarankan 20 atau 22 LTS) — cek dengan `node -v`
- **npm** (sudah termasuk dalam Node.js)
- **Git**

---

## 2. Clone Repository

```bash
git clone <URL_REPOSITORY_ANDA>
cd meeting-summarizer
```

> Ganti `<URL_REPOSITORY_ANDA>` dengan URL repo GitHub/GitLab Anda.

---

## 3. Install Dependensi

```bash
npm install
```

---

## 4. Ambil API Key

Project ini membutuhkan **dua** API key. Keduanya punya free tier.

### a. Groq API Key (untuk transkripsi Whisper)

1. Buka <https://console.groq.com/keys>
2. Login / daftar (bisa pakai Google)
3. Klik **Create API Key**, beri nama, lalu **copy** key-nya (formatnya diawali `gsk_...`)
4. Simpan — key hanya ditampilkan sekali

### b. Google Gemini API Key (untuk ringkasan)

1. Buka <https://aistudio.google.com/apikey>
2. Login dengan akun Google
3. Klik **Create API key**, pilih project (atau buat baru)
4. **Copy** key-nya (formatnya diawali `AIza...`)

---

## 5. Konfigurasi Environment

1. Copy file contoh environment:

   ```bash
   # Windows (PowerShell)
   Copy-Item .env.example .env.local

   # macOS / Linux
   cp .env.example .env.local
   ```

2. Buka `.env.local` lalu isi API key Anda:

   ```env
   GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
   GROQ_MODEL=whisper-large-v3-turbo

   GEMINI_API_KEY=AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxx
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

### Penjelasan variabel

| Variabel         | Wajib | Default                    | Keterangan                                              |
| ---------------- | :---: | -------------------------- | ------------------------------------------------------- |
| `GROQ_API_KEY`   |  ✅   | —                          | API key Groq untuk transkripsi audio/video              |
| `GROQ_MODEL`     |  ❌   | `whisper-large-v3-turbo`   | Model Whisper yang dipakai Groq                         |
| `GEMINI_API_KEY` |  ✅   | —                          | API key Google Gemini untuk membuat ringkasan           |
| `GEMINI_MODEL`   |  ❌   | `gemini-3.5-flash-lite`    | Model Gemini yang dipakai                              |

> ⚠️ **Jangan pernah commit `.env.local`.** File ini sudah masuk `.gitignore`. Commit hanya `.env.example` (tanpa nilai asli).

---

## 6. Jalankan Development Server

```bash
npm run dev
```

Buka <http://localhost:3000> di browser.

Coba alurnya:
1. Paste catatan mentah **atau** upload file teks / audio / video (maks. 4 MB) **atau** isi URL audio.
2. Pilih bahasa rapat dan gaya bahasa follow-up.
3. Klik **Proses Sekarang**.
4. Lihat hasil, lalu export ke `.md` atau PDF.

---

## 7. Script yang Tersedia

| Perintah        | Fungsi                              |
| --------------- | ----------------------------------- |
| `npm run dev`   | Menjalankan dev server (hot reload) |
| `npm run build` | Build untuk production              |
| `npm run start` | Menjalankan hasil build production  |
| `npm run lint`  | Menjalankan ESLint                  |

---

## 8. Struktur Project

```
app/
  page.tsx                  # UI utama (form input + hasil)
  layout.tsx                # Root layout & metadata
  globals.css               # Tema Tailwind + gaya retro/print
  api/
    pipeline/route.ts       # Endpoint utama: transkripsi + ringkasan sekaligus
    transcribe/route.ts     # Endpoint khusus transkripsi
    summarize/route.ts      # Endpoint khusus ringkasan
lib/
  groq.ts                   # Wrapper Groq Whisper
  gemini.ts                 # Wrapper Gemini (structured JSON schema)
  media.ts                  # Validasi ukuran/tipe file & durasi
  env.ts                    # Helper baca env & default model
  types.ts                  # Tipe data bersama
```

---

## 9. API Endpoint

### `POST /api/pipeline` (utama)

Menerima `multipart/form-data` **atau** `application/json`.

**Field (form):**

| Field      | Keterangan                                        |
| ---------- | ------------------------------------------------- |
| `rawText`  | Catatan mentah (opsional)                         |
| `file`     | File `.txt`/`.md`, audio, atau video (maks. 4 MB) |
| `audioUrl` | URL audio/video untuk file > 4 MB                 |
| `language` | `auto` (default), `id`, atau `en`                 |
| `tone`     | `casual` (default), `formal`, atau `brief`        |
| `title`    | Judul opsional (override)                         |

**Contoh (cURL):**

```bash
curl -X POST http://localhost:3000/api/pipeline \
  -F "rawText=Hari ini kita bahas roadmap Q3..." \
  -F "tone=formal"
```

**Respons sukses:**

```json
{
  "status": "success",
  "data": {
    "title": "Rapat Roadmap Q3",
    "transcript": null,
    "summary": {
      "title": "Rapat Roadmap Q3",
      "overview": "...",
      "key_points": ["..."],
      "conclusions": ["..."],
      "action_items": [
        { "pic": "Andi", "task": "Susun draft", "deadline": "Jumat" }
      ],
      "follow_up_draft": "...",
      "language": "id"
    }
  }
}
```

**Catatan batasan:**

- Ukuran file upload langsung maksimal **4 MB** (batas body request Vercel). Untuk file lebih besar, upload ke storage lalu kirim `audioUrl`.
- Durasi rekaman maksimal **60 menit**.
- Tipe file didukung: `flac`, `mp3`, `mp4`, `mpeg`, `mpga`, `m4a`, `ogg`, `wav`, `webm`, serta `.txt`/`.md`.

### `POST /api/transcribe`

Transkripsi saja. `multipart/form-data` dengan field `file` (+ `language` opsional).

### `POST /api/summarize`

Ringkasan saja. Body JSON: `{ "transcript": "...", "language": "id", "tone": "casual" }`.

---

## 10. Troubleshooting

| Masalah                                              | Solusi                                                                                   |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `Environment variable GROQ_API_KEY belum di-set`     | Pastikan `.env.local` ada di root dan sudah diisi, lalu restart `npm run dev`.            |
| `Environment variable GEMINI_API_KEY belum di-set`   | Sama seperti di atas.                                                                     |
| Error `413` saat upload                              | File > 4 MB. Kompres audio atau hosting dulu lalu pakai kolom URL.                       |
| Error `415` tipe file tidak didukung                 | Gunakan format audio/video yang didukung atau file `.txt`/`.md`.                         |
| Transkripsi kosong                                   | Cek kualitas audio; pastikan bahasa sesuai atau biarkan `auto`.                          |
| Perubahan `.env.local` tidak terpakai                | Hentikan dev server (Ctrl+C) dan jalankan ulang `npm run dev`.                          |

---

## 11. Deploy (Opsional)

Cara termudah adalah via [Vercel](https://vercel.com/new):

1. Import repository ke Vercel.
2. Tambahkan `GROQ_API_KEY` dan `GEMINI_API_KEY` (plus model bila perlu) di **Project Settings → Environment Variables**.
3. Deploy.

> Untuk file besar, gunakan penyimpanan eksternal (mis. Supabase Storage) dan teruskan URL-nya lewat field `audioUrl`.
