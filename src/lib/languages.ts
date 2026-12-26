import type { HostId, SarvamApiType, SupportedLanguageKey } from "./types";

export interface LanguageConfig {
  key: SupportedLanguageKey;
  shortCode: string;
  englishName: string;
  nativeName: string;
  scriptFamily: string;
  codeMixLabel: string;
  restCode: string; // Saaras V4 REST, Bulbul V4, Mayura, Document AI
  realtimeCode: string; // Dictate, Realtime STT, Dubbing
  hosts: {
    host_a: {
      name: string;
      speakerId: string;
      pace: number;
      pitch: number;
    };
    host_b: {
      name: string;
      speakerId: string;
      pace: number;
      pitch: number;
    };
  };
}

export const SUPPORTED_LANGUAGES: LanguageConfig[] = [
  {
    key: "hi",
    shortCode: "HI",
    englishName: "Hindi",
    nativeName: "हिन्दी",
    scriptFamily: "Devanagari",
    codeMixLabel: "Hinglish",
    restCode: "hi-IN",
    realtimeCode: "hi-IN",
    hosts: {
      host_a: {
        name: "Aarav",
        speakerId: "aditya_hi_conversational",
        pace: 1.04,
        pitch: -0.05,
      },
      host_b: {
        name: "Meera",
        speakerId: "aparna_hi_customer",
        pace: 1.08,
        pitch: 0.08,
      },
    },
  },
  {
    key: "bn",
    shortCode: "BN",
    englishName: "Bengali",
    nativeName: "বাংলা",
    scriptFamily: "Bengali",
    codeMixLabel: "Benglish",
    restCode: "bn-IN",
    realtimeCode: "bn-IN",
    hosts: {
      host_a: {
        name: "Anirban",
        speakerId: "anand_hi_documentary",
        pace: 1.02,
        pitch: -0.05,
      },
      host_b: {
        name: "Sohini",
        speakerId: "roopa_hi_companion",
        pace: 1.06,
        pitch: 0.06,
      },
    },
  },
  {
    key: "gu",
    shortCode: "GU",
    englishName: "Gujarati",
    nativeName: "ગુજરાતી",
    scriptFamily: "Gujarati",
    codeMixLabel: "Gujlish",
    restCode: "gu-IN",
    realtimeCode: "gu-IN",
    hosts: {
      host_a: {
        name: "Devansh",
        speakerId: "shubh_enhi_companion",
        pace: 1.04,
        pitch: -0.05,
      },
      host_b: {
        name: "Pooja",
        speakerId: "pooja_gu_conversational",
        pace: 1.05,
        pitch: 0.05,
      },
    },
  },
  {
    key: "kn",
    shortCode: "KN",
    englishName: "Kannada",
    nativeName: "ಕನ್ನಡ",
    scriptFamily: "Kannada",
    codeMixLabel: "Kanglish",
    restCode: "kn-IN",
    realtimeCode: "kn-IN",
    hosts: {
      host_a: {
        name: "Karthik",
        speakerId: "anand_hi_documentary",
        pace: 1.03,
        pitch: -0.05,
      },
      host_b: {
        name: "Divya",
        speakerId: "ishita_enhi_companion",
        pace: 1.06,
        pitch: 0.06,
      },
    },
  },
  {
    key: "ml",
    shortCode: "ML",
    englishName: "Malayalam",
    nativeName: "മലയാളം",
    scriptFamily: "Malayalam",
    codeMixLabel: "Manglish",
    restCode: "ml-IN",
    realtimeCode: "ml-IN",
    hosts: {
      host_a: {
        name: "Sreejith",
        speakerId: "sreejith_ml_customer",
        pace: 1.02,
        pitch: -0.04,
      },
      host_b: {
        name: "Lakshmi",
        speakerId: "roopa_hi_companion",
        pace: 1.05,
        pitch: 0.08,
      },
    },
  },
  {
    key: "mr",
    shortCode: "MR",
    englishName: "Marathi",
    nativeName: "मराठी",
    scriptFamily: "Devanagari",
    codeMixLabel: "Minglish",
    restCode: "mr-IN",
    realtimeCode: "mr-IN",
    hosts: {
      host_a: {
        name: "Soham",
        speakerId: "soham_mr_narration",
        pace: 1.04,
        pitch: -0.05,
      },
      host_b: {
        name: "Neha",
        speakerId: "neha_mr_narration",
        pace: 1.06,
        pitch: 0.05,
      },
    },
  },
  {
    key: "or",
    shortCode: "OR",
    englishName: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    scriptFamily: "Odia",
    codeMixLabel: "Odia-Mix",
    restCode: "od-IN", // CRITICAL: od-IN for REST STT/TTS/Mayura/DocAI
    realtimeCode: "or-IN", // CRITICAL: or-IN for Dictate/Realtime/Dubbing
    hosts: {
      host_a: {
        name: "Subham",
        speakerId: "anand_hi_documentary",
        pace: 1.02,
        pitch: -0.04,
      },
      host_b: {
        name: "Ipsita",
        speakerId: "ipsita_or_customer",
        pace: 1.05,
        pitch: 0.05,
      },
    },
  },
  {
    key: "pa",
    shortCode: "PA",
    englishName: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    scriptFamily: "Gurmukhi",
    codeMixLabel: "Punglish",
    restCode: "pa-IN",
    realtimeCode: "pa-IN",
    hosts: {
      host_a: {
        name: "Anand",
        speakerId: "anand_pa_customer",
        pace: 1.04,
        pitch: -0.04,
      },
      host_b: {
        name: "Simran",
        speakerId: "ishita_enhi_companion",
        pace: 1.07,
        pitch: 0.07,
      },
    },
  },
  {
    key: "ta",
    shortCode: "TA",
    englishName: "Tamil",
    nativeName: "தமிழ்",
    scriptFamily: "Tamil",
    codeMixLabel: "Tanglish",
    restCode: "ta-IN",
    realtimeCode: "ta-IN",
    hosts: {
      host_a: {
        name: "Gokul",
        speakerId: "gokul_ta_narration",
        pace: 1.02,
        pitch: -0.05,
      },
      host_b: {
        name: "Vijay",
        speakerId: "vijay_ta_narration",
        pace: 1.08,
        pitch: 0.08,
      },
    },
  },
  {
    key: "te",
    shortCode: "TE",
    englishName: "Telugu",
    nativeName: "తెలుగు",
    scriptFamily: "Telugu",
    codeMixLabel: "Tenglish",
    restCode: "te-IN",
    realtimeCode: "te-IN",
    hosts: {
      host_a: {
        name: "Tarun",
        speakerId: "tarun_te_narration",
        pace: 1.03,
        pitch: -0.05,
      },
      host_b: {
        name: "Kavitha",
        speakerId: "kavitha_te_conversation",
        pace: 1.06,
        pitch: 0.05,
      },
    },
  },
  {
    key: "en",
    shortCode: "EN",
    englishName: "English",
    nativeName: "English (IN)",
    scriptFamily: "Latin",
    codeMixLabel: "Indian English",
    restCode: "en-IN",
    realtimeCode: "en-IN",
    hosts: {
      host_a: {
        name: "Rohan",
        speakerId: "shubh_enhi_companion",
        pace: 1.03,
        pitch: -0.04,
      },
      host_b: {
        name: "Ananya",
        speakerId: "ishita_enhi_companion",
        pace: 1.06,
        pitch: 0.06,
      },
    },
  },
];

const LANG_MAP = new Map<SupportedLanguageKey, LanguageConfig>(
  SUPPORTED_LANGUAGES.map((l) => [l.key, l])
);

const ALIAS_TO_KEY: Record<string, SupportedLanguageKey> = {
  hi: "hi",
  "hi-in": "hi",
  hindi: "hi",
  bn: "bn",
  "bn-in": "bn",
  bengali: "bn",
  gu: "gu",
  "gu-in": "gu",
  gujarati: "gu",
  kn: "kn",
  "kn-in": "kn",
  kannada: "kn",
  ml: "ml",
  "ml-in": "ml",
  malayalam: "ml",
  mr: "mr",
  "mr-in": "mr",
  marathi: "mr",
  or: "or",
  od: "or",
  "od-in": "or",
  "or-in": "or",
  odia: "or",
  pa: "pa",
  "pa-in": "pa",
  punjabi: "pa",
  ta: "ta",
  "ta-in": "ta",
  tamil: "ta",
  te: "te",
  "te-in": "te",
  telugu: "te",
  en: "en",
  "en-in": "en",
  english: "en",
};

export function normalizeLanguageKey(
  input?: string | null
): SupportedLanguageKey {
  if (!input) return "hi";
  const normalized = input.trim().toLowerCase();
  return ALIAS_TO_KEY[normalized] ?? "hi";
}

export function getLanguageConfig(
  lang: SupportedLanguageKey | string
): LanguageConfig {
  const key = normalizeLanguageKey(lang);
  return LANG_MAP.get(key) ?? SUPPORTED_LANGUAGES[0];
}

/**
 * Central 10-Language (+ en-IN) Router resolving Sarvam's Odia od-IN vs or-IN split
 * and API-specific language code requirements.
 *
 * - rest_stt (saaras:v4), tts (bulbul:v4-flash), mayura (mayura:v1), doc_ai (sarvam-vision-v1) -> uses `od-IN` for Odia
 * - dictate (dictate-v1-2026-11-05), realtime_stt, document_translation, dubbing -> uses `or-IN` for Odia
 */
export function getSarvamLangCode(
  lang: SupportedLanguageKey | string,
  apiType: SarvamApiType
): string {
  const config = getLanguageConfig(lang);
  switch (apiType) {
    case "dictate":
    case "dictate-v1-2026-11-05":
    case "realtime_stt":
    case "document_translation":
    case "dubbing":
      return config.realtimeCode;
    case "rest_stt":
    case "saaras:v4":
    case "tts":
    case "bulbul:v4-flash":
    case "mayura":
    case "mayura:v1":
    case "doc_ai":
    case "sarvam-vision-v1":
    case "llm":
    default:
      return config.restCode;
  }
}

/**
 * Document AI (`sarvam-vision-v1`) expects `language` instead of `language_code`.
 */
export function getDocAiLanguageParam(
  lang: SupportedLanguageKey | string
): { language: string } {
  return {
    language: getSarvamLangCode(lang, "doc_ai"),
  };
}

export function getHostVoiceConfig(
  lang: SupportedLanguageKey | string,
  speaker: HostId
) {
  const config = getLanguageConfig(lang);
  return config.hosts[speaker];
}
