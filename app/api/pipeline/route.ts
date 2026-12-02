import { NextResponse } from "next/server";
import { summarizeTranscript } from "@/lib/gemini";
import { transcribeAudio } from "@/lib/groq";
import {
  MAX_UPLOAD_BYTES,
  validateDuration,
  validateMediaFile,
} from "@/lib/media";
import type { PipelineResult, TranscriptionResult } from "@/lib/types";

export const maxDuration = 60;

function isTextFile(file: File): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return (
    file.type.startsWith("text/") ||
    ext === "txt" ||
    ext === "md" ||
    ext === "markdown"
  );
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";

    let file: File | null = null;
    let audioUrl: string | null = null;
    let rawText = "";
    let language: string | undefined;
    let title = "";
    let tone = "casual";
    let duration: number | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const uploaded = form.get("file");
      if (uploaded instanceof File && uploaded.size > 0) file = uploaded;
      audioUrl = ((form.get("audioUrl") as string) || "").trim() || null;
      rawText = ((form.get("rawText") as string) || "").trim();
      language = ((form.get("language") as string) || "").trim() || undefined;
      title = ((form.get("title") as string) || "").trim();
      tone = ((form.get("tone") as string) || "").trim() || "casual";
      const rawDuration = form.get("duration");
      if (rawDuration) duration = Number(rawDuration);
    } else if (contentType.includes("application/json")) {
      const body = await request.json().catch(() => null);
      audioUrl =
        typeof body?.audioUrl === "string" && body.audioUrl.trim()
          ? body.audioUrl.trim()
          : null;
      rawText =
        typeof body?.rawText === "string"
          ? body.rawText.trim()
          : typeof body?.transcript === "string"
            ? body.transcript.trim()
            : "";
      language =
        typeof body?.language === "string" && body.language.trim()
          ? body.language.trim()
          : undefined;
      title = typeof body?.title === "string" ? body.title.trim() : "";
      tone =
        typeof body?.tone === "string" && body.tone.trim()
          ? body.tone.trim()
          : "casual";
      if (typeof body?.duration === "number") duration = body.duration;
    } else {
      return NextResponse.json(
        { error: "Gunakan multipart/form-data atau application/json." },
        { status: 415 }
      );
    }

    if (!file && !audioUrl && !rawText) {
      return NextResponse.json(
        { error: "Sediakan catatan teks, file (teks/audio/video), atau URL audio." },
        { status: 400 }
      );
    }

    let mediaFile: File | null = null;
    let fileText = "";

    if (file) {
      if (isTextFile(file)) {
        if (file.size > MAX_UPLOAD_BYTES) {
          return NextResponse.json(
            { error: "Ukuran file maksimal 4 MB." },
            { status: 413 }
          );
        }
        fileText = (await file.text()).trim();
      } else {
        const fileCheck = validateMediaFile(file);
        if (!fileCheck.ok) {
          return NextResponse.json(
            { error: fileCheck.error },
            { status: fileCheck.status }
          );
        }
        mediaFile = file;
      }
    }

    const durationCheck = validateDuration(
      duration !== null && Number.isFinite(duration) ? duration : null
    );
    if (!durationCheck.ok) {
      return NextResponse.json(
        { error: durationCheck.error },
        { status: durationCheck.status }
      );
    }

    // 1) Transkripsi (Groq Whisper) jika ada file audio/video atau audioUrl
    let transcript: TranscriptionResult | null = null;
    if (mediaFile || audioUrl) {
      transcript = await transcribeAudio({
        file: mediaFile ?? undefined,
        url: audioUrl ?? undefined,
        language,
      });
    }

    const combinedText = [transcript?.text, rawText, fileText]
      .filter((part): part is string => Boolean(part && part.trim()))
      .join("\n\n");

    if (!combinedText) {
      return NextResponse.json(
        { error: "Transkripsi atau teks kosong. Cek kualitas audio atau isi catatan." },
        { status: 422 }
      );
    }

    // 2) Ringkasan (Gemini)
    const summary = await summarizeTranscript(combinedText, language, tone);

    const result: PipelineResult = {
      title: title || summary.title || summary.overview.slice(0, 60) || "Meeting",
      transcript,
      summary,
    };

    return NextResponse.json({ status: "success", data: result });
  } catch (error) {
    console.error("Pipeline error:", error);
    const message =
      error instanceof Error ? error.message : "Gagal memproses meeting.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
