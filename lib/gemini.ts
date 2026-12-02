import { GoogleGenAI, Type } from "@google/genai";
import { getGeminiModel, requireEnv } from "./env";
import type { MeetingSummary } from "./types";

const MAX_TRANSCRIPT_CHARS = 200_000;

export async function summarizeTranscript(
  transcript: string,
  language?: string,
  tone = "casual"
): Promise<MeetingSummary> {
  const trimmed = transcript.trim();

  if (!trimmed) {
    throw new Error("Transcript kosong, tidak bisa diringkas.");
  }

  if (trimmed.length > MAX_TRANSCRIPT_CHARS) {
    throw new Error("Transcript terlalu panjang untuk diringkas sekaligus.");
  }

  const ai = new GoogleGenAI({ apiKey: requireEnv("GEMINI_API_KEY") });

  const toneGuide =
    tone === "formal"
      ? "Formal (cocok untuk email resmi atau klien)"
      : tone === "brief"
        ? "Singkat dan to the point"
        : "Santai dan ramah (cocok untuk WhatsApp atau Discord tim)";

  const prompt = `Kamu adalah asisten notulen rapat profesional. Ringkas catatan/transkrip rapat berikut.

Aturan wajib:
- Gunakan bahasa yang sama dengan input (Indonesia atau Inggris). Bahasa yang diminta: ${language && language !== "auto" ? language : "deteksi otomatis"}.
- JANGAN mengarang informasi yang tidak ada di dalam input.
- "title": judul singkat rapat (maksimal 8 kata).
- "overview": ringkasan 2-4 kalimat tentang isi rapat.
- "key_points": daftar poin diskusi penting (kalimat ringkas).
- "conclusions": kesimpulan atau keputusan penting. Jika tidak ada, kembalikan array kosong.
- "action_items": daftar tugas tindak lanjut berisi "pic", "task", dan "deadline". Jika PIC atau deadline tidak disebut, isi dengan "TBD". Jika tidak ada tugas, kembalikan array kosong.
- "follow_up_draft": draft pesan tindak lanjut siap kirim dengan gaya bahasa: ${toneGuide}.
- "language": kode bahasa ISO-639-1 dari input (mis. "id" atau "en").

Catatan / Transkrip:
"""
${trimmed}
"""`;

  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents: [{ text: prompt }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          overview: { type: Type.STRING },
          key_points: { type: Type.ARRAY, items: { type: Type.STRING } },
          conclusions: { type: Type.ARRAY, items: { type: Type.STRING } },
          action_items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                pic: { type: Type.STRING },
                task: { type: Type.STRING },
                deadline: { type: Type.STRING },
              },
              required: ["pic", "task", "deadline"],
            },
          },
          follow_up_draft: { type: Type.STRING },
          language: { type: Type.STRING },
        },
        required: [
          "title",
          "overview",
          "key_points",
          "conclusions",
          "action_items",
          "follow_up_draft",
          "language",
        ],
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini tidak mengembalikan hasil ringkasan.");
  }

  return JSON.parse(text) as MeetingSummary;
}
