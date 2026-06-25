/**
 * Connect-modal hints for Beehiiv publications (client-only).
 */

/**
 * @param {string} validationUrl
 * @returns {null | {
 *   origin: string,
 *   publicationLoginUrl: string,
 *   expectedCookieName: 'token',
 *   isBeehiivHost: boolean,
 * }}
 */
export function getBeehiivConnectModalHints(validationUrl) {
  if (!validationUrl || typeof validationUrl !== 'string') return null;
  try {
    const u = new URL(validationUrl.trim());
    const host = u.hostname.toLowerCase();
    const isBeehiivHost = host.endsWith('.beehiiv.com');
    return {
      origin: u.origin,
      publicationLoginUrl: `${u.origin}/login`,
      expectedCookieName: 'token',
      isBeehiivHost,
    };
  } catch {
    return null;
  }
}
