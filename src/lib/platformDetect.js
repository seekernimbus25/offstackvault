/** @typedef {'substack' | 'beehiiv'} PlatformId */

/**
 * Infer platform from fetched HTML (custom domains).
 * @param {string} html
 * @returns {PlatformId | null}
 */
export function detectPlatformFromHtml(html) {
  if (!html || typeof html !== 'string') return null;
  const lower = html.toLowerCase();

  let beehiivScore = 0;
  let substackScore = 0;

  if (lower.includes('beehiiv-images-production')) beehiivScore += 3;
  if (lower.includes('app.beehiiv.com')) beehiivScore += 3;
  if (lower.includes('content-blocks')) beehiivScore += 2;
  if (lower.includes('post_meta_information')) beehiivScore += 2;
  if (/\.beehiiv\.com/.test(lower)) beehiivScore += 5;

  if (lower.includes('cdn.substack.com') || lower.includes('substackcdn.com')) substackScore += 3;
  if (lower.includes('substack.com/api')) substackScore += 2;
  if (lower.includes('window._preloads') || lower.includes('window["__preloads"]')) substackScore += 2;
  if (/\.substack\.com/.test(lower)) substackScore += 5;

  if (beehiivScore > substackScore && beehiivScore >= 2) return 'beehiiv';
  if (substackScore > beehiivScore && substackScore >= 2) return 'substack';
  return null;
}

/**
 * @param {string} urlString
 * @returns {{ origin: string, path: string }}
 */
export function publicationProbeUrl(urlString) {
  const u = new URL(urlString);
  return { origin: u.origin, path: u.pathname };
}
