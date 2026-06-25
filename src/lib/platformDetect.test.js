import { detectPlatformFromHtml } from './platformDetect.js';

describe('detectPlatformFromHtml', () => {
  it('detects Beehiiv from page markers', () => {
    const html = `
      <html><head></head><body>
        <div id="content-blocks"></div>
        <script src="https://app.beehiiv.com/static/app.js"></script>
      </body></html>
    `;
    expect(detectPlatformFromHtml(html)).toBe('beehiiv');
  });

  it('detects Substack from preloads', () => {
    const html = `
      <html><body>
        <script>window._preloads = {"post":{}}</script>
        <link href="https://cdn.substack.com/css/main.css" />
      </body></html>
    `;
    expect(detectPlatformFromHtml(html)).toBe('substack');
  });

  it('returns null when ambiguous', () => {
    expect(detectPlatformFromHtml('<html><body>Hello</body></html>')).toBeNull();
  });
});
