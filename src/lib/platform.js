import * as beehiiv from './beehiiv.js';
import { getBeehiivConnectModalHints } from './beehiivConnectUi.js';
import * as substack from './substack.js';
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
 * @param {PlatformId} platform
 */
export function getAdapter(platform) {
  if (platform === 'beehiiv') {
    return {
      id: 'beehiiv',
      fetchArticle: beehiiv.fetchArticle,
      fetchPublicationPostList: beehiiv.fetchPublicationPostList,
      exportBulkPostEntry: beehiiv.exportBulkPostEntry,
      fetchAllPosts: beehiiv.fetchAllPosts,
      validateSession: beehiiv.validateBeehiivSession,
      bulkExportFilenameFromListPost: beehiiv.bulkExportFilenameFromListPost,
      addBulkExportFrontmatter: beehiiv.addBulkExportFrontmatter,
      BULK_SHORT_BODY_WARNING_THRESHOLD: beehiiv.BULK_SHORT_BODY_WARNING_THRESHOLD,
      getConnectModalHints: getBeehiivConnectModalHints,
      browserCaptureRequiresSession: true,
      sessionLabel: 'Beehiiv',
    };
  }

  return {
    id: 'substack',
    fetchArticle: substack.fetchArticle,
    fetchPublicationPostList: substack.fetchPublicationPostList,
    exportBulkPostEntry: substack.exportBulkPostEntry,
    fetchAllPosts: substack.fetchAllPosts,
    validateSession: async (url, sid) => {
      await substack.validateSubstackSid(url, sid);
      return { connected: true, access: 'token_saved' };
    },
    bulkExportFilenameFromListPost: substack.bulkExportFilenameFromListPost,
    addBulkExportFrontmatter: substack.addBulkExportFrontmatter,
    BULK_SHORT_BODY_WARNING_THRESHOLD: substack.BULK_SHORT_BODY_WARNING_THRESHOLD,
    getConnectModalHints: getSubstackConnectModalHints,
    browserCaptureRequiresSession: true,
    sessionLabel: 'Substack',
  };
}

/**
 * @param {string} url
 * @param {PlatformId | null | undefined} override
 * @returns {{ platform: PlatformId, adapter: ReturnType<typeof getAdapter> }}
 */
export function resolvePlatformAdapter(url, override) {
  const platform = detectPlatform(url, override);
  if (!platform) {
    throw new Error(
      'Could not detect platform from URL. For custom domains, select Substack or Beehiiv.'
    );
  }
  return { platform, adapter: getAdapter(platform) };
}

/**
 * @param {object} body
 * @returns {string}
 */
export function getSessionFromBody(body) {
  return body?.session || body?.sid || '';
}

/**
 * @param {string | null | undefined} url
 * @param {PlatformId | null | undefined} platformOverride
 * @returns {ReturnType<typeof getSubstackConnectModalHints> | ReturnType<typeof getBeehiivConnectModalHints> | null}
 */
export function getConnectModalHints(url, platformOverride) {
  if (!url?.trim()) return null;
  const platform = detectPlatform(url, platformOverride);
  if (platform === 'beehiiv') return getBeehiivConnectModalHints(url);
  if (platform === 'substack') return getSubstackConnectModalHints(url);
  return getSubstackConnectModalHints(url) || getBeehiivConnectModalHints(url);
}
