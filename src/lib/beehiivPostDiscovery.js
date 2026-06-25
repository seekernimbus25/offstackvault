const HUB_CRAWL_MAX_PAGES = 100;
const HUB_FETCH_BATCH_SIZE = 8;

/**
 * @param {string} html
 * @returns {string[]}
 */
export function extractPostSlugsFromHtml(html) {
  if (!html) return [];
  const slugs = new Set();
  for (const match of String(html).matchAll(/\/p\/([a-z0-9][a-z0-9-]*)/gi)) {
    slugs.add(match[1]);
  }
  return [...slugs];
}

/**
 * @param {string} origin
 * @param {(url: string, init?: object) => Promise<Response>} fetchFn
 * @returns {Promise<string[]>}
 */
export async function fetchBeehiivSitemapHubUrls(origin, fetchFn) {
  const defaults = [origin, `${origin}/archive`];
  try {
    const res = await fetchFn(`${origin}/sitemap.xml`, {
      headers: { Accept: 'application/xml,text/xml,*/*' },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return defaults;
    const text = await res.text();
    const urls = [...text.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)].map((m) => m[1].trim());
    const hubs = urls.filter((u) => {
      try {
        return !new URL(u).pathname.includes('/p/');
      } catch {
        return false;
      }
    });
    return [...new Set([...defaults, ...hubs])].slice(0, HUB_CRAWL_MAX_PAGES);
  } catch {
    return defaults;
  }
}

/**
 * Find post slugs linked from hub pages (best-of, tags, authors, etc.) but absent from the archive API.
 *
 * @param {string} origin
 * @param {string[]} knownSlugs
 * @param {(url: string, init?: object) => Promise<Response>} fetchFn
 * @returns {Promise<string[]>}
 */
export async function discoverBeehiivPostSlugsFromHubPages(origin, knownSlugs, fetchFn) {
  const known = new Set(knownSlugs);
  const hubUrls = await fetchBeehiivSitemapHubUrls(origin, fetchFn);
  const discovered = new Set();

  for (let i = 0; i < hubUrls.length; i += HUB_FETCH_BATCH_SIZE) {
    const batch = hubUrls.slice(i, i + HUB_FETCH_BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (pageUrl) => {
        try {
          const res = await fetchFn(pageUrl, {
            headers: { Accept: 'text/html' },
            signal: AbortSignal.timeout(15000),
          });
          if (!res.ok) return [];
          return extractPostSlugsFromHtml(await res.text());
        } catch {
          return [];
        }
      })
    );
    for (const pageSlugs of batchResults) {
      for (const slug of pageSlugs) {
        if (!known.has(slug)) discovered.add(slug);
      }
    }
  }

  return [...discovered].sort();
}
