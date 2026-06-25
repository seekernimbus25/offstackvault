import { NextResponse } from 'next/server';
import { detectPlatform } from '@/lib/platform';
import { detectPlatformFromHtml } from '@/lib/platformDetect';
import { assertSafeTargetUrl } from '@/lib/urlValidation';

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml',
};

export async function POST(request) {
  const body = await request.json();
  const { url } = body;

  if (!url) {
    return NextResponse.json({ error: 'url is required' }, { status: 400 });
  }

  try {
    assertSafeTargetUrl(url);
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  const fromHost = detectPlatform(url, null);
  if (fromHost) {
    return NextResponse.json({ platform: fromHost, source: 'hostname' });
  }

  try {
    const parsed = new URL(url);
    const targets = [url, parsed.origin];
    for (const target of targets) {
      const res = await fetch(target, {
        headers: BROWSER_HEADERS,
        redirect: 'follow',
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      const platform = detectPlatformFromHtml(html);
      if (platform) {
        return NextResponse.json({ platform, source: 'html' });
      }
    }
    return NextResponse.json({ platform: null, source: null });
  } catch {
    return NextResponse.json({ platform: null, source: null });
  }
}
