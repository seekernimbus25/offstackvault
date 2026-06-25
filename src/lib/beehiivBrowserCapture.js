import * as cheerio from 'cheerio';
import TurndownService from 'turndown';
import { assertSafeTargetUrl } from './urlValidation.js';
import {
  beehiivSessionCookieHeader,
  BEEHIIV_SESSION_COOKIE_NAME,
  normalizeBeehiivSessionValue,
} from './beehiivSession.js';

const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });

const CHROME_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CONTENT_SELECTORS = ['#content-blocks', '.post-content', 'article'];

/**
 * @param {import('playwright').BrowserContext} context
 * @param {string} hostname
 * @param {string} sessionValue
 */
async function addSessionCookies(context, hostname, sessionValue) {
  const normalized = normalizeBeehiivSessionValue(sessionValue);
  if (!normalized) return;
  const cookieDomain = hostname.startsWith('www.') ? hostname.slice(4) : hostname;
  await context.addCookies([
    {
      name: BEEHIIV_SESSION_COOKIE_NAME,
      value: normalized,
      domain: `.${cookieDomain}`,
      path: '/',
      secure: true,
      sameSite: 'Lax',
    },
  ]);
}

/**
 * @param {string} url
 * @param {string} sessionValue
 * @param {{ context?: import('playwright').BrowserContext | null, timeoutMs?: number }} [options]
 */
export async function captureBeehiivPostHtml(url, sessionValue, { context = null, timeoutMs = 60000 } = {}) {
  assertSafeTargetUrl(url);
  const parsed = new URL(url);
  const { hostname } = parsed;

  let ownBrowser = null;
  let ctx = context;
  if (!ctx) {
    const { chromium } = await import('playwright');
    ownBrowser = await chromium.launch({ headless: true });
    ctx = await ownBrowser.newContext({ userAgent: CHROME_USER_AGENT });
    await addSessionCookies(ctx, hostname, sessionValue);
  }

  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: timeoutMs });
    let bodyHtml = '';
    for (const sel of CONTENT_SELECTORS) {
      const el = page.locator(sel).first();
      if ((await el.count()) > 0) {
        bodyHtml = await el.innerHTML();
        if (bodyHtml.trim()) break;
      }
    }
    const title = await page.title();
    const bodyMarkdown = bodyHtml.trim() ? td.turndown(bodyHtml) : '';
    const date =
      (await page.locator('time').first().getAttribute('datetime').catch(() => null)) || '';

    return {
      title: title.replace(/\s*\|.*$/, '').trim(),
      author: 'Unknown',
      date,
      bodyHtml,
      bodyMarkdown,
      bodyWordCount: bodyMarkdown.split(/\s+/).filter(Boolean).length,
    };
  } finally {
    await page.close();
    if (ownBrowser) await ownBrowser.close();
  }
}

/**
 * @param {string} publicationUrl
 * @param {string} sessionValue
 * @param {(context: import('playwright').BrowserContext) => Promise<void>} callback
 */
export async function withBeehiivBrowserContext(publicationUrl, sessionValue, callback) {
  const { chromium } = await import('playwright');
  const { hostname } = new URL(publicationUrl);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ userAgent: CHROME_USER_AGENT });
  await addSessionCookies(context, hostname, sessionValue);
  try {
    await callback(context);
  } finally {
    await browser.close();
  }
}

/**
 * Fallback: scrape visible archive links from HTML (no session).
 * @param {string} html
 * @param {string} origin
 */
export function extractPostLinksFromArchiveHtml(html, origin) {
  const $ = cheerio.load(html);
  const links = new Set();
  $(`a[href*="/p/"]`).each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    try {
      const full = new URL(href, origin).href;
      if (full.includes('/p/')) links.add(full);
    } catch {
      // ignore
    }
  });
  return [...links];
}
