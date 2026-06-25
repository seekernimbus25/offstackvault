import {
  discoverBeehiivPostSlugsFromHubPages,
  extractPostSlugsFromHtml,
  fetchBeehiivSitemapHubUrls,
} from './beehiivPostDiscovery.js';

describe('beehiivPostDiscovery', () => {
  it('extractPostSlugsFromHtml finds /p/ links', () => {
    const html = `
      <a href="/p/how-to-build-your-early-gtm-strategy">Guide</a>
      <a href="https://example.com/p/another-post">Other</a>
    `;
    expect(extractPostSlugsFromHtml(html).sort()).toEqual([
      'another-post',
      'how-to-build-your-early-gtm-strategy',
    ]);
  });

  it('discoverBeehiivPostSlugsFromHubPages returns slugs not in archive API', async () => {
    const fetchFn = async (url) => {
      if (url.endsWith('/sitemap.xml')) {
        return {
          ok: true,
          text: async () =>
            '<urlset><url><loc>https://news.example.com/best-of</loc></url></urlset>',
        };
      }
      if (url.endsWith('/best-of')) {
        return {
          ok: true,
          text: async () => '<a href="/p/hidden-guide">Hidden</a>',
        };
      }
      return { ok: true, text: async () => '<html></html>' };
    };

    const extra = await discoverBeehiivPostSlugsFromHubPages(
      'https://news.example.com',
      ['visible-post'],
      fetchFn
    );
    expect(extra).toEqual(['hidden-guide']);
  });

  it('fetchBeehiivSitemapHubUrls skips /p/ entries', async () => {
    const fetchFn = async () => ({
      ok: true,
      text: async () => `
        <urlset>
          <url><loc>https://news.example.com/p/post-a</loc></url>
          <url><loc>https://news.example.com/best-of</loc></url>
        </urlset>
      `,
    });
    const hubs = await fetchBeehiivSitemapHubUrls('https://news.example.com', fetchFn);
    expect(hubs).toContain('https://news.example.com/best-of');
    expect(hubs.some((u) => u.includes('/p/'))).toBe(false);
  });
});
