/**
 * Discover Beehiiv archive / bulk list endpoints.
 * Reads cookies from ~/Downloads/beehiiv-cookies.txt
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { chromium } from 'playwright';

const COOKIE_FILE = join(homedir(), 'Downloads', 'beehiiv-cookies.txt');
const ARCHIVE_URL = process.env.BEEHIIV_ARCHIVE_URL || 'https://www.growthunhinged.com/archive';
const ORIGIN = new URL(ARCHIVE_URL).origin;

function parseCookieExport(text) {
  const lines = text.trim().split(/\r?\n/).slice(1);
  const cookies = [];
  for (const line of lines) {
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const [name, value, domain] = parts;
    if (!name || !value) continue;
    cookies.push({ name, value, domain });
  }
  return cookies;
}

const raw = readFileSync(COOKIE_FILE, 'utf8');
const cookies = parseCookieExport(raw);
const pwCookies = cookies
  .filter((c) => c.domain.includes(new URL(ORIGIN).hostname.replace(/^www\./, '')))
  .map((c) => ({
    name: c.name,
    value: c.value,
    domain: c.domain.startsWith('.') ? c.domain : `.${c.domain.replace(/^www\./, '')}`,
    path: '/',
    secure: true,
    sameSite: 'Lax',
  }));

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ userAgent: UA });
await context.addCookies(pwCookies);
const page = await context.newPage();

const captured = [];
page.on('response', async (res) => {
  const url = res.url();
  if (!url.includes('growthunhinged.com')) return;
  if (/\.(png|jpg|jpeg|gif|svg|woff|css|js)(\?|$)/i.test(url)) return;
  if (url.includes('cdn-cgi') || url.includes('nectar_analytics')) return;
  let body = '';
  try {
    body = await res.text();
  } catch {
    body = '';
  }
  const isJson = body.trim().startsWith('{') || body.trim().startsWith('[');
  captured.push({
    status: res.status(),
    method: res.request().method(),
    url,
    postData: res.request().postData()?.slice(0, 300) || null,
    isJson,
    bodyLen: body.length,
    bodySnippet: body.slice(0, 500),
    slugCount: (body.match(/\/p\/[a-z0-9-]+/gi) || []).length,
  });
});

console.log('Loading', ARCHIVE_URL);
await page.goto(ARCHIVE_URL, { waitUntil: 'networkidle', timeout: 90000 });

// Click Load more if present
for (let i = 0; i < 8; i++) {
  const loadMore = page.getByText('Load More', { exact: false });
  if ((await loadMore.count()) === 0) break;
  try {
    await loadMore.first().click({ timeout: 3000 });
    await page.waitForTimeout(1500);
    console.log('Clicked Load More', i + 1);
  } catch {
    break;
  }
}

const dom = await page.evaluate(() => {
  const links = [...document.querySelectorAll('a[href*="/p/"]')];
  const hrefs = [...new Set(links.map((a) => a.href))];
  return { postLinkCount: hrefs.length, sample: hrefs.slice(0, 5) };
});

console.log('\nDOM post links:', JSON.stringify(dom, null, 2));
console.log('\nCaptured requests:', captured.length);
for (const c of captured) {
  console.log('\n---');
  console.log(JSON.stringify(c, null, 2));
}

// Sitemap count
try {
  const sm = await fetch(`${ORIGIN}/sitemap.xml`, { signal: AbortSignal.timeout(15000) });
  const xml = await sm.text();
  const postUrls = xml.match(/<loc>[^<]+\/p\/[^<]+<\/loc>/gi) || [];
  console.log('\nSitemap post count:', postUrls.length);
} catch (err) {
  console.log('\nSitemap error:', err.message);
}

await browser.close();
