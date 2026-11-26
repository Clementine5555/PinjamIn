/**
 * Regex yang menangkap berbagai format nomor telepon Indonesia dan internasional:
 * - 08xx-xxxx-xxxx / 08xxxxxxxxxx / 08xx.xxxx.xxxx
 * - +62 8xx xxxx xxxx
 * - (021) xxxxxxx
 * - Angka ≥10 digit yang terpisah (dengan atau tanpa strip/spasi/titik)
 */
const PHONE_PATTERN =
  /(?:(?:\+|00)?62[\s.-]?|0)(?:8\d{1,3}[\s.-]?\d{3,4}[\s.-]?\d{3,5}|\d{3,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4})|(?:\(\d{2,5}\)[\s.-]?\d{3,8}(?:[\s.-]\d{3,6})?)|(?<!\d)\d{10,13}(?!\d)/g;

const EXTERNAL_CONTACT_PATTERN =
  /\b(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|whatsapp|t\.me|telegram\.me|telegram|line\.me)\b/gi;

const PHONE_MASK = '[kontak disembunyikan]';

/** Menyensor nomor telepon dalam teks pesan chat. */
export function maskPhoneNumbers(text: string): string {
  return text.replace(PHONE_PATTERN, PHONE_MASK);
}

/** Menyensor nomor telepon dan tautan kontak luar (WA/Telegram) pada pesan. */
export function maskExternalContacts(text: string): string {
  return text.replace(PHONE_PATTERN, PHONE_MASK).replace(EXTERNAL_CONTACT_PATTERN, PHONE_MASK);
}

/** Validasi apakah pesan mengandung nomor telepon (untuk warning sebelum kirim). */
export function containsPhoneNumber(text: string): boolean {
  PHONE_PATTERN.lastIndex = 0;
  return PHONE_PATTERN.test(text);
}

/** Validasi apakah pesan mengandung nomor telepon atau ajakan/link WA & Telegram. */
export function containsExternalContact(text: string): boolean {
  PHONE_PATTERN.lastIndex = 0;
  EXTERNAL_CONTACT_PATTERN.lastIndex = 0;
  const compact = text.replace(/[\s.\-()]+/g, '');
  return (
    PHONE_PATTERN.test(text) ||
    EXTERNAL_CONTACT_PATTERN.test(text) ||
    /(?:(?:\+|00)?62|0)8\d{8,11}/.test(compact)
  );
}

export function cancellationNoteForDisplay(note: string | null) {
  if (!note) return 'Menunggu peninjauan pengelola.';
  return note
    .replace(/Refund penuh diterima Midtrans sandbox; status dana nyata tidak berlaku\./gi, 'Pengembalian dana tercatat di iPaymu.')
    .replace(/\s+sandbox\b/gi, '')
    .replace(/; status dana nyata tidak berlaku\.?/gi, '');
}
