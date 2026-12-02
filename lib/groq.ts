import Groq from "groq-sdk";
import { getGroqModel, requireEnv } from "./env";
import type { TranscriptSegment, TranscriptionResult } from "./types";

interface GroqVerboseSegment {
  start?: number;
  end?: number;
  text?: string;
}

interface GroqVerboseResponse {
  text?: string;
  language?: string;
  duration?: number;
  segments?: GroqVerboseSegment[];
}

export interface TranscribeOptions {
  file?: File;
  url?: string;
  language?: string;
}

export async function transcribeAudio({
  file,
  url,
  language,
}: TranscribeOptions): Promise<TranscriptionResult> {
  if (!file && !url) {
    throw new Error("File audio atau URL wajib diisi.");
  }

  const client = new Groq({ apiKey: requireEnv("GROQ_API_KEY") });

  const response = (await client.audio.transcriptions.create({
    model: getGroqModel(),
    response_format: "verbose_json",
    timestamp_granularities: ["segment"],
    temperature: 0,
    ...(url ? { url } : { file }),
    ...(language && language !== "auto" ? { language } : {}),
  })) as unknown as GroqVerboseResponse;

  const segments: TranscriptSegment[] = (response.segments ?? [])
    .map((segment) => ({
      start: segment.start ?? 0,
      end: segment.end ?? 0,
      text: (segment.text ?? "").trim(),
    }))
    .filter((segment) => segment.text.length > 0);

  return {
    text: (response.text ?? "").trim(),
    language: response.language ?? null,
    duration:
      typeof response.duration === "number" ? response.duration : null,
    segments,
  };
}
