import type {
  LanguageStyleMode,
  PurityReport,
  SupportedLanguageKey,
  TelemetryEvent,
} from "./types";

/**
 * Strips punctuation, digits, and whitespace, then computes:
 *   latinRatio = latinLetterCount / totalLetterCount
 */
export function computeLatinRatio(text: string): {
  latinLetterCount: number;
  totalLetterCount: number;
  latinRatio: number;
} {
  const lettersOnly = text.replace(/[^\p{L}]/gu, "");
  const totalLetterCount = lettersOnly.length;
  if (totalLetterCount === 0) {
    return { latinLetterCount: 0, totalLetterCount: 0, latinRatio: 0 };
  }
  const latinMatches = lettersOnly.match(/[A-Za-z]/g);
  const latinLetterCount = latinMatches ? latinMatches.length : 0;
  return {
    latinLetterCount,
    totalLetterCount,
    latinRatio: Number((latinLetterCount / totalLetterCount).toFixed(4)),
  };
}

export async function enforceNativePurity(params: {
  text: string;
  targetLanguage: SupportedLanguageKey;
  styleMode: LanguageStyleMode;
  speakerGender?: "Male" | "Female";
  purifyFn?: (text: string) => Promise<string>;
  label?: string;
}): Promise<{
  text: string;
  report: PurityReport;
  telemetry?: TelemetryEvent;
}> {
  const rawStats = computeLatinRatio(params.text);

  if (
    params.targetLanguage === "en" ||
    params.styleMode !== "pure_regional"
  ) {
    return {
      text: params.text,
      report: {
        rawLatinRatio: rawStats.latinRatio,
        finalLatinRatio: rawStats.latinRatio,
        purified: false,
        styleMode: params.styleMode,
      },
    };
  }

  // Guardrail threshold: > 12% Latin characters triggers Mayura classic-colloquial purification
  if (rawStats.latinRatio <= 0.12 || !params.purifyFn) {
    return {
      text: params.text,
      report: {
        rawLatinRatio: rawStats.latinRatio,
        finalLatinRatio: rawStats.latinRatio,
        purified: false,
        styleMode: "pure_regional",
      },
      telemetry: {
        id: `purity-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product: "mayura:v1",
        endpoint: "/guard/native-purity",
        latency_ms: 1,
        status: "cached",
        detail: JSON.stringify({
          label: params.label || "turn",
          rawLatinRatio: rawStats.latinRatio,
          finalLatinRatio: rawStats.latinRatio,
          purified: false,
        }),
        timestamp: new Date().toISOString(),
      },
    };
  }

  const started = performance.now();
  try {
    const purifiedText = (await params.purifyFn(params.text)).trim();
    const latency_ms = Math.max(1, Math.round(performance.now() - started));
    if (!purifiedText) {
      throw new Error("Empty purified response");
    }
    const finalStats = computeLatinRatio(purifiedText);

    const report: PurityReport = {
      rawLatinRatio: rawStats.latinRatio,
      finalLatinRatio: finalStats.latinRatio,
      purified: true,
      styleMode: "pure_regional",
    };

    const telemetry: TelemetryEvent = {
      id: `purity-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      product: "mayura:v1",
      endpoint: "/guard/native-purity",
      latency_ms,
      status: "live",
      detail: JSON.stringify({
        label: params.label || "turn",
        rawLatinRatio: report.rawLatinRatio,
        finalLatinRatio: report.finalLatinRatio,
        purified: true,
      }),
      timestamp: new Date().toISOString(),
    };

    return {
      text: purifiedText,
      report,
      telemetry,
    };
  } catch {
    const latency_ms = Math.max(1, Math.round(performance.now() - started));
    return {
      text: params.text,
      report: {
        rawLatinRatio: rawStats.latinRatio,
        finalLatinRatio: rawStats.latinRatio,
        purified: false,
        styleMode: "pure_regional",
      },
      telemetry: {
        id: `purity-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product: "mayura:v1",
        endpoint: "/guard/native-purity",
        latency_ms,
        status: "fallback",
        detail: JSON.stringify({
          label: params.label || "turn",
          rawLatinRatio: rawStats.latinRatio,
          finalLatinRatio: rawStats.latinRatio,
          purified: false,
        }),
        timestamp: new Date().toISOString(),
      },
    };
  }
}
