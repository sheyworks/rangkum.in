import { NextResponse } from "next/server";

// Kasih waktu proses sampai 60 detik (penting buat free tier Vercel kalau inputnya audio)
export const maxDuration = 60;

// OpenRouter: satu API key untuk banyak model. Bisa dioverride lewat env.
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash";

type ContentPart =
  | { type: "text"; text: string }
  | { type: "input_audio"; input_audio: { data: string; format: string } };

function getAudioFormat(file: File): string {
  const byMime: Record<string, string> = {
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/ogg": "ogg",
    "audio/flac": "flac",
    "audio/aac": "aac",
    "audio/aiff": "aiff",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/m4a": "m4a",
  };
  if (byMime[file.type]) return byMime[file.type];

  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext && ext.length <= 5 ? ext : "mp3";
}

const meetingSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: { type: "string", description: "Judul singkat rapat" },
    summary: { type: "string", description: "Ringkasan 2-3 kalimat" },
    decisions: {
      type: "array",
      items: { type: "string" },
      description: "Daftar keputusan final yang disepakati",
    },
    action_items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          pic: { type: "string" },
          task: { type: "string" },
          deadline: { type: "string" },
        },
        required: ["pic", "task", "deadline"],
      },
    },
    follow_up_draft: {
      type: "string",
      description: "Draft pesan siap copy-paste ke WhatsApp/Discord",
    },
    transcript: {
      type: "string",
      description: "Transkrip bersih jika input berupa audio, kosongkan jika teks",
    },
  },
  required: [
    "title",
    "summary",
    "decisions",
    "action_items",
    "follow_up_draft",
    "transcript",
  ],
};

export async function POST(request: Request) {
  try {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "OPENROUTER_API_KEY belum di-set di environment." },
        { status: 500 }
      );
    }

    // 1. Terima data dari frontend (bisa teks, file, dan pilihan tone)
    const formData = await request.formData();
    const rawText = formData.get("rawText") as string | null;
    const file = formData.get("file") as File | null;
    const tone = (formData.get("tone") as string) || "casual";

    if (!rawText && !file) {
      return NextResponse.json(
        { error: "Masukkan teks catatan atau upload file terlebih dahulu." },
        { status: 400 }
      );
    }

    // 2. Susun pesan untuk OpenRouter
    const parts: ContentPart[] = [];

    // Kalau user paste teks langsung
    if (rawText && rawText.trim() !== "") {
      parts.push({ type: "text", text: `Catatan mentah:\n${rawText}` });
    }

    // Kalau user upload file (dokumen teks atau audio VN)
    if (file && file.size > 0) {
      // Validasi batas 4 MB biar aman di Vercel Free Tier
      if (file.size > 4 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Ukuran file maksimal 4 MB." },
          { status: 413 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (file.type.startsWith("audio/")) {
        // File audio dikirim sebanpm run devai base64 (tanpa simpan ke database/disk)
        parts.push({
          type: "input_audio",
          input_audio: {
            data: buffer.toString("base64"),
            format: getAudioFormat(file),
          },
        });
      } else {
        // File .txt atau .md langsung dibaca sebagai teks biasa
        parts.push({
          type: "text",
          text: `Isi file dokumen:\n${buffer.toString("utf-8")}`,
        });
      }
    }

    const instruction = `Analisis catatan rapat atau rekaman suara berikut.
Gunakan Bahasa Indonesia (atau ikuti bahasa utama di dalam input).
Gaya bahasa untuk follow_up_draft: ${tone}.
Jika PIC atau deadline tidak disebut, isi dengan "TBD".
Jika input berupa teks (bukan audio), isi field transcript dengan string kosong "".`;

    // 3. Panggil OpenRouter dengan paksaan format JSON (Structured Output)
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "Meeting Notes Summarizer",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: instruction },
          { role: "user", content: parts },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "meeting_summary",
            strict: true,
            schema: meetingSchema,
          },
        },
        temperature: 0.2,
        // Pastikan hanya provider yang mendukung structured output + audio yang dipakai
        provider: { require_parameters: true },
      }),
    });

    const payload = await res.json().catch(() => null);

    if (!res.ok) {
      const message =
        payload?.error?.message || `OpenRouter error ${res.status}`;
      console.error("OpenRouter error:", message);
      return NextResponse.json({ error: message }, { status: res.status });
    }

    // 4. Parse hasil JSON dan kirim balik ke frontend
    const content = payload?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("Response OpenRouter tidak berisi konten.");
    }
    const resultJson =
      typeof content === "string" ? JSON.parse(content) : content;

    return NextResponse.json({ status: "success", data: resultJson });
  } catch (error) {
    console.error("Error processing meeting:", error);
    const message =
      error instanceof Error ? error.message : "Gagal memproses data.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
