import { NextRequest, NextResponse } from 'next/server';
import { getAccessContext, getSession } from '@/lib/auth';
import { appendAuditLog, readAdminStore, updateAdminStore } from '@/lib/adminStore';
import { getLegacyMarketingConfig, publicMarketingConfig, sanitizeSiteMarketingConfig } from '@/lib/marketingIntegrations';
import { readB2BAdminStore } from '@/lib/b2bAdminStore';
import { revalidateMarketingFrontends } from '@/lib/revalidateFrontend';
import { hasSameOrigin } from '@/lib/requestOrigin';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const context = await getAccessContext(session.token);
  const access = context?.access.marketingIntegrationsAccess ?? 'none';
  const scriptsAccess = context?.access.marketingScriptsAccess ?? 'none';
  if (access === 'none' && scriptsAccess === 'none') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const [store, b2b] = await Promise.all([readAdminStore(), readB2BAdminStore()]);
  const scriptInventory = (sources: Record<string, string>) => Object.fromEntries(Object.entries(sources).map(([name, source]) => {
    const text = source.toLowerCase();
    const matches = [
      /googletagmanager\.com\/gtag|google-analytics\.com|gtag\s*\(|gtm\.js/.test(text) && 'Google',
      /connect\.facebook\.net|fbq\s*\(|facebook\.com\/tr/.test(text) && 'Meta',
      /analytics\.tiktok\.com|ttq\s*\(/.test(text) && 'TikTok',
      /sc-static\.net|snaptr\s*\(/.test(text) && 'Snapchat',
    ].filter(Boolean);
    return [name, matches];
  }).filter(([, matches]) => (matches as string[]).length > 0));
  const corporateLegacy = {
    googleAnalyticsId: b2b.settings.integrations.googleAnalyticsId,
    googleTagManagerId: b2b.settings.integrations.googleTagManagerId,
    metaPixelId: b2b.settings.integrations.metaPixelId,
  };
  return NextResponse.json({
    sites: {
      corporate: publicMarketingConfig(getLegacyMarketingConfig('corporate', store, corporateLegacy)),
      shop: publicMarketingConfig(getLegacyMarketingConfig('shop', store)),
    },
    scriptInventory: {
      corporate: scriptInventory({ 'Scripts → head': b2b.settings.scripts.head, 'Scripts → body': b2b.settings.scripts.body, 'Scripts → footer': b2b.settings.scripts.footer, 'Integrations → custom domain hook': b2b.settings.integrations.customDomainHook, 'Integrations → Zoho One': b2b.settings.integrations.zohoOneScript }),
      shop: scriptInventory({ 'Tracking → head': store.tracking.customHeadScripts, 'Tracking → body': store.tracking.customBodyScripts, 'Tracking → footer': store.tracking.customFooterScripts }),
    },
    access,
    scriptsAccess,
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PUT(req: NextRequest) {
  if (!hasSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const context = await getAccessContext(session.token);
  if (context?.access.marketingIntegrationsAccess !== 'manage') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => null) as { site?: unknown; config?: unknown } | null;
  const site = body?.site;
  if (site !== 'corporate' && site !== 'shop') return NextResponse.json({ error: 'Invalid site.' }, { status: 400 });

  try {
    const current = await readAdminStore();
    const previous = getLegacyMarketingConfig(site, current);
    const nextConfig = sanitizeSiteMarketingConfig(body?.config, previous);
    nextConfig.updatedBy = context.user.email;
    const updated = await updateAdminStore((value) => ({
      ...value,
      marketingIntegrations: {
        corporate: value.marketingIntegrations?.corporate ?? getLegacyMarketingConfig('corporate', value),
        shop: value.marketingIntegrations?.shop ?? getLegacyMarketingConfig('shop', value),
        [site]: nextConfig,
      },
    }));
    await appendAuditLog({
      actorEmail: context.user.email,
      action: 'marketing_integrations.updated',
      target: site,
      details: `Updated ${Object.keys(nextConfig.providers).filter((key) => JSON.stringify(previous.providers[key as keyof typeof previous.providers]) !== JSON.stringify(nextConfig.providers[key as keyof typeof nextConfig.providers])).join(', ') || 'provider modes'}; identifiers redacted.`,
    });

    if (process.env.NODE_ENV === 'production') {
      const propagation = await revalidateMarketingFrontends();
      if (!propagation.success) {
        return NextResponse.json({ success: false, saved: true, error: 'Settings saved, but one or more frontend cache invalidations failed. Retry Save to propagate the change.' }, { status: 502 });
      }
    }
    return NextResponse.json({ success: true, config: publicMarketingConfig(updated.marketingIntegrations![site]) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save marketing settings.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
