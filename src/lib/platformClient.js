import { getBeehiivConnectModalHints } from './beehiivConnectUi.js';
import { getConnectModalHints as getSubstackConnectModalHints } from './substackConnectUi.js';

/** @typedef {'substack' | 'beehiiv'} PlatformId */

/**
 * @param {string} urlString
 * @param {PlatformId | null | undefined} [override]
 * @returns {PlatformId | null}
 */
export function detectPlatform(urlString, override) {
  if (override === 'substack' || override === 'beehiiv') return override;
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    if (host === 'substack.com' || host.endsWith('.substack.com')) return 'substack';
    if (host.endsWith('.beehiiv.com')) return 'beehiiv';
  } catch {
    return null;
  }
  return null;
}

/**
 * @param {string | null | undefined} url
 * @param {PlatformId | null | undefined} platformOverride
 */
export function getConnectModalHints(url, platformOverride) {
  if (!url?.trim()) return null;
  const platform = detectPlatform(url, platformOverride);
  if (platform === 'beehiiv') return getBeehiivConnectModalHints(url);
  if (platform === 'substack') return getSubstackConnectModalHints(url);
  return getSubstackConnectModalHints(url) || getBeehiivConnectModalHints(url);
}

export const SESSION_STORAGE_KEY = 'newsletterdownloader.session';
export const LEGACY_SESSION_KEY = 'substackdownloader.sid';

/**
 * @returns {{ platform: PlatformId | null, token: string } | null}
 */
export function readStoredSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.token) {
        return { platform: parsed.platform || null, token: parsed.token };
      }
    }
  } catch {
    // ignore
  }
  const legacy = window.sessionStorage.getItem(LEGACY_SESSION_KEY);
  if (legacy) return { platform: null, token: legacy };
  return null;
}

/**
 * @param {{ platform: PlatformId | null, token: string }} session
 */
export function writeStoredSession(session) {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  window.sessionStorage.removeItem(LEGACY_SESSION_KEY);
}

export function clearStoredSession() {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  window.sessionStorage.removeItem(LEGACY_SESSION_KEY);
}

/**
 * @param {string} url
 * @param {PlatformId | null} storedPlatform
 * @param {'auto' | PlatformId} platformChoice
 * @returns {PlatformId | undefined}
 */
export function apiPlatformParam(url, storedPlatform, platformChoice) {
  const fromUrl = detectPlatform(url, null);
  if (fromUrl) return fromUrl;
  if (platformChoice === 'substack' || platformChoice === 'beehiiv') return platformChoice;
  if (storedPlatform) return storedPlatform;
  return undefined;
}
