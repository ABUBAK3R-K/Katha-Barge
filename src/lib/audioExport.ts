import { encodePcm16MonoWav } from "@/lib/audioCapture";
import type { DebateTurn, SupportedLanguageKey } from "@/lib/types";

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "katha-barge-debate"
  );
}

function base64ToArrayBuffer(rawBase64: string): ArrayBuffer {
  const cleaned = rawBase64.replace(/^data:[^;]+;base64,/i, "").trim();
  const binary = window.atob(cleaned);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportDebateAudioWav(params: {
  bookId: string;
  bookTitle: string;
  language: SupportedLanguageKey;
  turns: DebateTurn[];
  signal?: AbortSignal;
  fetchTurnAudio: (
    bookId: string,
    turnIndex: number,
    turn: DebateTurn,
    lang: SupportedLanguageKey
  ) => Promise<{
    audioBase64: string | null;
    mimeType: string;
  }>;
  onProgress?: (current: number, total: number) => void;
}): Promise<{ downloadedTurns: number }> {
  const {
    bookId,
    bookTitle,
    language,
    turns,
    signal,
    fetchTurnAudio,
    onProgress,
  } = params;

  if (turns.length === 0) {
    throw new Error("No debate turns available to download.");
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    throw new Error("Web Audio API is unavailable in this browser.");
  }

  // Fetch all clips BEFORE opening hardware AudioContext slots
  const fetchedBase64Clips: string[] = [];
  for (let i = 0; i < turns.length; i++) {
    if (signal?.aborted) {
      throw new DOMException("Download aborted", "AbortError");
    }
    onProgress?.(i + 1, turns.length);
    const audioRes = await fetchTurnAudio(bookId, i, turns[i], language);
    if (audioRes.audioBase64) {
      fetchedBase64Clips.push(audioRes.audioBase64);
    }
  }

  if (signal?.aborted) {
    throw new DOMException("Download aborted", "AbortError");
  }

  if (fetchedBase64Clips.length === 0) {
    throw new Error(
      "No synthesized audio clips were available to bundle for this debate."
    );
  }

  const targetRate = 24000;
  const pauseSamples = Math.round(targetRate * 0.35);
  const renderedSegments: Float32Array[] = [];

  const ctx = new AudioCtx();
  try {
    for (const clipBase64 of fetchedBase64Clips) {
      if (signal?.aborted) {
        throw new DOMException("Download aborted", "AbortError");
      }
      try {
        const buffer = base64ToArrayBuffer(clipBase64);
        const decoded = await ctx.decodeAudioData(buffer.slice(0));

        const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
        const offline = new OfflineAudioContext(1, frameCount, targetRate);
        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.connect(offline.destination);
        src.start(0);
        const monoRendered = await offline.startRendering();
        renderedSegments.push(monoRendered.getChannelData(0));
      } catch {
        // Skip single malformed/corrupted clip cleanly rather than aborting entire export
      }
    }
  } finally {
    await ctx.close().catch(() => {});
  }

  if (renderedSegments.length === 0) {
    throw new Error(
      "Audio clips could not be decoded cleanly for WAV export."
    );
  }

  const totalSamples = renderedSegments.reduce(
    (sum, seg, idx) =>
      sum + seg.length + (idx < renderedSegments.length - 1 ? pauseSamples : 0),
    0
  );

  const merged = new Float32Array(totalSamples);
  let cursor = 0;
  for (let i = 0; i < renderedSegments.length; i++) {
    const seg = renderedSegments[i];
    merged.set(seg, cursor);
    cursor += seg.length;
    if (i < renderedSegments.length - 1) {
      cursor += pauseSamples;
    }
  }

  const wavBlob = encodePcm16MonoWav(merged, targetRate);
  const filename = `${slugifyFilename(bookTitle)}-${language}-debate.wav`;
  triggerBlobDownload(wavBlob, filename);

  return { downloadedTurns: renderedSegments.length };
}

export function exportDebateTranscriptMd(params: {
  bookTitle: string;
  bookAuthor: string;
  bookSubtitle?: string;
  languageLabel: string;
  turns: DebateTurn[];
}): void {
  const { bookTitle, bookAuthor, bookSubtitle, languageLabel, turns } = params;
  const lines = [
    `# ${bookTitle}`,
    bookSubtitle ? `*${bookSubtitle}* — ${bookAuthor}` : `*${bookAuthor}*`,
    `Language / Mode: ${languageLabel}`,
    "",
    "---",
    "",
    ...turns.map((turn, idx) => {
      const keytermNote = turn.keytermHit ? ` \`#${turn.keytermHit}\`` : "";
      return `### ${idx + 1}. ${turn.speakerName} (${turn.role})${keytermNote}\n\n${turn.text}\n`;
    }),
  ];

  const blob = new Blob([lines.join("\n")], {
    type: "text/markdown;charset=utf-8",
  });
  const filename = `${slugifyFilename(bookTitle)}-debate-transcript.md`;
  triggerBlobDownload(blob, filename);
}
