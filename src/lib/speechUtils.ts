import type { LanguageMode } from '../types';

const SPOKEN_HINDI_AMOUNTS: Array<[RegExp, string]> = [
  [/\b(?:dedh|derh)\s+hazaar\b/gi, '1500'],
  [/\b(?:dedh|derh)\s+hajar\b/gi, '1500'],
  [/\b(?:dhai|dhaai)\s+hazaar\b/gi, '2500'],
  [/\b(?:dhai|dhaai)\s+hajar\b/gi, '2500'],
  [/\b(?:dhai|dhaai)\s+sau\b/gi, '250'],
  [/\b(?:dedh|derh)\s+sau\b/gi, '150'],
  [/\bpandra(?:h)?\s+sau\b/gi, '1500'],
  [/\bbarah\s+sau\b/gi, '1200'],
  [/\bgyarah\s+sau\b/gi, '1100'],
  [/\b(?:ek|one)\s+hazaar\b/gi, '1000'],
  [/\b(?:ek|one)\s+hajar\b/gi, '1000'],
  [/\b(?:do|two)\s+hazaar\b/gi, '2000'],
  [/\b(?:do|two)\s+hajar\b/gi, '2000'],
  [/\b(?:teen|three)\s+hazaar\b/gi, '3000'],
  [/\b(?:teen|three)\s+hajar\b/gi, '3000'],
  [/\b(?:char|chaar|four)\s+hazaar\b/gi, '4000'],
  [/\b(?:char|chaar|four)\s+hajar\b/gi, '4000'],
  [/\b(?:paanch|panch|five)\s+hazaar\b/gi, '5000'],
  [/\b(?:paanch|panch|five)\s+hajar\b/gi, '5000'],
  [/\b(?:das|ten)\s+hazaar\b/gi, '10000'],
  [/\b(?:das|ten)\s+hajar\b/gi, '10000'],
  [/\b(?:ek|one)\s+sau\b/gi, '100'],
  [/\b(?:do|two)\s+sau\b/gi, '200'],
  [/\b(?:teen|three)\s+sau\b/gi, '300'],
  [/\b(?:char|chaar|four)\s+sau\b/gi, '400'],
  [/\b(?:paanch|panch|five)\s+sau\b/gi, '500'],
  [/\b(?:cheh|chhah|chhe|six)\s+sau\b/gi, '600'],
  [/\b(?:saat|sat|seven)\s+sau\b/gi, '700'],
  [/\b(?:aath|aat|eight)\s+sau\b/gi, '800'],
  [/\b(?:nau|nine)\s+sau\b/gi, '900'],
  [/\bpachaas\b/gi, '50'],
];

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

/**
 * Cleans and normalizes raw Speech-to-Text output for Indian kirana commands:
 * - Converts Devanagari numerals (१५००) to standard ASCII digits (1500)
 * - Normalizes common spoken Hinglish amount phrases ("paanch sau" -> "500")
 * - Normalizes "Rs. 1,500" / "₹ 1,500" spacing and removes filler stutter whitespace
 * - Preserves customer & product names safely without destructive rewrites
 */
export function normalizeIndianSpeechTranscript(
  rawText: string,
  _language: LanguageMode = 'hinglish',
): string {
  if (typeof rawText !== 'string') return '';

  let cleaned = rawText
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d)
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Normalize spoken Hinglish amounts (e.g. "paanch sau rupaye" -> "500 rupaye")
  for (const [pattern, replacement] of SPOKEN_HINDI_AMOUNTS) {
    cleaned = cleaned.replace(pattern, replacement);
  }

  // Normalize currency shorthand like "Rs. 1,500" or "₹ 1,500" -> "₹1500"
  cleaned = cleaned.replace(
    /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi,
    (_match, num: string) => `₹${num.replace(/,/g, '')}`,
  );

  // Normalize common STT misspellings of kirana terms
  cleaned = cleaned
    .replace(/\budhar\b/gi, 'udhaar')
    .replace(/\bup\s+i\b/gi, 'UPI')
    .replace(/\bg\s*pay\b/gi, 'GPay')
    .replace(/\bphone\s*pe\b/gi, 'PhonePe')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned;
}

export function formatRecordingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getSpeechLocale(language: LanguageMode): string {
  if (language === 'english') return 'en-IN';
  return 'hi-IN';
}

export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
] as const;

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return 'audio/webm';
  }
  const preferred = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of preferred) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'audio/webm';
}

export function sanitizeAudioMimeType(rawMime: string): string | null {
  const base = String(rawMime ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const allowedBase = new Set([
    'audio/webm',
    'audio/mp4',
    'audio/ogg',
    'audio/wav',
    'audio/mpeg',
    'audio/mp3',
    'audio/x-m4a',
  ]);
  return allowedBase.has(base) ? base : null;
}
