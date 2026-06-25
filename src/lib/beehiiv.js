import { captureBeehiivPostHtml } from './beehiivBrowserCapture.js';
import {
  beehiivAuthorizationHeader,
  beehiivSessionCookieHeader,
  BEEHIIV_SESSION_REJECTED_MESSAGE,
  decodeBeehiivJwtPayload,
  normalizeBeehiivSessionValue,
} from './beehiivSession.js';
import { tiptapToMarkdown, tiptapWordCount, titleFromTiptapState } from './beehiivTiptap.js';
import { addBulkExportFrontmatter } from './bulkExportCommon.js';
import {
  discoverBeehiivPostSlugsFromHubPages,
  extractPostSlugsFromHtml,
} from './beehiivPostDiscovery.js';

export { extractPostSlugsFromHtml };

export { addBulkExportFrontmatter };

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
};

export const BULK_SHORT_BODY_WARNING_THRESHOLD = 600;

function beehiivFetchInit(origin, sessionValue, extraHeaders = {}) {
  const { hostname } = new URL(origin);
  return {
    headers: {
      ...BROWSER_HEADERS,
      ...beehiivSessionCookieHeader(hostname, sessionValue),
      ...beehiivAuthorizationHeader(sessionValue),
      ...extraHeaders,
    },
  };
}

export function extractPostSlugFromUrl(urlString) {
  try {
    const { pathname } = new URL(urlString);
    const m = pathname.match(/\/p\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  } catch {
    return null;
  }
}

function publicationOriginFromUrl(urlString) {
  const u = new URL(urlString);
  return u.origin;
}

function archiveOriginFromPublicationUrl(publicationUrl) {
  const u = new URL(publicationUrl);
  if (u.pathname === '/' || u.pathname === '') return u.origin;
  if (u.pathname.startsWith('/archive')) return u.origin;
  return u.origin;
}

async function fetchPostMetaInformation(origin, slug, sessionValue) {
  const jwt = normalizeBeehiivSessionValue(sessionValue);
  const res = await fetch(`${origin}/post_meta_information`, {
    method: 'POST',
    ...beehiivFetchInit(origin, sessionValue, {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }),
    body: JSON.stringify({
      slug,
      draft: false,
      ...(jwt ? { jwt_token: jwt } : {}),
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(BEEHIIV_SESSION_REJECTED_MESSAGE);
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch post metadata (${res.status})`);
  }

  return res.json();
}

function stripPublicationSuffix(title) {
  if (!title) return title;
  const stripped = title.replace(/\s+[|\-–—]\s+.+$/, '').trim();
  return stripped || title;
}

/** @returns {{ title: string | null, date: string | null }} */
export function extractBeehiivPageMetadataFromHtml(html) {
  if (!html || typeof html !== 'string') return { title: null, date: null };

  const ogTitle =
    html.match(/property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    html.match(/content=["']([^"']+)["'][^>]*property=["']og:title["']/i)?.[1];
  const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
  const title = stripPublicationSuffix((ogTitle || titleTag || '').trim()) || null;

  const scheduled =
    html.match(/"override_scheduled_at"\s*:\s*"([^"]+)"/)?.[1] ||
    html.match(/"post_date"\s*:\s*"([^"]+)"/)?.[1] ||
    html.match(/"published_at"\s*:\s*"([^"]+)"/)?.[1];
  const date = scheduled ? String(scheduled).slice(0, 10) : null;

  return { title, date };
}

async function fetchPostPageMetadata(origin, slug, sessionValue) {
  try {
    const res = await fetch(`${origin}/p/${encodeURIComponent(slug)}`, {
      ...beehiivFetchInit(origin, sessionValue, { Accept: 'text/html' }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return { title: null, date: null };
    return extractBeehiivPageMetadataFromHtml(await res.text());
  } catch {
    return { title: null, date: null };
  }
}

function humanizeSlug(slug) {
  if (!slug) return null;
  const words = String(slug).replace(/[-_]+/g, ' ').trim();
  if (!words) return null;
  return words.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function resolveBeehiivPostTitle({ meta, listPost, pageMeta, slug, tiptapState }) {
  return (
    listPost?.title ||
    listPost?.web_title ||
    meta?.web_title ||
    meta?.title ||
    pageMeta?.title ||
    titleFromTiptapState(tiptapState) ||
    humanizeSlug(slug) ||
    'Untitled'
  );
}

function markdownFromPostMeta(meta, listPost = null, { slug, pageMeta } = {}) {
  const title = resolveBeehiivPostTitle({
    meta,
    listPost,
    pageMeta,
    slug,
    tiptapState: meta.post_tiptap_state,
  });
  const subtitle = listPost?.web_subtitle || meta.web_subtitle || meta.subtitle || '';
  const author =
    listPost?.authors?.[0]?.name ||
    meta.authors?.[0]?.name ||
    meta.author_name ||
    'Unknown';
  const dateRaw =
    listPost?.post_date ||
    listPost?.override_scheduled_at ||
    meta.override_scheduled_at ||
    meta.post_date ||
    pageMeta?.date ||
    '';
  const date = String(dateRaw).slice(0, 10);
  const bodyMd = tiptapToMarkdown(meta.post_tiptap_state);
  const bodyChars = bodyMd.length;

  const lines = [`# ${title}\n`];
  if (subtitle) lines.push(`*${subtitle}*\n`);
  lines.push(`\n**Author:** ${author}  \n**Date:** ${date}\n\n---\n\n`);
  lines.push(bodyMd || '*(No body returned for this post.)*');

  return {
    title,
    author,
    date,
    markdown: lines.join(''),
    bodyChars,
    paywall_shown: Boolean(meta.paywall_shown),
    contains_subscriber_break: Boolean(meta.contains_subscriber_break),
    tiptapWordCount: tiptapWordCount(meta.post_tiptap_state),
  };
}

export async function fetchArticle(url, sessionValue = '', options = {}) {
  const { browserCapture = false, listPost = null } = options;
  const origin = publicationOriginFromUrl(url);
  const slug = extractPostSlugFromUrl(url);
  if (!slug) throw new Error('Invalid Beehiiv post URL (expected /p/{slug})');

  if (browserCapture) {
    if (!sessionValue) {
      throw new Error('Browser capture requires a valid Beehiiv token cookie.');
    }
    const captured = await captureBeehiivPostHtml(url, sessionValue);
    const title = captured.title || listPost?.title || slug;
    const date = (listPost?.post_date || captured.date || '').slice(0, 10);
    const body = captured.bodyMarkdown || '';
    const lines = [`# ${title}\n\n**Author:** ${captured.author || 'Unknown'}  \n**Date:** ${date}\n\n---\n\n`, body || '*(No content)*'];
    return {
      title,
      author: captured.author || 'Unknown',
      date,
      markdown: lines.join(''),
      browser_capture: true,
      html_body_fallback: true,
    };
  }

  const [meta, pageMeta] = await Promise.all([
    fetchPostMetaInformation(origin, slug, sessionValue),
    fetchPostPageMetadata(origin, slug, sessionValue),
  ]);
  const metaContext = { slug, pageMeta };

  if (meta.paywall_shown) {
    return {
      ...markdownFromPostMeta(meta, listPost, metaContext),
      warnings: {
        paywall_shown: true,
        message:
          'Beehiiv reports a paywall for this post. Sign in with your subscriber token to download the full article.',
      },
    };
  }

  const base = markdownFromPostMeta(meta, listPost, metaContext);
  const warnings =
    base.tiptapWordCount < 80 && meta.contains_subscriber_break && !sessionValue
      ? {
          likely_paywalled_without_token: true,
          message:
            'This looks like a short preview. Connect with your Beehiiv subscriber token for the full article.',
        }
      : null;

  return {
    title: base.title,
    author: base.author,
    date: base.date,
    markdown: base.markdown,
    warnings,
    html_body_fallback: false,
    browser_capture: false,
  };
}

const POSTS_LOADER_QUERY = '_data=routes%2F__loaders%2Fposts';

async function mergeHubDiscoveredPosts(origin, sessionValue, listedPosts) {
  const knownSlugs = listedPosts.map((p) => p.slug);
  const fetchFn = (url, init = {}) =>
    fetch(url, {
      ...beehiivFetchInit(origin, sessionValue, init.headers || {}),
      ...init,
    });

  const extraSlugs = await discoverBeehiivPostSlugsFromHubPages(origin, knownSlugs, fetchFn);
  if (!extraSlugs.length) return listedPosts;

  const merged = [...listedPosts];
  for (const slug of extraSlugs) {
    merged.push({
      post_id: slug,
      slug,
      title: humanizeSlug(slug) || slug,
      post_date: '',
      is_premium: undefined,
      audience: undefined,
      canonicalUrl: `${origin}/p/${encodeURIComponent(slug)}`,
      discovered_from_hubs: true,
    });
  }
  return merged;
}

export async function fetchPublicationPostList(publicationUrl, sessionValue = '') {
  const origin = archiveOriginFromPublicationUrl(publicationUrl);
  const posts = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const url = `${origin}/posts?page=${page}&per_page=25&${POSTS_LOADER_QUERY}`;
    const res = await fetch(
      url,
      beehiivFetchInit(origin, sessionValue, { Accept: 'application/json' })
    );
    if (res.status === 401 || res.status === 403) {
      if (sessionValue) throw new Error(BEEHIIV_SESSION_REJECTED_MESSAGE);
    }
    if (!res.ok) {
      throw new Error(`Failed to fetch posts (${res.status})`);
    }
    const batch = await res.json();
    const batchPosts = batch.posts || [];
    posts.push(...batchPosts);
    totalPages = batch.pagination?.total_pages || 1;
    if (!batchPosts.length) break;
    page += 1;
  }

  const listed = posts.map((p) => ({
    post_id: p.id,
    slug: p.slug,
    title: p.web_title || p.title || p.slug,
    post_date: (p.override_scheduled_at || p.created_at || '').slice(0, 10),
    is_premium: Boolean(p.is_premium),
    audience: p.audience,
    canonicalUrl: `${origin}/p/${encodeURIComponent(p.slug)}`,
    discovered_from_hubs: false,
  }));

  return mergeHubDiscoveredPosts(origin, sessionValue, listed);
}

export function bulkExportFilenameFromListPost(post) {
  const date = post.post_date || '';
  const slug = post.slug || 'post';
  return `${date ? `${date}-` : ''}${slug}.md`;
}

export async function exportBulkPostEntry(publicationUrl, sessionValue, slug, options = {}) {
  const { browserCapture = false, listPost = null, playwrightContext = null } = options;
  const origin = archiveOriginFromPublicationUrl(publicationUrl);
  const postUrl = `${origin}/p/${encodeURIComponent(slug)}`;
  const mergedListPost =
    listPost ||
    (await fetchPublicationPostList(publicationUrl, sessionValue).then((all) =>
      all.find((p) => p.slug === slug)
    ));

  const result = await fetchArticle(postUrl, sessionValue, {
    browserCapture,
    listPost: mergedListPost,
    playwrightContext,
  });

  const { markdown, title } = result;
  const bodyChars = markdown.length;
  const date = (mergedListPost?.post_date || result.date || '').slice(0, 10);
  const filename = `${date ? `${date}-` : ''}${slug}.md`;
  const export_status = bodyChars < 50 ? 'empty_body' : 'ok';
  const short_body_warning = bodyChars > 0 && bodyChars < BULK_SHORT_BODY_WARNING_THRESHOLD;

  const meta = {
    platform: 'beehiiv',
    slug,
    post_id: mergedListPost?.post_id || slug,
    title,
    body_html_chars: bodyChars,
    body_chars: bodyChars,
    markdown_total_chars: markdown.length,
    export_status,
    short_body_warning,
    browser_capture: Boolean(result.browser_capture),
    html_body_fallback: Boolean(result.html_body_fallback),
    is_premium: mergedListPost?.is_premium,
  };

  return { filename, markdown, meta };
}

export async function fetchAllPosts(publicationUrl, sessionValue, options = {}) {
  const { browserCapture = false, slugs } = options;
  const { hostname } = new URL(publicationUrl);

  const allPosts = await fetchPublicationPostList(publicationUrl, sessionValue);
  const hubDiscovered = allPosts.filter((p) => p.discovered_from_hubs).length;
  const selectedSlugSet = Array.isArray(slugs)
    ? new Set(slugs.map((s) => String(s).trim()).filter(Boolean))
    : null;
  const posts = selectedSlugSet
    ? allPosts.filter((post) => selectedSlugSet.has(post.slug))
    : allPosts;

  const entries = [];
  const fetchFailures = [];

  for (const post of posts) {
    try {
      const { filename, markdown, meta } = await exportBulkPostEntry(
        publicationUrl,
        sessionValue,
        post.slug,
        { browserCapture, listPost: post }
      );
      entries.push({ filename, markdown, meta });
    } catch (err) {
      fetchFailures.push({ slug: post.slug, error: err?.message || String(err) });
    }
  }

  const suspectedIncomplete = entries
    .filter((e) => e.meta.export_status === 'empty_body' || e.meta.short_body_warning)
    .map((e) => ({
      filename: e.filename,
      slug: e.meta.slug,
      title: e.meta.title,
      body_chars: e.meta.body_chars,
      export_status: e.meta.export_status,
      short_body_warning: e.meta.short_body_warning,
      browser_capture: e.meta.browser_capture,
    }));

  return {
    entries,
    report: {
      platform: 'beehiiv',
      publication: hostname,
      posts_listed: posts.length,
      hub_discovered: hubDiscovered,
      files_written: entries.length,
      fetch_failures: fetchFailures,
      suspected_incomplete: suspectedIncomplete,
      word_count_discrepancies: [],
      browser_capture: browserCapture,
      generated_at: new Date().toISOString(),
      notes:
        'Beehiiv bulk list uses GET /posts loader plus hub-page discovery (sitemap pages like Best Of, tags, authors). Paid bodies use POST /post_meta_information with your token.',
    },
  };
}

/**
 * @returns {Promise<{ connected: true, access: 'token_saved' | 'paid_confirmed', tier?: string }>}
 */
export async function validateBeehiivSession(publicationUrl, sessionValue) {
  const jwt = normalizeBeehiivSessionValue(sessionValue);
  if (!jwt) throw new Error('Session token is required');

  const origin = archiveOriginFromPublicationUrl(publicationUrl);
  const res = await fetch(`${origin}/current_subscription`, {
    method: 'POST',
    ...beehiivFetchInit(origin, sessionValue, {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }),
    body: JSON.stringify({ jwt_token: jwt }),
    signal: AbortSignal.timeout(20000),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(BEEHIIV_SESSION_REJECTED_MESSAGE);
  }
  if (!res.ok) {
    throw new Error(`Could not validate session: ${res.status}`);
  }

  const data = await res.json();
  if (!data || data.status === 'inactive') {
    throw new Error(BEEHIIV_SESSION_REJECTED_MESSAGE);
  }

  const tier = data.tier || data.tier_names?.[0] || '';
  const paid =
    tier === 'premium' ||
    data.tier_names?.some((t) => String(t).toLowerCase() !== 'free') ||
    Boolean(data.premium_since);

  return {
    connected: true,
    access: paid ? 'paid_confirmed' : 'token_saved',
    tier: tier || undefined,
    publication_id: decodeBeehiivJwtPayload(sessionValue)?.publication_id,
  };
}
