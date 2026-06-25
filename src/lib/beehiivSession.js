/**
 * Beehiiv reader session (subscriber JWT in `token` cookie on publication origin).
 * JWT payload includes publication_id (UUID), subscriber_id, iss: https://app.beehiiv.com
 */

export const BEEHIIV_SESSION_COOKIE_NAME = 'token';

export const BEEHIIV_SESSION_REJECTED_MESSAGE =
  'Invalid or expired session. Copy a fresh token cookie from the publication site after signing in.';

export const BEEHIIV_SESSION_HINT_SHORT = 'token (JWT on the publication domain, e.g. growthunhinged.com)';

/**
 * @param {string} sessionValue
 * @returns {string}
 */
export function normalizeBeehiivSessionValue(sessionValue) {
  if (!sessionValue) return '';
  const trimmed = String(sessionValue).trim();
  if (!trimmed) return '';

  const firstPart = trimmed.split(';')[0]?.trim() || '';
  const pairMatch = firstPart.match(/^token=(.+)$/i);
  const raw = (pairMatch ? pairMatch[1].trim() : firstPart).replace(/^"(.*)"$/, '$1').trim();
  if (raw.split('.').length === 3) return raw;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * @param {string} sessionValue
 * @returns {Record<string, unknown> | null}
 */
export function decodeBeehiivJwtPayload(sessionValue) {
  const jwt = normalizeBeehiivSessionValue(sessionValue);
  if (!jwt || jwt.split('.').length !== 3) return null;
  try {
    const payload = jwt.split('.')[1];
    const pad = '='.repeat((4 - (payload.length % 4)) % 4);
    const json = Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString(
      'utf8'
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * @param {string} hostname
 * @param {string} sessionValue
 * @returns {Record<string, string>}
 */
export function beehiivSessionCookieHeader(hostname, sessionValue) {
  const normalized = normalizeBeehiivSessionValue(sessionValue);
  if (!normalized) return {};
  return { Cookie: `${BEEHIIV_SESSION_COOKIE_NAME}=${normalized}` };
}

/**
 * @param {string} sessionValue
 * @returns {Record<string, string>}
 */
export function beehiivAuthorizationHeader(sessionValue) {
  const normalized = normalizeBeehiivSessionValue(sessionValue);
  if (!normalized) return {};
  return { Authorization: `Bearer ${normalized}` };
}
