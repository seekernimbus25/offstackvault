import { chromium } from 'playwright';

async function trySitemap(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { url, ok: false, status: res.status };
    const xml = await res.text();
    const posts = [...xml.matchAll(/<loc>(https:\/\/[^<]+\/p\/[^<]+)<\/loc>/g)].map((m) => m[1]);
    return { url, ok: true, postCount: posts.length, samplePost: posts[0] || null, hasBeehiiv: /beehiiv/i.test(xml) };
  } catch (err) {
    return { url, ok: false, error: err.message };
  }
}

const sitemaps = [
  'https://www.therundown.ai/sitemap.xml',
  'https://www.howtheygrow.co/sitemap.xml',
  'https://tldr.tech/sitemap.xml',
  'https://www.bytebytego.com/sitemap.xml',
];

console.log('=== Sitemap probe ===');
const sitemapResults = [];
for (const s of sitemaps) {
  const r = await trySitemap(s);
  sitemapResults.push(r);
  console.log(JSON.stringify(r));
}

const posts = sitemapResults.filter((r) => r.samplePost).map((r) => r.samplePost);
posts.push('https://www.therundown.ai/p/cursor-officially-joins-the-spacex-ai-machine');

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
});
const page = await context.newPage();

console.log('\n=== Playwright post probe ===');
for (const postUrl of [...new Set(posts)]) {
  const apiCalls = [];
  const handler = async (res) => {
    const u = res.url();
    if (u.includes('beehiiv') && (u.includes('/api/') || u.includes('posts'))) {
      apiCalls.push({ status: res.status(), url: u });
    }
  };
  page.on('response', handler);
  console.log('\nPOST', postUrl);
  try {
    await page.goto(postUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(4000);
    const title = await page.title();
    const hasBlocks = await page.locator('#content-blocks').count();
    const markers = await page.evaluate(() => {
      const html = document.documentElement.innerHTML;
      return {
        pubId: (html.match(/pub_[0-9a-f-]{36}/i) || [])[0] || null,
        beehiiv: /beehiiv/i.test(html),
        substack: /substack/i.test(html),
        contentBlocksTextLen: document.getElementById('content-blocks')?.innerText?.length || 0,
      };
    });
    console.log(
      JSON.stringify({
        title: title.slice(0, 100),
        cloudflare: title.includes('Just a moment'),
        hasBlocks,
        markers,
        apiCalls: apiCalls.slice(0, 10),
      })
    );
  } catch (err) {
    console.log('error:', err.message);
  }
  page.off('response', handler);
}

// Deep probe on one Beehiiv post (network + embedded state)
console.log('\n=== Deep probe (therundown.ai) ===');
const deepPage = await context.newPage();
const deepReqs = [];
deepPage.on('request', (r) => {
  const u = r.url();
  if (/api|graphql|posts|beehiiv/i.test(u)) {
    deepReqs.push({ method: r.method(), url: u });
  }
});
const deepUrl = 'https://www.therundown.ai/p/cursor-officially-joins-the-spacex-ai-machine';
await deepPage.goto(deepUrl, { waitUntil: 'networkidle', timeout: 90000 });
const deepEmbedded = await deepPage.evaluate(() => {
  const html = document.documentElement.innerHTML;
  const pubMatch = html.match(/pub_[0-9a-f-]{36}/gi) || [];
  const apiMatch = html.match(/https?:\/\/[^\"'\s]*beehiiv[^\"'\s]*/gi) || [];
  return {
    pubIds: [...new Set(pubMatch)].slice(0, 5),
    beehiivUrls: [...new Set(apiMatch)].slice(0, 10),
    cookieNames: document.cookie
      .split(';')
      .map((p) => p.trim().split('=')[0])
      .filter(Boolean),
    contentBlocksHtmlLen: document.getElementById('content-blocks')?.innerHTML?.length || 0,
  };
});
console.log('deepReqs sample:', JSON.stringify(deepReqs.slice(0, 25), null, 2));
console.log('deepEmbedded:', JSON.stringify(deepEmbedded, null, 2));

// Server fetch vs Playwright on same URL
console.log('\n=== Server fetch vs browser ===');
for (const u of [deepUrl, 'https://www.howtheygrow.co/p/im-back-but-different']) {
  try {
    const res = await fetch(u, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0' },
      signal: AbortSignal.timeout(15000),
      redirect: 'follow',
    });
    const text = await res.text();
    console.log(
      u,
      JSON.stringify({
        status: res.status,
        cf: text.includes('Just a moment'),
        contentBlocks: text.includes('content-blocks'),
        substack: /substack/i.test(text),
        beehiiv: /beehiiv/i.test(text),
      })
    );
  } catch (err) {
    console.log(u, 'fetch error', err.message);
  }
}

await browser.close();
