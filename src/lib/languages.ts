import type { HostId, SarvamApiType, SupportedLanguageKey } from "./types";

export interface LanguageConfig {
  key: SupportedLanguageKey;
  shortCode: string;
  englishName: string;
  nativeName: string;
  scriptFamily: string;
  codeMixLabel: string;
  pureLabel: string;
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

/**
 * Verified native-accented Male (host_a) and Female (host_b) speaker IDs
 * from the live `bulbul:v4-flash` catalog, all configured with pace = 1.0
 * (playback speed 0.25x-2x is applied strictly client-side with preservesPitch).
 */
export const SUPPORTED_LANGUAGES: LanguageConfig[] = [
  {
    key: "hi",
    shortCode: "HI",
    englishName: "Hindi",
    nativeName: "हिन्दी",
    scriptFamily: "Devanagari",
    codeMixLabel: "Hinglish",
    pureLabel: "शुद्ध हिन्दी",
    restCode: "hi-IN",
    realtimeCode: "hi-IN",
    hosts: {
      host_a: {
        name: "Aarav",
        speakerId: "aditya_hi_conversational",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Kavya",
        speakerId: "kavya_hi_conversational",
        pace: 1.0,
        pitch: 0.05,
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
    pureLabel: "সহজ বাংলা",
    restCode: "bn-IN",
    realtimeCode: "bn-IN",
    hosts: {
      host_a: {
        name: "Arnab",
        speakerId: "arnab_bn_conversation",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Roopa",
        speakerId: "roopa_bn_conversational",
        pace: 1.0,
        pitch: 0.05,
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
    pureLabel: "સરળ ગુજરાતી",
    restCode: "gu-IN",
    realtimeCode: "gu-IN",
    hosts: {
      host_a: {
        name: "Bhavik",
        speakerId: "bhavik_gu_conversation",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Pooja",
        speakerId: "pooja_gu_conversational",
        pace: 1.0,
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
    pureLabel: "ಸರಳ ಕನ್ನಡ",
    restCode: "kn-IN",
    realtimeCode: "kn-IN",
    hosts: {
      host_a: {
        name: "Chetan",
        speakerId: "chetan_kn_conversation",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Chaitra",
        speakerId: "chaitra_kn_conversation",
        pace: 1.0,
        pitch: 0.05,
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
    pureLabel: "ലളിത മലയാളം",
    restCode: "ml-IN",
    realtimeCode: "ml-IN",
    hosts: {
      host_a: {
        name: "Midhun",
        speakerId: "midhun_ml_companion",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Anagha",
        speakerId: "anagha_ml_companion",
        pace: 1.0,
        pitch: 0.05,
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
    pureLabel: "सोपी मराठी",
    restCode: "mr-IN",
    realtimeCode: "mr-IN",
    hosts: {
      host_a: {
        name: "Nilesh",
        speakerId: "nilesh_mr_conversation",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Ishita",
        speakerId: "ishita_mr_conversational",
        pace: 1.0,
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
    pureLabel: "ସରଳ ଓଡ଼ିଆ",
    restCode: "od-IN", // CRITICAL: od-IN for REST STT/TTS/Mayura/DocAI
    realtimeCode: "or-IN", // CRITICAL: or-IN for Dictate/Realtime/Dubbing
    hosts: {
      host_a: {
        name: "Debasish",
        speakerId: "debasish_or_narration",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Ipsita",
        speakerId: "ipsita_or_customer",
        pace: 1.0,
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
    pureLabel: "ਸਰਲ ਪੰਜਾਬੀ",
    restCode: "pa-IN",
    realtimeCode: "pa-IN",
    hosts: {
      host_a: {
        name: "Anand",
        speakerId: "anand_pa_conversation",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Harpreet",
        speakerId: "harpreet_pa_narration",
        pace: 1.0,
        pitch: 0.05,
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
    pureLabel: "எளிய தமிழ்",
    restCode: "ta-IN",
    realtimeCode: "ta-IN",
    hosts: {
      host_a: {
        name: "Arun",
        speakerId: "arun_ta_customer",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Meenakshi",
        speakerId: "meenakshi_ta_narration",
        pace: 1.0,
        pitch: 0.05,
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
    pureLabel: "సరళ తెలుగు",
    restCode: "te-IN",
    realtimeCode: "te-IN",
    hosts: {
      host_a: {
        name: "Tarun",
        speakerId: "tarun_te_narration",
        pace: 1.0,
        pitch: -0.04,
      },
      host_b: {
        name: "Kavitha",
        speakerId: "kavitha_te_conversation",
        pace: 1.0,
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
    pureLabel: "Indian English",
    restCode: "en-IN",
    realtimeCode: "en-IN",
    hosts: {
      host_a: {
        name: "Rohan",
        speakerId: "shubh_en_audiobook",
        pace: 1.0,
        pitch: 0,
      },
      host_b: {
        name: "Aditi",
        speakerId: "simran_en_conversation",
        pace: 1.0,
        pitch: 0,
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
