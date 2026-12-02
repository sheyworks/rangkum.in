# Dokumentasi Teknis — Rangkum.in

Dokumen ini menjelaskan arsitektur, alur data, kontrak API, dan keputusan desain di balik aplikasi **Rangkum.in**. Untuk panduan instalasi dan penggunaan, lihat [README](../README.md).

---

## 1. Ringkasan Sistem

Rangkum.in adalah aplikasi Next.js App Router yang mengubah catatan/rekaman rapat menjadi keluaran terstruktur. Sistem terdiri dari tiga lapisan:

1. **UI (client)** — form input dan tampilan hasil (`app/page.tsx`).
2. **API layer (server)** — route handler yang memvalidasi input dan mengorkestrasi layanan eksternal.
3. **Integrasi AI** — Groq Whisper untuk transkripsi, Google Gemini untuk peringkasan terstruktur.

Tidak ada database atau penyimpanan persisten: seluruh proses bersifat *stateless* dan data hanya hidup selama satu request.

### Tech stack

| Komponen   | Teknologi                                              |
| ---------- | ------------------------------------------------------ |
| Framework  | Next.js 16 (App Router, Route Handlers, Turbopack)     |
| UI         | React 19, Tailwind CSS v4                               |
| Bahasa     | TypeScript (strict)                                     |
| Transkripsi | Groq SDK — Whisper (`whisper-large-v3-turbo`)          |
| Peringkasan | Google GenAI SDK — Gemini (`gemini-3.5-flash-lite`)    |

---

## 2. Arsitektur Tingkat Tinggi

```mermaid
flowchart TD
    U[User] -->|isi form| P[app/page.tsx]
    P -->|POST multipart/form-data| PL[/api/pipeline/]
    PL --> V{Validasi input}
    V -->|file teks / rawText| T[Gabung teks]
    V -->|audio/video/URL| G[lib/groq.ts\ntranscribeAudio]
    G --> T
    T --> S[lib/gemini.ts\nsummarizeTranscript]
    S --> R[PipelineResult]
    R --> P
    P -->|render| U
    P -->|export| MD[.md / PDF]
```

Alur dua tahap:

1. **Tahap transkripsi (opsional)** — hanya berjalan bila ada media (file audio/video atau `audioUrl`).
2. **Tahap peringkasan (wajib)** — menggabungkan transkrip + teks mentah + isi file teks, lalu dikirim ke Gemini dengan skema JSON.

---

## 3. Alur Request `/api/pipeline`

`app/api/pipeline/route.ts` adalah satu-satunya endpoint yang dipakai UI.

```mermaid
sequenceDiagram
    participant C as Client
    participant R as /api/pipeline
    participant M as lib/media
    participant G as lib/groq
    participant AI as lib/gemini

    C->>R: POST (form-data / JSON)
    R->>R: parse input (file, audioUrl, rawText, language, tone, duration)
    alt file teks (.txt/.md)
        R->>R: baca isi file (max 4 MB)
    else file media
        R->>M: validateMediaFile()
        M-->>R: ok / error
    end
    R->>M: validateDuration()
    alt ada media
        R->>G: transcribeAudio(file | url, language)
        G-->>R: TranscriptionResult
    end
    R->>R: combinedText = transcript + rawText + fileText
    R->>AI: summarizeTranscript(combinedText, language, tone)
    AI-->>R: MeetingSummary
    R-->>C: { status: "success", data: PipelineResult }
```

### Urutan validasi

1. Content-Type harus `multipart/form-data` atau `application/json` (selain itu `415`).
2. Minimal salah satu dari `file`, `audioUrl`, `rawText` harus ada (`400`).
3. File teks dibatasi `MAX_UPLOAD_BYTES` (4 MB).
4. File media divalidasi tipe & ukurannya oleh `validateMediaFile`.
5. Durasi divalidasi `validateDuration` (maks. 60 menit).
6. Setelah transkripsi, `combinedText` tidak boleh kosong (`422`).

---

## 4. Model Data

Didefinisikan di `lib/types.ts`, dipakai bersama oleh server dan client.

```ts
interface TranscriptSegment { start: number; end: number; text: string; }

interface TranscriptionResult {
  text: string;
  language: string | null;
  duration: number | null;
  segments: TranscriptSegment[];
}

interface ActionItem { pic: string; task: string; deadline: string; }

interface MeetingSummary {
  title: string;
  overview: string;
  key_points: string[];
  conclusions: string[];
  action_items: ActionItem[];
  follow_up_draft: string;
  language: string;
}

interface PipelineResult {
  title: string;
  transcript: TranscriptionResult | null;
  summary: MeetingSummary;
}
```

Catatan: `transcript` bernilai `null` bila input murni teks (tidak ada media).

---

## 5. Referensi Modul

### `lib/env.ts`

- `requireEnv(name)` — membaca env var dan melempar error deskriptif bila kosong. Dipakai untuk `GROQ_API_KEY` dan `GEMINI_API_KEY`.
- `getGroqModel()` — default `whisper-large-v3-turbo`.
- `getGeminiModel()` — default `gemini-3.5-flash-lite`.

Model dapat di-override lewat `GROQ_MODEL` / `GEMINI_MODEL`.

### `lib/groq.ts`

- `transcribeAudio({ file?, url?, language? })` — memanggil `client.audio.transcriptions.create` dengan:
  - `response_format: "verbose_json"` + `timestamp_granularities: ["segment"]` untuk mendapat segmen bertimestamp.
  - `temperature: 0` untuk hasil deterministik.
  - Mendukung dua sumber input: upload `file` **atau** `url` (Groq mengunduh URL di sisi server).
  - `language` hanya dikirim bila bukan `"auto"`.
- Menormalisasi respons ke `TranscriptionResult` (default nilai kosong + filter segmen kosong).

### `lib/gemini.ts`

- `summarizeTranscript(transcript, language?, tone?)` — memanggil `ai.models.generateContent` dengan:
  - `responseMimeType: "application/json"` + `responseSchema` (structured output) agar hasil selalu valid terhadap `MeetingSummary`.
  - Prompt instruksi ketat: bahasa mengikuti input, dilarang mengarang, `pic`/`deadline` diisi `"TBD"` bila tidak disebut, array kosong bila tidak relevan.
  - Gaya `follow_up_draft` dipetakan dari `tone`: `formal` → email/klien, `brief` → singkat, lainnya → santai (WhatsApp/Discord).
  - Batas `MAX_TRANSCRIPT_CHARS = 200_000` karakter; melebihi itu akan melempar error.

### `lib/media.ts`

- Konstanta `MAX_UPLOAD_BYTES = 4 MB`, `MAX_DURATION_SECONDS = 3600`.
- `validateMediaFile(file)` — menolak file kosong (`400`), > 4 MB (`413`), dan tipe tidak didukung (`415`). Tipe valid: MIME `audio/*`/`video/*` atau ekstensi `flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm`.
- `validateDuration(duration)` — menolak durasi > 60 menit (`413`).

### `app/api/transcribe/route.ts`

Endpoint khusus transkripsi (hanya `multipart/form-data`). Berguna untuk menguji klien Groq secara terpisah dari peringkasan.

### `app/api/summarize/route.ts`

Endpoint khusus peringkasan (JSON). Mudah diuji dengan transkrip manual.

---

## 6. Kontrak API

### `POST /api/pipeline`

Menerima `multipart/form-data` **atau** `application/json`.

| Field      | Tipe   | Wajib | Keterangan                                     |
| ---------- | ------ | :---: | ---------------------------------------------- |
| `rawText`  | string |  ❌   | Catatan mentah                                 |
| `file`     | File   |  ❌   | `.txt`/`.md`, audio, atau video (≤ 4 MB)       |
| `audioUrl` | string |  ❌   | URL audio/video (untuk file besar)             |
| `language` | string |  ❌   | `auto` \| `id` \| `en`                          |
| `tone`     | string |  ❌   | `casual` \| `formal` \| `brief` (default `casual`) |
| `title`    | string |  ❌   | Override judul hasil                           |
| `duration` | number |  ❌   | Detik; divalidasi terhadap batas 60 menit      |

**Respons sukses (`200`):**

```json
{
  "status": "success",
  "data": {
    "title": "string",
    "transcript": {
      "text": "string",
      "language": "string | null",
      "duration": 0,
      "segments": [{ "start": 0, "end": 0, "text": "string" }]
    },
    "summary": {
      "title": "string",
      "overview": "string",
      "key_points": ["string"],
      "conclusions": ["string"],
      "action_items": [{ "pic": "string", "task": "string", "deadline": "string" }],
      "follow_up_draft": "string",
      "language": "string"
    }
  }
}
```

**Respons error:**

```json
{ "error": "pesan dalam Bahasa Indonesia" }
```

### `POST /api/transcribe`

- Body: `multipart/form-data`, field `file` (wajib), `language` & `duration` (opsional).
- Sukses: `{ "status": "success", "data": TranscriptionResult }`.

### `POST /api/summarize`

- Body: JSON `{ transcript, language?, tone? }`.
- Sukses: `{ "status": "success", "data": MeetingSummary }`.

---

## 7. Kode Status HTTP

| Status | Penyebab                                                  |
| ------ | --------------------------------------------------------- |
| `400`  | Input kosong / field wajib tidak ada / file kosong        |
| `413`  | File > 4 MB atau durasi > 60 menit                        |
| `415`  | Content-Type salah atau tipe file tidak didukung          |
| `422`  | Teks/transkripsi kosong setelah diproses                  |
| `500`  | Env var hilang, error dari Groq/Gemini, atau error tak terduga |

Semua error ditangkap di blok `try/catch`, dicatat via `console.error`, dan dikembalikan sebagai `{ error }` dengan pesan yang aman ditampilkan ke pengguna.

---

## 8. Keputusan Desain

- **Stateless & tanpa storage.** File diproses di memori selama request. Menghindari biaya storage dan masalah privasi data rapat, tetapi memaksa batas 4 MB. File lebih besar harus di-hosting lalu dikirim sebagai `audioUrl`.
- **Dua penyedia AI terpisah.** Groq dipilih karena Whisper cepat & murah; Gemini dipilih karena structured output (JSON schema) yang andal untuk data terstruktur.
- **Structured output.** Baik Gemini (`responseSchema`) memaksa bentuk JSON valid sehingga UI dapat langsung merender tanpa parsing defensif yang rumit.
- **Satu endpoint pipeline.** UI hanya perlu satu panggilan jaringan; endpoint terpisah (`/transcribe`, `/summarize`) disediakan untuk pengujian/debug.
- **Kombinasi multi-sumber.** Transkrip, `rawText`, dan isi file teks digabung agar pengguna bisa melengkapi rekaman dengan catatan tambahan.
- **Print-to-PDF.** Export PDF memakai `window.print()` + CSS `@media print`, menghindari dependensi library PDF di server.

---

## 9. Keamanan & Batasan

- API key hanya dibaca di server (`lib/env.ts`), tidak pernah dikirim ke client.
- Tidak ada autentikasi/otorisasi: endpoint bersifat publik. Untuk produksi, tambahkan rate limiting dan/atau auth.
- `audioUrl` diambil oleh Groq; URL sembarang akan diteruskan ke pihak ketiga. Bila perlu, tambahkan allowlist domain.
- Batas ukuran body request platform (mis. Vercel ±4.5 MB) menjadi alasan utama batas 4 MB.
- Input teks dibatasi 200.000 karakter sebelum dikirim ke Gemini.

---

## 10. Cara Menguji Manual

```bash
# 1. Jalankan dev server
npm run dev

# 2. Uji ringkasan saja
curl -X POST http://localhost:3000/api/summarize \
  -H "Content-Type: application/json" \
  -d '{"transcript":"Rapat membahas roadmap Q3. Andi menyusun draft Jumat.","tone":"formal"}'

# 3. Uji pipeline dengan teks
curl -X POST http://localhost:3000/api/pipeline \
  -F "rawText=Rapat membahas roadmap Q3..."
```

---

## 11. Ide Pengembangan Lanjutan

- Penyimpanan riwayat rapat (database + auth).
- Antrian/background job untuk rekaman panjang (> 60 menit) agar tidak terkena timeout serverless.
- Chunking transkrip panjang + ringkasan bertingkat.
- Rate limiting & autentikasi API.
- Dukungan format export tambahan (DOCX, Notion).
