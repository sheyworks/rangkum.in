import { NextResponse } from "next/server";
import { transcribeAudio } from "@/lib/groq";
import { validateDuration, validateMediaFile } from "@/lib/media";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Gunakan multipart/form-data dengan field 'file'." },
        { status: 415 }
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    const language = (form.get("language") as string) || undefined;
    const rawDuration = form.get("duration");
    const duration = rawDuration ? Number(rawDuration) : null;

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Field 'file' wajib diisi." },
        { status: 400 }
      );
    }

    const fileCheck = validateMediaFile(file);
    if (!fileCheck.ok) {
      return NextResponse.json(
        { error: fileCheck.error },
        { status: fileCheck.status }
      );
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

    const result = await transcribeAudio({ file, language });
    return NextResponse.json({ status: "success", data: result });
  } catch (error) {
    console.error("Transcribe error:", error);
    const message =
      error instanceof Error ? error.message : "Gagal melakukan transkripsi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
