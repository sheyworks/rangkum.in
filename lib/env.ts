export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Environment variable ${name} belum di-set.`);
  }
  return value;
}

export function getGroqModel(): string {
  return process.env.GROQ_MODEL || "whisper-large-v3-turbo";
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
}
