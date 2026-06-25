import {
  extractBeehiivPageMetadataFromHtml,
  resolveBeehiivPostTitle,
} from './beehiiv.js';

describe('beehiiv metadata', () => {
  it('extractBeehiivPageMetadataFromHtml reads og:title and scheduled date', () => {
    const html = `
      <meta property="og:title" content="How to build your GTM strategy from scratch" />
      <script>{"override_scheduled_at":"2026-04-25T04:00:00.000Z"}</script>
    `;
    expect(extractBeehiivPageMetadataFromHtml(html)).toEqual({
      title: 'How to build your GTM strategy from scratch',
      date: '2026-04-25',
    });
  });

  it('resolveBeehiivPostTitle prefers page title over slug', () => {
    expect(
      resolveBeehiivPostTitle({
        meta: {},
        pageMeta: { title: 'Real Title' },
        slug: 'url-slug',
      })
    ).toBe('Real Title');
  });

  it('resolveBeehiivPostTitle humanizes slug when metadata is missing', () => {
    expect(
      resolveBeehiivPostTitle({
        meta: {},
        slug: 'how-to-build-your-early-gtm-strategy',
      })
    ).toBe('How To Build Your Early Gtm Strategy');
  });
});
