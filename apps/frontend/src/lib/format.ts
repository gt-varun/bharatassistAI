/**
 * Formatting helpers for the register. Dates are rendered in the short,
 * unambiguous form a notification uses (12 Mar 2026) rather than a locale
 * default that can flip day and month.
 */

const DAY_MS = 86_400_000;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

const indiaLocale = (language = 'en'): string => `${language.split('-')[0]}-IN`;

function parseDate(value: string | Date): Date {
  if (typeof value === 'string') {
    const parts = DATE_ONLY.exec(value);
    if (parts) return new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  }
  return new Date(value);
}

function calendarDayNumber(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month, day) / DAY_MS);
}

export function formatDate(value: string | Date | null | undefined, language = 'en'): string {
  if (!value) return '—';
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(indiaLocale(language), {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function formatDateShort(value: string | Date | null | undefined, language = 'en'): string {
  if (!value) return '—';
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(indiaLocale(language), { day: '2-digit', month: 'short' });
}

export function daysUntil(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const parts = DATE_ONLY.exec(value);
    if (parts) {
      const now = new Date();
      return calendarDayNumber(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])) -
        calendarDayNumber(now.getFullYear(), now.getMonth(), now.getDate());
    }
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / DAY_MS);
}

export function daysSince(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.floor((Date.now() - date.getTime()) / DAY_MS);
}

/** PRD §12: a record unverified for more than 90 days is flagged in the UI. */
export function isStale(lastVerifiedAt: string | Date | null | undefined): boolean {
  const age = daysSince(lastVerifiedAt);
  return age !== null && age > 90;
}

export function relativeVerified(value: string | Date | null | undefined): { key: string; count?: number } {
  const age = daysSince(value);
  if (age === null) return { key: 'record.notVerified' };
  if (age <= 0) return { key: 'record.verifiedToday' };
  if (age === 1) return { key: 'record.verifiedYesterday' };
  if (age < 30) return { key: 'record.verifiedDaysAgo', count: age };
  if (age < 60) return { key: 'record.verifiedLastMonth' };
  return { key: 'record.verifiedMonthsAgo', count: Math.floor(age / 30) };
}

/** Two-letter monogram for avatars: "Varun Y R" → "VR", "9845…" → "91". */
export function initials(name: string | null | undefined): string {
  if (!name) return 'BA';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Masks a phone number for display: 9845012345 → 98450 ••• 45. */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return phone;
  return `${digits.slice(0, 5)} ••• ${digits.slice(-2)}`;
}

/** Builds a stable, human-readable record id from a scheme's source ref. */
export function recordRef(sourceRef: string | null | undefined, slug: string): string {
  if (sourceRef && sourceRef.trim()) return sourceRef.trim();
  return slug ? slug.toUpperCase().replace(/-/g, '/') : 'UNREFERENCED';
}
