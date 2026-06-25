import { POST } from './route';

const mockAdapter = {
  bulkExportFilenameFromListPost: jest.fn((post) => `fn-${post.slug}.md`),
  fetchPublicationPostList: jest.fn(),
};

jest.mock('@/lib/platform', () => ({
  getSessionFromBody: (body) => body?.sid || body?.session || '',
  resolvePlatformAdapter: () => ({ platform: 'substack', adapter: mockAdapter }),
}));

describe('POST /api/bulk/list-posts', () => {
  beforeEach(() => {
    mockAdapter.fetchPublicationPostList.mockReset();
    mockAdapter.bulkExportFilenameFromListPost.mockImplementation((post) => `fn-${post.slug}.md`);
  });

  it('returns 400 when url missing', async () => {
    const req = { json: async () => ({ sid: 's' }) };
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockAdapter.fetchPublicationPostList).not.toHaveBeenCalled();
  });

  it('returns posts with filenames', async () => {
    mockAdapter.fetchPublicationPostList.mockResolvedValueOnce([
      { slug: 'a', title: 'A', post_date: '2024-01-01', post_id: 'a' },
    ]);
    const req = {
      json: async () => ({ url: 'https://example.substack.com', sid: 's' }),
    };
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBe(1);
    expect(body.platform).toBe('substack');
    expect(body.posts[0]).toEqual({
      post_id: 'a',
      slug: 'a',
      title: 'A',
      post_date: '2024-01-01',
      filename: 'fn-a.md',
      is_premium: undefined,
      canonicalUrl: undefined,
      discovered_from_hubs: false,
    });
    expect(mockAdapter.fetchPublicationPostList).toHaveBeenCalledWith(
      'https://example.substack.com',
      's'
    );
  });
});
