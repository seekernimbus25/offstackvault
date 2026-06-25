import { NextResponse } from 'next/server';
import { assertSafeTargetUrl } from '@/lib/urlValidation';
import { getSessionFromBody, resolvePlatformAdapter } from '@/lib/platform';

export async function POST(request) {
  const body = await request.json();
  const { url, platform: platformOverride } = body;
  const session = getSessionFromBody(body);

  if (!url || !session) {
    return NextResponse.json({ error: 'url and session token are required' }, { status: 400 });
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
    const result = await adapter.validateSession(url, session);
    return NextResponse.json({
      connected: true,
      platform,
      access: result.access || 'token_saved',
      tier: result.tier,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
}
