/**
 * Local paid-subscriber spike. Reads cookies from beehiiv-cookies.txt (Downloads).
 * DO NOT commit cookie files or tokens.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const COOKIE_FILE = join(homedir(), 'Downloads', 'beehiiv-cookies.txt');
const ORIGIN = 'https://www.growthunhinged.com';
const PUB_ID = '92855c78-bedb-495e-8250-a39d9e2b2c4f';
const POST_SLUG = process.env.BEEHIIV_POST_SLUG || 'how-to-build-a-modern-abm-engine';
const POST_URL = `${ORIGIN}/p/${POST_SLUG}`;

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

function cookieHeaderForOrigin(cookies, hostname) {
  const relevant = cookies.filter((c) => {
    const d = (c.domain || '').replace(/^\./, '');
    return hostname === d || hostname.endsWith(`.${d}`) || d.endsWith(hostname);
  });
  return relevant.map((c) => `${c.name}=${c.value}`).join('; ');
}

function decodeJwtPayload(token) {
  try {
    const payload = token.split('.')[1];
    const pad = '='.repeat((4 - (payload.length % 4)) % 4);
    return JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString());
  } catch {
    return null;
  }
}

function wordCount(html) {
  return (html || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
}

const raw = readFileSync(COOKIE_FILE, 'utf8');
const cookies = parseCookieExport(raw);
const hostname = new URL(ORIGIN).hostname;
const cookieHeader = cookieHeaderForOrigin(cookies, hostname);
const tokenCookie = cookies.find((c) => c.name === 'token' && c.domain.includes('growthunhinged'));
const jwt = tokenCookie ? decodeJwtPayload(tokenCookie.value) : null;

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function probe(label, url, extraHeaders = {}) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'application/json, text/html, */*',
      Cookie: cookieHeader,
      ...(tokenCookie ? { Authorization: `Bearer ${tokenCookie.value}` } : {}),
      ...extraHeaders,
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  const cf = text.includes('Just a moment');
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  const contentBlocks = text.includes('content-blocks') || text.includes('id="content-blocks"');
  return {
    label,
    status: res.status,
    cf,
    contentType: res.headers.get('content-type'),
    textLen: text.length,
    contentBlocks,
    bodyWords: contentBlocks ? wordCount(text.match(/id="content-blocks"[\s\S]*?<\/div>/i)?.[0] || '') : wordCount(text.slice(0, 5000)),
    jsonKeys: json && typeof json === 'object' ? Object.keys(json).slice(0, 20) : null,
    jsonSnippet: json ? JSON.stringify(json).slice(0, 400) : text.slice(0, 200),
  };
}

console.log('JWT payload (from token cookie):', jwt);
console.log('POST_URL:', POST_URL);
console.log('Cookie names sent:', cookieHeader.split(';').map((p) => p.trim().split('=')[0]));

const endpoints = [
  ['html_post', POST_URL],
  ['current_subscription', `${ORIGIN}/current_subscription`],
  ['app_api_v2_slug', `https://app.beehiiv.com/api/v2/posts/${POST_SLUG}?publication_id=${PUB_ID}`],
  ['app_api_v2_slug_pub_prefix', `https://app.beehiiv.com/api/v2/posts/${POST_SLUG}?publication_id=pub_${PUB_ID}`],
];

// Remix / same-origin loaders
const remixProbes = [
  [`remix_data`, `${POST_URL}?_data=routes/p/$slug`],
  [`post_json`, `${POST_URL}.json`],
];
for (const [label, url] of remixProbes) {
  try {
    const r = await probe(label, url, { Accept: '*/*' });
    console.log('\n---', label, '---');
    console.log(JSON.stringify(r, null, 2));
  } catch (err) {
    console.log('\n---', label, 'ERROR ---', err.message);
  }
}

// app.beehiiv.com with token cookie on app domain
if (tokenCookie) {
  try {
    const appUrl = `https://app.beehiiv.com/api/v2/posts/${POST_SLUG}?publication_id=${PUB_ID}`;
    const res = await fetch(appUrl, {
      headers: {
        'User-Agent': UA,
        Accept: 'application/json',
        Cookie: `token=${tokenCookie.value}`,
        Authorization: `Bearer ${tokenCookie.value}`,
      },
      signal: AbortSignal.timeout(20000),
    });
    const text = await res.text();
    console.log('\n--- app_api_cookie_on_app_domain ---');
    console.log(res.status, text.slice(0, 500));
  } catch (err) {
    console.log('app cookie error', err.message);
  }
}

for (const [label, url] of endpoints) {
  try {
    const r = label === 'current_subscription'
      ? await fetch(url, {
          method: 'POST',
          headers: { 'User-Agent': UA, Cookie: cookieHeader, Accept: 'application/json' },
          signal: AbortSignal.timeout(20000),
        }).then(async (res) => ({
          label,
          status: res.status,
          jsonSnippet: (await res.text()).slice(0, 300),
        }))
      : await probe(label, url);
    console.log('\n---', label, '---');
    console.log(JSON.stringify(r, null, 2));
  } catch (err) {
    console.log('\n---', label, 'ERROR ---', err.message);
  }
}

// Server-side POST post_meta_information (paid body without Playwright)
if (tokenCookie) {
  try {
    const res = await fetch(`${ORIGIN}/post_meta_information`, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Cookie: cookieHeader,
      },
      body: JSON.stringify({
        slug: POST_SLUG,
        draft: false,
        jwt_token: tokenCookie.value,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const json = await res.json();
    const tiptap = json.post_tiptap_state;
    const nodes = tiptap?.content?.length ?? 0;
    const tiptapChars = JSON.stringify(tiptap || {}).length;
    console.log('\n--- post_meta_information_fetch ---');
    console.log(
      JSON.stringify(
        {
          status: res.status,
          paywall_shown: json.paywall_shown,
          contains_subscriber_break: json.contains_subscriber_break,
          tiptapNodes: nodes,
          tiptapJsonChars: tiptapChars,
        },
        null,
        2
      )
    );
  } catch (err) {
    console.log('\n--- post_meta_information_fetch ERROR ---', err.message);
  }
}

// Playwright: subscriber session + rendered DOM
try {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ userAgent: UA });
  const pwCookies = cookies
    .filter((c) => c.domain.includes('growthunhinged'))
    .map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain.startsWith('.') ? c.domain : `.${c.domain.replace(/^www\./, '')}`,
      path: '/',
      secure: true,
      sameSite: 'Lax',
    }));
  await context.addCookies(pwCookies);
  const page = await context.newPage();
  const metaCapture = [];
  page.on('response', async (res) => {
    const u = res.url();
    if (u.includes('post_meta_information') || u.includes('app.beehiiv.com/api')) {
      let body = '';
      try {
        body = await res.text();
      } catch {
        body = '';
      }
      metaCapture.push({
        status: res.status(),
        method: res.request().method(),
        url: u,
        postData: res.request().postData()?.slice(0, 400) || null,
        bodyKeys: (() => {
          try {
            return Object.keys(JSON.parse(body));
          } catch {
            return null;
          }
        })(),
        bodySnippet: body.slice(0, 600),
      });
    }
  });
  await page.goto(POST_URL, { waitUntil: 'networkidle', timeout: 90000 });
  const dom = await page.evaluate(() => ({
    title: document.title,
    contentWords: document.getElementById('content-blocks')?.innerText?.split(/\s+/).filter(Boolean).length || 0,
    contentHtmlLen: document.getElementById('content-blocks')?.innerHTML?.length || 0,
  }));
  console.log('\n--- playwright_subscriber_dom ---');
  console.log(JSON.stringify(dom, null, 2));
  console.log('\n--- captured_meta_apis ---');
  console.log(JSON.stringify(metaCapture, null, 2));
  await browser.close();
} catch (err) {
  console.log('\n--- playwright ERROR ---', err.message);
}
