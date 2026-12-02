"use client";

import { useState } from "react";
import type { PipelineResult } from "@/lib/types";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function toSafeFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, "-")
      .replace(/^-+|-+$/g, "") || "meeting-summary"
  );
}

function TrafficLights() {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-3 h-3 rounded-full bg-[#FF8FA3] border-[1.5px] border-[#1E1E1E]" />
      <span className="w-3 h-3 rounded-full bg-[#FFD166] border-[1.5px] border-[#1E1E1E]" />
      <span className="w-3 h-3 rounded-full bg-[#A8E6A3] border-[1.5px] border-[#1E1E1E]" />
    </div>
  );
}

export default function Home() {
  const [rawText, setRawText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [language, setLanguage] = useState("auto");
  const [tone, setTone] = useState("casual");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [copied, setCopied] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    if (selected && selected.size > 4 * 1024 * 1024) {
      setError(
        "Ukuran file maksimal 4 MB untuk upload langsung. Untuk file lebih besar, masukkan URL audio."
      );
      setFile(null);
      return;
    }
    setError("");
    setFile(selected);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() && !file && !audioUrl.trim()) {
      setError(
        "Paste catatan, pilih file (dokumen/audio/video), atau isi URL audio dulu."
      );
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const formData = new FormData();
      if (rawText.trim()) formData.append("rawText", rawText.trim());
      if (file) formData.append("file", file);
      if (audioUrl.trim()) formData.append("audioUrl", audioUrl.trim());
      if (language !== "auto") formData.append("language", language);
      formData.append("tone", tone);

      const res = await fetch("/api/pipeline", {
        method: "POST",
        body: formData,
      });

      const text = await res.text();
      const json = text ? JSON.parse(text) : {};
      if (!res.ok) {
        throw new Error(json.error || `Error ${res.status}: ${res.statusText}`);
      }

      setResult(json.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal terhubung ke server."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.summary.follow_up_draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Gagal menyalin ke clipboard.");
    }
  };

  const handleExportMd = () => {
    if (!result) return;
    const { summary, transcript } = result;
    const mdContent = [
      `# ${result.title}`,
      `\n## Ringkasan\n${summary.overview}`,
      summary.key_points.length > 0
        ? `\n## Poin Diskusi\n${summary.key_points.map((p) => `- ${p}`).join("\n")}`
        : "",
      summary.conclusions.length > 0
        ? `\n## Keputusan / Kesimpulan\n${summary.conclusions.map((c) => `- ${c}`).join("\n")}`
        : "",
      summary.action_items.length > 0
        ? `\n## Action Items\n| PIC | Tugas | Deadline |\n|---|---|---|\n${summary.action_items
            .map((a) => `| ${a.pic} | ${a.task} | ${a.deadline} |`)
            .join("\n")}`
        : "",
      `\n## Draft Follow-up\n${summary.follow_up_draft}`,
      transcript?.text ? `\n## Transkrip\n${transcript.text}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const safeName = toSafeFilename(result.title);

    const blob = new Blob([mdContent], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    if (!result) return;
    const prevTitle = document.title;
    document.title = toSafeFilename(result.title);
    window.print();
    document.title = prevTitle;
  };

  return (
    <div className="min-h-screen bg-desktop-grid py-6 sm:py-10 px-3 sm:px-6 print:py-0 print:px-0">
      <div className="max-w-5xl mx-auto bg-white rounded-3xl border-2 border-[#1E1E1E] p-4 sm:p-8 space-y-6 retro-shadow print:border-0 print:rounded-none print:p-0">
        {/* Top Browser Tabs + Floating Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-end gap-1.5">
            <a
              href="#workspace-input"
              className="px-3.5 py-1 rounded-t-xl border-2 border-[#1E1E1E] bg-[#FF8FA3] text-[11px] font-mono font-bold flex items-center gap-2 retro-shadow-sm hover:-translate-y-0.5 transition"
            >
              <span>rangkum.in</span>
              <span className="opacity-60">×</span>
            </a>
            <a
              href="#workspace-input"
              className="px-3.5 py-1 rounded-t-xl border-2 border-[#1E1E1E] bg-[#FFD166] text-[11px] font-mono font-bold flex items-center gap-2 retro-shadow-sm hover:-translate-y-0.5 transition"
            >
              <span>transkrip</span>
              <span className="opacity-60">×</span>
            </a>
            <a
              href="#hasil-ringkasan"
              className="px-3.5 py-1 rounded-t-xl border-2 border-[#1E1E1E] bg-[#A8E6A3] text-[11px] font-mono font-bold flex items-center gap-2 retro-shadow-sm hover:-translate-y-0.5 transition"
            >
              <span>export</span>
              <span className="opacity-60">×</span>
            </a>
          </div>

          <div className="hidden sm:flex items-center gap-2">
            <div className="rounded-xl border-2 border-[#1E1E1E] overflow-hidden retro-shadow-sm">
              <div className="bg-[#FFD166] border-b-2 border-[#1E1E1E] px-3 py-0.5 text-[10px] font-mono font-bold flex items-center justify-between gap-3">
                <span>pipeline.exe</span>
                <span>×</span>
              </div>
              <div className="bg-white px-3 py-1 text-[10px] font-mono text-[#1E1E1E]/80 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#A8E6A3] border border-[#1E1E1E]" />
                <span>groq + gemini ready</span>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full bg-[#7AD7E6] border-2 border-[#1E1E1E] flex items-center justify-center text-xs font-bold retro-shadow-sm">
              🎙
            </span>
            <span className="w-8 h-8 rounded-full bg-[#FF8FA3] border-2 border-[#1E1E1E] flex items-center justify-center text-xs font-bold retro-shadow-sm">
              ✦
            </span>
          </div>
        </div>

        {/* Hero Window */}
        <header className="rounded-2xl border-2 border-[#1E1E1E] bg-white overflow-hidden retro-shadow-pink print:hidden">
          <div className="bg-[#FAF3E8] border-b-2 border-[#1E1E1E] px-4 py-2.5 flex items-center justify-between">
            <TrafficLights />
            <span className="font-mono text-[11px] font-semibold text-[#1E1E1E]/70">
              ~/rangkum.in/app
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#C8B6FF] border border-[#1E1E1E] font-bold">
              v2.0
            </span>
          </div>

          <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <h1 className="retro-title-outline text-3xl sm:text-4xl font-black tracking-tight leading-none">
                RANGKUM.IN!
              </h1>
              <p className="text-sm sm:text-[15px] leading-relaxed text-[#1E1E1E]/85">
                Males baca notulensi? Lempar catatan berantakan, file teks, atau
                rekaman rapat biar dirapihin sama{" "}
                <span className="font-mono font-semibold bg-[#FF8FA3]/40 px-1 rounded">
                  Rangkum.in
                </span>
                !
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg border-2 border-[#1E1E1E] bg-[#FFD166] text-[11px] font-mono font-bold retro-shadow-sm">
                  .mp3 / .wav / .mp4
                </span>
                <span className="px-2.5 py-1 rounded-lg border-2 border-[#1E1E1E] bg-[#A8E6A3] text-[11px] font-mono font-bold retro-shadow-sm">
                  .txt / .md / teks
                </span>
                <span className="px-2.5 py-1 rounded-lg border-2 border-[#1E1E1E] bg-[#C8B6FF] text-[11px] font-mono font-bold retro-shadow-sm">
                  Export .md &amp; PDF
                </span>
              </div>
            </div>

            {/* Mini Terminal Widget */}
            <div className="lg:col-span-5 rounded-xl border-2 border-[#1E1E1E] bg-white overflow-hidden retro-shadow-sm">
              <div className="bg-[#A8E6A3] border-b-2 border-[#1E1E1E] px-3 py-1.5 flex items-center justify-between">
                <TrafficLights />
                <span className="font-mono text-[10px] font-bold">
                  status.sh
                </span>
              </div>
              <div className="p-3.5 font-mono text-xs space-y-1 bg-[#F9FFF8] text-[#1E1E1E]">
                <p className="text-[#1E1E1E]/60">$ initializing pipeline...</p>
                <p>✓ whisper-large-v3-turbo</p>
                <p>✓ gemini-3.5-flash-lite</p>
                <p>✓ markdown &amp; pdf export</p>
                <p className="pt-1 text-[#D63031] font-semibold">
                  ready@rangkum.in:~$ _
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Main Input Window */}
        <section
          id="workspace-input"
          className="rounded-2xl border-2 border-[#1E1E1E] bg-white overflow-hidden retro-shadow print:hidden"
        >
          <div className="bg-[#FFD166] border-b-2 border-[#1E1E1E] px-4 py-2.5 flex items-center justify-between">
            <TrafficLights />
            <span className="font-mono text-xs font-bold tracking-wide">
              input_meeting.app
            </span>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-[#1E1E1E]">
              MAX 4 MB
            </span>
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5">
            <div className="space-y-1.5">
              <label className="block font-mono text-xs font-bold uppercase tracking-wider">
                Catatan Mentah (Opsional jika upload file / URL)
              </label>
              <textarea
                rows={5}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste notulen acak-acakan atau chat rapat di sini..."
                className="w-full rounded-xl border-2 border-[#1E1E1E] bg-[#FAF3E8]/50 p-3.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#7AD7E6]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block font-mono text-xs font-bold uppercase tracking-wider">
                  Upload File / Audio / Video
                </label>
                <input
                  type="file"
                  accept=".txt,.md,audio/*,video/*"
                  onChange={handleFileChange}
                  className="block w-full rounded-xl border-2 border-[#1E1E1E] bg-[#FAF3E8]/50 p-1.5 text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-2 file:border-[#1E1E1E] file:text-xs file:font-mono file:font-bold file:bg-[#FF8FA3] file:text-[#1E1E1E] hover:file:bg-[#ff7a92] cursor-pointer"
                />
                {file && (
                  <p className="text-xs font-mono font-semibold text-[#1E1E1E] truncate bg-[#A8E6A3]/40 px-2 py-1 rounded border border-[#1E1E1E]">
                    Terpilih: {file.name}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-xs font-bold uppercase tracking-wider">
                  URL Audio / Video (File &gt; 4 MB)
                </label>
                <input
                  type="url"
                  value={audioUrl}
                  onChange={(e) => setAudioUrl(e.target.value)}
                  placeholder="https://.../recording.mp3"
                  className="w-full rounded-xl border-2 border-[#1E1E1E] bg-[#FAF3E8]/50 px-3 py-2 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#7AD7E6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block font-mono text-xs font-bold uppercase tracking-wider">
                  Bahasa Rapat
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#1E1E1E] bg-[#FAF3E8]/50 px-3 py-2 text-sm font-medium focus:outline-none focus:bg-white"
                >
                  <option value="auto">Deteksi Otomatis</option>
                  <option value="id">Bahasa Indonesia</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-xs font-bold uppercase tracking-wider">
                  Gaya Bahasa Follow-up
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#1E1E1E] bg-[#FAF3E8]/50 px-3 py-2 text-sm font-medium focus:outline-none focus:bg-white"
                >
                  <option value="casual">Santai (WhatsApp / Discord tim)</option>
                  <option value="formal">Formal (Email / Klien)</option>
                  <option value="brief">Singkat &amp; To the point</option>
                </select>
              </div>
            </div>

            {error && (
              <p className="text-sm font-medium text-[#1E1E1E] bg-[#FF8FA3]/50 border-2 border-[#1E1E1E] rounded-xl px-3.5 py-2.5 retro-shadow-sm">
                ⚠ {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 rounded-xl border-2 border-[#1E1E1E] bg-[#A8E6A3] hover:bg-[#93df8d] text-[#1E1E1E] font-mono text-sm font-bold uppercase tracking-wider retro-shadow active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
            >
              {loading
                ? "⏳ Sedang Transkripsi & Merangkum..."
                : "▶ Proses Sekarang"}
            </button>
          </form>
        </section>

        {/* Hasil Output */}
        {result && (
          <div id="hasil-ringkasan" className="space-y-6">
            {/* Result Header + Export Bar */}
            <section className="rounded-2xl border-2 border-[#1E1E1E] bg-white overflow-hidden retro-shadow print:border-0 print:rounded-none">
              <div className="bg-[#7AD7E6] border-b-2 border-[#1E1E1E] px-4 py-2.5 flex items-center justify-between print:hidden">
                <TrafficLights />
                <span className="font-mono text-xs font-bold">
                  summary_output.json
                </span>
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-[#1E1E1E]">
                  SELESAI
                </span>
              </div>

              <div className="p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:p-0 print:mb-4">
                <div className="space-y-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1E1E1E]">
                    {result.title}
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {result.summary.language && (
                      <span className="px-2.5 py-0.5 rounded-lg border-2 border-[#1E1E1E] bg-[#FFD166] font-mono text-xs font-bold uppercase">
                        Lang: {result.summary.language}
                      </span>
                    )}
                    {result.transcript?.duration != null && (
                      <span className="px-2.5 py-0.5 rounded-lg border-2 border-[#1E1E1E] bg-[#C8B6FF] font-mono text-xs font-bold">
                        Durasi: {formatTime(result.transcript.duration)}
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-lg border-2 border-[#1E1E1E] bg-[#FF8FA3] font-mono text-xs font-bold">
                      {result.summary.action_items.length} Action Items
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 self-start sm:self-auto print:hidden">
                  <button
                    onClick={handleExportMd}
                    className="font-mono text-xs font-bold px-3.5 py-2 rounded-xl border-2 border-[#1E1E1E] bg-[#A8E6A3] hover:bg-[#93df8d] retro-shadow-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition cursor-pointer"
                  >
                    Export .md
                  </button>
                  <button
                    onClick={handleExportPdf}
                    className="font-mono text-xs font-bold px-3.5 py-2 rounded-xl border-2 border-[#1E1E1E] bg-[#C8B6FF] hover:bg-[#b59eff] retro-shadow-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition cursor-pointer"
                  >
                    Export PDF
                  </button>
                </div>
              </div>
            </section>

            {/* Summary, Key Points, Conclusions */}
            <section className="rounded-2xl border-2 border-[#1E1E1E] bg-white overflow-hidden retro-shadow print:border-0 print:rounded-none">
              <div className="bg-[#FF8FA3] border-b-2 border-[#1E1E1E] px-4 py-2 flex items-center justify-between print:hidden">
                <TrafficLights />
                <span className="font-mono text-xs font-bold">notes.md</span>
                <span className="w-4" />
              </div>

              <div className="p-5 sm:p-7 space-y-5 print:p-0">
                <div className="space-y-1.5">
                  <h3 className="inline-block font-mono text-xs font-bold uppercase tracking-wider bg-[#FFD166] px-2 py-0.5 rounded border border-[#1E1E1E] print:border-0 print:bg-transparent print:px-0">
                    Ringkasan
                  </h3>
                  <p className="text-sm leading-relaxed text-[#1E1E1E]/90">
                    {result.summary.overview}
                  </p>
                </div>

                {result.summary.key_points.length > 0 && (
                  <div className="space-y-1.5 pt-3 border-t-2 border-dashed border-[#1E1E1E]/20">
                    <h3 className="inline-block font-mono text-xs font-bold uppercase tracking-wider bg-[#7AD7E6] px-2 py-0.5 rounded border border-[#1E1E1E] print:border-0 print:bg-transparent print:px-0">
                      Poin Diskusi
                    </h3>
                    <ul className="list-disc list-inside space-y-1 text-sm text-[#1E1E1E]/90">
                      {result.summary.key_points.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.summary.conclusions.length > 0 && (
                  <div className="space-y-1.5 pt-3 border-t-2 border-dashed border-[#1E1E1E]/20">
                    <h3 className="inline-block font-mono text-xs font-bold uppercase tracking-wider bg-[#A8E6A3] px-2 py-0.5 rounded border border-[#1E1E1E] print:border-0 print:bg-transparent print:px-0">
                      Keputusan / Kesimpulan
                    </h3>
                    <ul className="list-disc list-inside space-y-1 text-sm text-[#1E1E1E]/90">
                      {result.summary.conclusions.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>

            {/* Action Items */}
            {result.summary.action_items.length > 0 && (
              <section className="rounded-2xl border-2 border-[#1E1E1E] bg-white overflow-hidden retro-shadow print:border-0 print:rounded-none">
                <div className="bg-[#FFD166] border-b-2 border-[#1E1E1E] px-4 py-2 flex items-center justify-between print:hidden">
                  <TrafficLights />
                  <span className="font-mono text-xs font-bold">
                    action_items.csv
                  </span>
                  <span className="w-4" />
                </div>

                <div className="p-5 sm:p-7 print:p-0">
                  <h3 className="hidden print:block font-mono text-xs font-bold uppercase tracking-wider mb-2">
                    Action Items
                  </h3>
                  <div className="overflow-x-auto rounded-xl border-2 border-[#1E1E1E]">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#FAF3E8] border-b-2 border-[#1E1E1E] font-mono text-xs uppercase">
                        <tr>
                          <th className="py-2.5 px-3 font-bold border-r border-[#1E1E1E]/30">
                            PIC
                          </th>
                          <th className="py-2.5 px-3 font-bold border-r border-[#1E1E1E]/30">
                            Tugas
                          </th>
                          <th className="py-2.5 px-3 font-bold">Deadline</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E1E1E]/20">
                        {result.summary.action_items.map((item, idx) => (
                          <tr
                            key={idx}
                            className="hover:bg-[#FFD166]/20 transition"
                          >
                            <td className="py-2.5 px-3 font-bold whitespace-nowrap border-r border-[#1E1E1E]/20">
                              {item.pic}
                            </td>
                            <td className="py-2.5 px-3 border-r border-[#1E1E1E]/20">
                              {item.task}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-xs whitespace-nowrap">
                              {item.deadline}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* Follow-Up Draft & Transcript */}
            <section className="rounded-2xl border-2 border-[#1E1E1E] bg-white overflow-hidden retro-shadow print:border-0 print:rounded-none">
              <div className="bg-[#C8B6FF] border-b-2 border-[#1E1E1E] px-4 py-2 flex items-center justify-between print:hidden">
                <TrafficLights />
                <span className="font-mono text-xs font-bold">
                  follow_up_draft.txt
                </span>
                <span className="w-4" />
              </div>

              <div className="p-5 sm:p-7 space-y-5 print:p-0">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-mono text-xs font-bold uppercase tracking-wider">
                      Draft Follow-up
                    </h3>
                    <button
                      onClick={handleCopy}
                      className="font-mono text-xs font-bold px-3 py-1 rounded-lg border-2 border-[#1E1E1E] bg-[#FF9F68] hover:bg-[#ff8d4d] retro-shadow-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition print:hidden cursor-pointer"
                    >
                      {copied ? "✓ Tersalin!" : "Copy Pesan"}
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    readOnly
                    value={result.summary.follow_up_draft}
                    className="w-full rounded-xl border-2 border-[#1E1E1E] bg-[#FAF3E8]/50 p-3.5 text-sm focus:outline-none print:hidden"
                  />
                  <div className="hidden print:block whitespace-pre-wrap rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm">
                    {result.summary.follow_up_draft}
                  </div>
                </div>

                {result.transcript?.text && (
                  <details className="border-t-2 border-dashed border-[#1E1E1E]/20 pt-4">
                    <summary className="font-mono text-xs font-bold uppercase tracking-wider cursor-pointer hover:opacity-70">
                      ▶ Lihat Transkrip Audio
                    </summary>
                    {result.transcript.segments.length > 0 ? (
                      <div className="mt-3 space-y-2 max-h-72 overflow-y-auto pr-1 rounded-xl border-2 border-[#1E1E1E] bg-[#FAF3E8]/40 p-3">
                        {result.transcript.segments.map((seg, idx) => (
                          <div key={idx} className="flex gap-3 text-sm">
                            <span className="font-mono text-xs font-bold bg-[#7AD7E6]/50 px-1.5 py-0.5 rounded border border-[#1E1E1E]/30 shrink-0 h-fit">
                              [{formatTime(seg.start)}]
                            </span>
                            <span>{seg.text}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">
                        {result.transcript.text}
                      </p>
                    )}
                  </details>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
