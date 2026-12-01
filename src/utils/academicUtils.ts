/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const ORDINAL_SEMESTERS: Record<string, string> = {
  '1': '1st',
  '1st': '1st',
  '2': '2nd',
  '2nd': '2nd',
  '3': '3rd',
  '3rd': '3rd',
  '4': '4th',
  '4th': '4th',
  '5': '5th',
  '5th': '5th',
  '6': '6th',
  '6th': '6th',
  '7': '7th',
  '7th': '7th',
  '8': '8th',
  '8th': '8th',
  '9': '9th',
  '9th': '9th',
};

export function normalizeSemester(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  const cleaned = String(raw).trim().toLowerCase().replace(/semester|sem/gi, '').trim();
  if (!cleaned) return '';
  if (ORDINAL_SEMESTERS[cleaned]) return ORDINAL_SEMESTERS[cleaned];
  const digitMatch = cleaned.match(/^([1-9])(?:st|nd|rd|th)?$/);
  if (digitMatch && ORDINAL_SEMESTERS[digitMatch[1]]) {
    return ORDINAL_SEMESTERS[digitMatch[1]];
  }
  return String(raw).trim();
}

export function normalizeSection(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/^sec(?:tion)?[\s.:_-]*/i, '').trim().toUpperCase();
  return cleaned;
}

export function normalizeStudentId(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw).trim();
}

export function isValidStudentIdFormat(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,24}$/.test(id.trim());
}

export interface DhakaTimeParts {
  year: number;
  month: number;
  day: number;
  dateStr: string;
  tomorrowStr: string;
  weekday: string;
  weekdayIndex: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMinutes: number;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Computes date/time components strictly in Asia/Dhaka (UTC+6)
 * so class routines, live status, and assignment deadline checks never shift on UTC midnight boundaries.
 */
export function getDhakaNowParts(referenceDate: Date = new Date()): DhakaTimeParts {
  // Asia/Dhaka is permanently UTC+06:00 (no DST)
  const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
  const dhakaNow = new Date(referenceDate.getTime() + DHAKA_OFFSET_MS);

  const year = dhakaNow.getUTCFullYear();
  const month = dhakaNow.getUTCMonth() + 1;
  const day = dhakaNow.getUTCDate();
  const hours = dhakaNow.getUTCHours();
  const minutes = dhakaNow.getUTCMinutes();
  const seconds = dhakaNow.getUTCSeconds();
  const weekdayIndex = dhakaNow.getUTCDay();
  const weekday = WEEKDAY_SHORT[weekdayIndex];

  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${year}-${pad(month)}-${pad(day)}`;

  const dhakaTomorrow = new Date(dhakaNow.getTime() + 24 * 60 * 60 * 1000);
  const tomorrowStr = `${dhakaTomorrow.getUTCFullYear()}-${pad(dhakaTomorrow.getUTCMonth() + 1)}-${pad(
    dhakaTomorrow.getUTCDate()
  )}`;

  return {
    year,
    month,
    day,
    dateStr,
    tomorrowStr,
    weekday,
    weekdayIndex,
    hours,
    minutes,
    seconds,
    totalMinutes: hours * 60 + minutes,
  };
}

export function isValidSafeExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const SAFE_CHAT_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_CHAT_DATA_AUDIO_RE = /^data:audio\/(webm|mp4|mpeg|ogg|wav|aac)(?:;\s*codecs=[A-Za-z0-9,._-]+)?;base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_CHAT_DATA_DOC_RE =
  /^data:(application\/pdf|text\/plain|application\/zip|application\/x-zip-compressed|application\/msword|application\/vnd\.openxmlformats-officedocument\.[a-zA-Z0-9._-]+);base64,[A-Za-z0-9+/=\s]+$/i;

export function isSafeImageUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (isValidSafeExternalUrl(trimmed)) return true;
  return SAFE_CHAT_DATA_IMAGE_RE.test(trimmed);
}

export function isSafeChatMediaUrl(url: string, fileType?: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return isValidSafeExternalUrl(trimmed);
  }
  if (fileType === 'image') return SAFE_CHAT_DATA_IMAGE_RE.test(trimmed);
  if (fileType === 'audio') return SAFE_CHAT_DATA_AUDIO_RE.test(trimmed);
  return (
    SAFE_CHAT_DATA_DOC_RE.test(trimmed) ||
    SAFE_CHAT_DATA_IMAGE_RE.test(trimmed) ||
    SAFE_CHAT_DATA_AUDIO_RE.test(trimmed)
  );
}

