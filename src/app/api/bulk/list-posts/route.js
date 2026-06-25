import { NextResponse } from 'next/server';
import { assertSafeTargetUrl } from '@/lib/urlValidation';
import { getSessionFromBody, resolvePlatformAdapter } from '@/lib/platform';

export async function POST(request) {
  const body = await request.json();
  const { url, platform: platformOverride } = body;
  const session = getSessionFromBody(body);

  if (!url) {
    return NextResponse.json({ error: 'url is required' }, { status: 400 });
  }

  let adapter;
  let platform;
  try {
    assertSafeTargetUrl(url);
    ({ adapter, platform } = resolvePlatformAdapter(url, platformOverride));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  try {
    const posts = await adapter.fetchPublicationPostList(url, session || '');
    const items = posts.map((post) => ({
      post_id: post.post_id || post.slug,
      slug: post.slug,
      title: post.title || '',
      post_date: post.post_date || '',
      filename: adapter.bulkExportFilenameFromListPost(post),
      is_premium: post.is_premium,
      canonicalUrl: post.canonicalUrl,
      discovered_from_hubs: Boolean(post.discovered_from_hubs),
    }));
    const hubDiscovered = items.filter((p) => p.discovered_from_hubs).length;
    return NextResponse.json({
      platform,
      publication: new URL(url).hostname,
      count: items.length,
      hub_discovered: hubDiscovered,
      posts: items,
      list_note:
        platform === 'beehiiv'
          ? hubDiscovered > 0
            ? `Included ${hubDiscovered} extra post${hubDiscovered === 1 ? '' : 's'} linked from hub pages (e.g. Best Of) that are not in the main archive feed.`
            : 'Archive list plus hub-page scan (Best Of, tags, authors, etc.).'
          : undefined,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to list posts' }, { status: 500 });
  }
}
