import { NextResponse } from 'next/server';
import { buildArticleDownloadFilename } from '@/lib/bulkExportCommon';
import { toDocx, toPdf } from '@/lib/converters';
import { assertSafeTargetUrl } from '@/lib/urlValidation';
import { getSessionFromBody, resolvePlatformAdapter } from '@/lib/platform';
import { extractPostSlugFromUrl as extractBeehiivSlug } from '@/lib/beehiiv';
import { extractPostSlugFromUrl as extractSubstackSlug } from '@/lib/substack';

export async function POST(request) {
  const body = await request.json();
  const { url, format = 'md', browserCapture = false, platform: platformOverride } = body;
  const session = getSessionFromBody(body);

  if (!url) {
    return NextResponse.json({ error: 'url is required' }, { status: 400 });
  }

  let adapter;
  try {
    assertSafeTargetUrl(url);
    ({ adapter } = resolvePlatformAdapter(url, platformOverride));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  if (browserCapture && !session) {
    return NextResponse.json(
      {
        error:
          adapter.id === 'beehiiv'
            ? 'browserCapture requires a valid Beehiiv token cookie'
            : 'browserCapture requires a valid session cookie (substack.sid on *.substack.com, connect.sid on custom domains)',
      },
      { status: 400 }
    );
  }

  try {
    const result = await adapter.fetchArticle(url, session || '', { browserCapture });
    const { markdown, title, date, warnings, html_body_fallback, browser_capture } = result;
    const extractSlug = adapter.id === 'beehiiv' ? extractBeehiivSlug : extractSubstackSlug;
    const slug = extractSlug(url);
    const filename = buildArticleDownloadFilename({ title, date, slug, format });

    if (format === 'docx') {
      const buffer = await toDocx(title, markdown);
      return new NextResponse(buffer, {
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }

    if (format === 'pdf') {
      const buffer = await toPdf(title, markdown);
      return new NextResponse(buffer, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }

    return NextResponse.json({
      markdown,
      title,
      filename,
      warnings: warnings ?? null,
      html_body_fallback: Boolean(html_body_fallback),
      browser_capture: Boolean(browser_capture),
      platform: adapter.id,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
