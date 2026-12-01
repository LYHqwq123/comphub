/**
 * Personal identifier masking & desensitization helpers.
 * Ensures names, student IDs, phone numbers, emails, and certificate numbers
 * are masked before rendering, storing, exporting, or drawing share posters.
 */

export function maskPersonName(raw: string | null | undefined): string {
  const clean = (raw ?? '').trim();
  if (!clean) return '';
  const chars = Array.from(clean);
  if (chars.length === 1) return '*';
  if (chars.length === 2) return `${chars[0]}*`;
  if (chars.length === 3) return `${chars[0]}*${chars[2]}`;
  return `${chars[0]}${chars[1]}${'*'.repeat(Math.min(3, chars.length - 3))}${chars[chars.length - 1]}`;
}

export function maskIdentifier(raw: string | null | undefined): string {
  const clean = (raw ?? '').trim();
  if (!clean) return '';
  const chars = Array.from(clean);
  if (chars.length <= 2) return '*'.repeat(chars.length);
  if (chars.length <= 5) {
    return `${chars[0]}${'*'.repeat(chars.length - 2)}${chars[chars.length - 1]}`;
  }
  const head = chars.length >= 10 ? 3 : 2;
  const tail = 2;
  return `${chars.slice(0, head).join('')}****${chars.slice(-tail).join('')}`;
}

export function maskCertificateNo(raw: string | null | undefined): string {
  const clean = (raw ?? '').trim();
  if (!clean) return '';
  const chars = Array.from(clean);
  if (chars.length <= 4) return `${chars[0] ?? '*'}***`;
  if (chars.length <= 7) {
    return `${chars.slice(0, 2).join('')}****${chars.slice(-2).join('')}`;
  }
  return `${chars.slice(0, 4).join('')}****${chars.slice(-3).join('')}`;
}

export function maskAccountLabel(
  realname?: string | null,
  username?: string | null,
): string {
  const maskedReal = maskPersonName(realname);
  const maskedUser = maskIdentifier(username);
  if (maskedReal && maskedUser && maskedReal !== maskedUser) {
    return `${maskedReal} (${maskedUser})`;
  }
  return maskedReal || maskedUser || '省赛认证同学';
}

const PHONE_RE = /(?<!\d)(1[3-9]\d)\d{4}(\d{4})(?!\d)/g;
const ID_CARD_RE = /(?<![0-9A-Za-z])(\d{4})\d{10}(\d{3}[0-9Xx])(?![0-9A-Za-z])/g;
const EMAIL_RE = /([A-Za-z0-9._%+-]{1,2})[A-Za-z0-9._%+-]*(@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

export function sanitizeDesensitizedText(raw: string | null | undefined): string {
  const clean = (raw ?? '').trim();
  if (!clean) return '';
  return clean
    .replace(ID_CARD_RE, '$1**********$2')
    .replace(PHONE_RE, '$1****$2')
    .replace(EMAIL_RE, '$1***$2');
}
