import { NextResponse } from 'next/server';
import { assertSafeTargetUrl } from '@/lib/urlValidation';
import { getSessionFromBody, resolvePlatformAdapter } from '@/lib/platform';

/** Per-article work can be slow when browser capture is on. */
export const maxDuration = 300;

export async function POST(request) {
  const body = await request.json();
  const { url, slug, browserCapture = false, listPost = null, platform: platformOverride } = body;
  const session = getSessionFromBody(body);

  if (!url || !slug) {
    return NextResponse.json({ error: 'url and slug are required' }, { status: 400 });
  }

  let adapter;
  try {
    assertSafeTargetUrl(url);
    ({ adapter } = resolvePlatformAdapter(url, platformOverride));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  try {
    const { filename, markdown, meta } = await adapter.exportBulkPostEntry(url, session || '', slug, {
      browserCapture: Boolean(browserCapture),
      playwrightContext: null,
      listPost: listPost && typeof listPost === 'object' ? listPost : null,
    });
    const markdownWithFrontmatter = adapter.addBulkExportFrontmatter(markdown, meta);
    return NextResponse.json({
      filename,
      markdown: markdownWithFrontmatter,
      meta,
      platform: adapter.id,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || 'Export failed', slug },
      { status: 500 }
    );
  }
}
