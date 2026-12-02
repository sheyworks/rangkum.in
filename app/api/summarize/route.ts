import { NextResponse } from "next/server";
import { summarizeTranscript } from "@/lib/gemini";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const transcript =
      typeof body?.transcript === "string" ? body.transcript : "";
    const language =
      typeof body?.language === "string" ? body.language : undefined;
    const tone = typeof body?.tone === "string" ? body.tone : "casual";

    if (!transcript.trim()) {
      return NextResponse.json(
        { error: "Field 'transcript' wajib diisi." },
        { status: 400 }
      );
    }

    const summary = await summarizeTranscript(transcript, language, tone);
    return NextResponse.json({ status: "success", data: summary });
  } catch (error) {
    console.error("Summarize error:", error);
    const message =
      error instanceof Error ? error.message : "Gagal membuat ringkasan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
