import { NextRequest, NextResponse } from 'next/server';
import { readAdminStore } from '@/lib/adminStore';
import { readB2BAdminStore } from '@/lib/b2bAdminStore';
import { getLegacyMarketingConfig, publicMarketingConfig } from '@/lib/marketingIntegrations';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const site = request.nextUrl.searchParams.get('site');
  if (site !== 'corporate' && site !== 'shop') return NextResponse.json({ error: 'Invalid site.' }, { status: 400 });
  const store = await readAdminStore();
  let legacy;
  if (site === 'corporate') {
    const b2b = await readB2BAdminStore();
    legacy = {
      googleAnalyticsId: b2b.settings.integrations.googleAnalyticsId,
      googleTagManagerId: b2b.settings.integrations.googleTagManagerId,
      metaPixelId: b2b.settings.integrations.metaPixelId,
    };
  }
  const config = getLegacyMarketingConfig(site, store, legacy);
  return NextResponse.json(publicMarketingConfig(config), {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}
