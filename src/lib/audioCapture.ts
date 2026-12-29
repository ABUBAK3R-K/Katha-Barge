/**
 * Normalizes browser MediaRecorder MIME strings (e.g. "audio/webm;codecs=opus" -> "audio/webm")
 * so Sarvam's strict multipart MIME allowlist never rejects codec parameters.
 */
export function normalizeAudioMimeType(rawMime?: string | null): {
  mimeType: string;
  extension: string;
} {
  const base = (rawMime || "audio/webm").split(";")[0].trim().toLowerCase();
  if (base === "audio/wav" || base === "audio/x-wav" || base === "audio/wave") {
    return { mimeType: "audio/wav", extension: "wav" };
  }
  if (base === "audio/ogg" || base === "audio/opus") {
    return { mimeType: base, extension: "ogg" };
  }
  if (base === "audio/mp4" || base === "audio/x-m4a") {
    return { mimeType: base, extension: "m4a" };
  }
  if (base === "audio/mpeg" || base === "audio/mp3") {
    return { mimeType: "audio/mpeg", extension: "mp3" };
  }
  if (base === "video/webm" || base === "audio/webm") {
    return { mimeType: "audio/webm", extension: "webm" };
  }
  return { mimeType: "audio/webm", extension: "webm" };
}

function writeAscii(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function encodePcm16MonoWav(
  samples: Float32Array,
  sampleRate: number
): Blob {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error("Invalid audio sample rate.");
  }
  const safeRate = Math.round(sampleRate);
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, safeRate, true);
  view.setUint32(28, safeRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Converts a browser MediaRecorder Blob (e.g., audio/webm;codecs=opus, audio/mp4, audio/ogg)
 * into a clean 16kHz mono PCM WAV Blob universally accepted by Saaras V4 & Sarvam Dictate.
 * Falls back cleanly to a parameter-stripped Blob if Web Audio decoding is unavailable.
 */
export async function prepareAudioBlobForSarvam(
  rawBlob: Blob,
  recorderMime?: string
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const fallbackInfo = normalizeAudioMimeType(recorderMime || rawBlob.type);

  if (typeof window === "undefined") {
    return {
      blob: new Blob([rawBlob], { type: fallbackInfo.mimeType }),
      filename: `recording.${fallbackInfo.extension}`,
      mimeType: fallbackInfo.mimeType,
    };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    return {
      blob: new Blob([rawBlob], { type: fallbackInfo.mimeType }),
      filename: `recording.${fallbackInfo.extension}`,
      mimeType: fallbackInfo.mimeType,
    };
  }

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const arrayBuffer = await rawBlob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));

    // Downmix to mono & resample to 16kHz for compact, lossless STT upload
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, frameCount, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const monoSamples = rendered.getChannelData(0);
    const wavBlob = encodePcm16MonoWav(monoSamples, targetRate);

    return {
      blob: wavBlob,
      filename: "recording.wav",
      mimeType: "audio/wav",
    };
  } catch {
    return {
      blob: new Blob([rawBlob], { type: fallbackInfo.mimeType }),
      filename: `recording.${fallbackInfo.extension}`,
      mimeType: fallbackInfo.mimeType,
    };
  } finally {
    if (ctx) {
      await ctx.close().catch(() => {});
    }
  }
}

export function pickSupportedRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c));
}
