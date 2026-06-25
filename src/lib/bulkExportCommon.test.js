import { buildArticleDownloadFilename, slugifyForFilename } from './bulkExportCommon.js';

describe('bulkExportCommon filenames', () => {
  it('slugifyForFilename normalizes titles', () => {
    expect(slugifyForFilename('Hello World!')).toBe('hello-world');
  });

  it('buildArticleDownloadFilename prefers date-slug like bulk export', () => {
    expect(
      buildArticleDownloadFilename({
        title: 'How to build your GTM strategy from scratch',
        date: '2026-04-25',
        slug: 'how-to-build-your-early-gtm-strategy',
        format: 'md',
      })
    ).toBe('2026-04-25-how-to-build-your-early-gtm-strategy.md');
  });

  it('buildArticleDownloadFilename falls back to slugified title', () => {
    expect(
      buildArticleDownloadFilename({
        title: 'My Post Title',
        format: 'docx',
      })
    ).toBe('my-post-title.docx');
  });
});
