import { POST } from './route';

const mockFetchArticle = jest.fn();

jest.mock('@/lib/platform', () => ({
  getSessionFromBody: (body) => body?.sid || body?.session || '',
  resolvePlatformAdapter: () => ({
    platform: 'substack',
    adapter: {
      id: 'substack',
      fetchArticle: (...args) => mockFetchArticle(...args),
    },
  }),
}));

describe('POST /api/convert', () => {
  beforeEach(() => {
    mockFetchArticle.mockReset();
  });

  it('returns 400 when browserCapture is true without sid', async () => {
    const req = {
      json: async () => ({
        url: 'https://example.substack.com/p/foo',
        format: 'md',
        browserCapture: true,
        sid: '',
      }),
    };
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/browserCapture|session cookie|connect\.sid/i);
    expect(mockFetchArticle).not.toHaveBeenCalled();
  });

  it('returns browser_capture in JSON when fetchArticle sets it', async () => {
    mockFetchArticle.mockResolvedValueOnce({
      markdown: '# Title',
      title: 'Title',
      warnings: null,
      html_body_fallback: true,
      browser_capture: true,
    });
    const req = {
      json: async () => ({
        url: 'https://example.substack.com/p/foo',
        sid: 'my-sid',
        format: 'md',
        browserCapture: true,
      }),
    };
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.browser_capture).toBe(true);
    expect(body.platform).toBe('substack');
    expect(body.markdown).toContain('Title');
    expect(mockFetchArticle).toHaveBeenCalledWith('https://example.substack.com/p/foo', 'my-sid', {
      browserCapture: true,
    });
  });
});
