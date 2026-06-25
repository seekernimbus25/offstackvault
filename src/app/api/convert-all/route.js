import { NextResponse } from 'next/server';
import archiver from 'archiver';
import { toDocx, toPdf } from '@/lib/converters';
import { assertSafeTargetUrl } from '@/lib/urlValidation';
import { getSessionFromBody, resolvePlatformAdapter } from '@/lib/platform';
import { BULK_MANIFEST_FILENAME, LEGACY_MANIFEST_FILENAME } from '@/lib/bulkExportCommon';

export const maxDuration = 300;

export async function POST(request) {
  const body = await request.json();
  const { url, format = 'md', browserCapture = false, slugs = null, platform: platformOverride } =
    body;
  const session = getSessionFromBody(body);

  if (!url) {
    return NextResponse.json({ error: 'url is required' }, { status: 400 });
  }
  if (
    slugs !== null &&
    (!Array.isArray(slugs) || slugs.some((s) => typeof s !== 'string' || !s.trim()))
  ) {
    return NextResponse.json({ error: 'slugs must be an array of non-empty strings' }, { status: 400 });
  }

  let hostname;
  let adapter;
  let platform;
  try {
    const parsed = assertSafeTargetUrl(url);
    hostname = parsed.hostname;
    ({ adapter, platform } = resolvePlatformAdapter(url, platformOverride));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  try {
    const { entries, report } = await adapter.fetchAllPosts(url, session || '', {
      browserCapture,
      slugs: Array.isArray(slugs) ? slugs : undefined,
    });
    if (!entries.length) {
      return NextResponse.json(
        {
          error:
            report.posts_listed === 0
              ? 'No posts found — check the URL and your session token'
              : 'No article files could be exported — every per-post fetch failed. See response details.',
          report,
        },
        { status: 404 }
      );
    }

    const manifestPayload = {
      manifest_version: 2,
      ...report,
      threshold_short_body_html_chars: adapter.BULK_SHORT_BODY_WARNING_THRESHOLD,
    };

    const productName =
      platform === 'beehiiv' ? 'Substack and Beehiiv Downloader' : 'Substack and Beehiiv Downloader';

    const chunks = [];
    await new Promise((resolve, reject) => {
      const archive = archiver('zip', { zlib: { level: 6 } });
      archive.on('data', (chunk) => chunks.push(chunk));
      archive.on('end', resolve);
      archive.on('error', reject);

      (async () => {
        const manifestJson = JSON.stringify(manifestPayload, null, 2);
        archive.append(manifestJson, { name: BULK_MANIFEST_FILENAME });
        archive.append(manifestJson, { name: LEGACY_MANIFEST_FILENAME });

        const readme = [
          `${productName} bulk export summary`,
          '========================',
          `Platform: ${platform}`,
          `Publication: ${report.publication}`,
          `Posts in feed: ${report.posts_listed}`,
          `Files written: ${report.files_written}`,
          `Per-post fetch failures: ${report.fetch_failures.length}`,
          `Suspected incomplete: ${report.suspected_incomplete.length}`,
          `Browser capture enabled: ${browserCapture}`,
          '',
          `Open ${BULK_MANIFEST_FILENAME} for fetch_failures and suspected_incomplete.`,
          '',
        ].join('\n');
        archive.append(readme, { name: 'EXPORT_README.txt' });

        for (const { filename, markdown, meta } of entries) {
          const rawMd =
            format === 'md' ? adapter.addBulkExportFrontmatter(markdown, meta) : markdown;

          if (format === 'docx') {
            const buffer = await toDocx(filename.replace(/\.md$/, ''), markdown);
            archive.append(buffer, { name: filename.replace(/\.md$/, '.docx') });
            continue;
          }

          if (format === 'pdf') {
            const buffer = await toPdf(filename.replace(/\.md$/, ''), markdown);
            archive.append(buffer, { name: filename.replace(/\.md$/, '.pdf') });
            continue;
          }

          archive.append(rawMd, { name: filename });
        }

        archive.finalize();
      })().catch(reject);
    });

    const zipBuffer = Buffer.concat(chunks);

    return new NextResponse(zipBuffer, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="newsletterdownloader-${hostname}.zip"`,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
