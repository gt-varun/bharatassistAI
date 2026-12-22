/**
 * Domain allow-list validator for official Indian government portals
 * Rule 25 compliance: Never render unvalidated external URLs as official portal redirects
 */
const GOV_DOMAINS = ['gov.in', 'nic.in', 'org.in', 'edu.in', 'ac.in'];

export function isValidGovDomain(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.toLowerCase();
    return GOV_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}
