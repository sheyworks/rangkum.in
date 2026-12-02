// Vercel serverless membatasi body request ~4.5 MB. Untuk file lebih besar,
// upload dulu ke storage (mis. Supabase) lalu kirim URL-nya ke /api/pipeline.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_DURATION_SECONDS = 60 * 60;

const ALLOWED_EXTENSIONS = [
  "flac",
  "mp3",
  "mp4",
  "mpeg",
  "mpga",
  "m4a",
  "ogg",
  "wav",
  "webm",
];

export type ValidationResult =
  | { ok: true }
  | { ok: false; error: string; status: number };

export function validateMediaFile(file: File): ValidationResult {
  if (file.size === 0) {
    return { ok: false, error: "File kosong.", status: 400 };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error:
        "Ukuran file maksimal 4 MB untuk upload langsung. File lebih besar: upload ke storage lalu kirim URL-nya.",
      status: 413,
    };
  }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeOk =
    file.type.startsWith("audio/") || file.type.startsWith("video/");

  if (!mimeOk && !ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      ok: false,
      error: `Tipe file tidak didukung (${file.type || ext || "unknown"}). Gunakan: ${ALLOWED_EXTENSIONS.join(", ")}.`,
      status: 415,
    };
  }

  return { ok: true };
}

export function validateDuration(duration: number | null): ValidationResult {
  if (duration !== null && duration > MAX_DURATION_SECONDS) {
    return {
      ok: false,
      error: "Durasi rekaman maksimal 60 menit.",
      status: 413,
    };
  }
  return { ok: true };
}
