import type { MarketingDelivery, MarketingIntegrationsConfig, MarketingProvider, SiteMarketingConfig } from './adminStore';

export const MARKETING_PROVIDERS: MarketingProvider[] = [
  'gtm', 'ga4', 'meta', 'tiktok', 'snapchat', 'googleAds', 'linkedin',
  'pinterest', 'x', 'reddit', 'microsoftAds', 'other',
];

export function emptySiteMarketingConfig(): SiteMarketingConfig {
  const providers = Object.fromEntries(MARKETING_PROVIDERS.map((key) => [key, {
    enabled: false,
    delivery: 'off' as MarketingDelivery,
    id: '',
  }])) as SiteMarketingConfig['providers'];
  return { migrated: false, providers };
}

export function emptyMarketingIntegrations(): MarketingIntegrationsConfig {
  return { corporate: emptySiteMarketingConfig(), shop: emptySiteMarketingConfig() };
}

const ID_PATTERNS: Partial<Record<MarketingProvider, RegExp>> = {
  gtm: /^GTM-[A-Z0-9]{4,}$/,
  ga4: /^G-[A-Z0-9]{10}$/,
  meta: /^\d{5,25}$/,
  tiktok: /^C[A-Z0-9]{4,63}$/,
  snapchat: /^[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}$/,
};
const DIRECT_PROVIDERS = new Set<MarketingProvider>(['gtm', 'ga4', 'meta', 'tiktok', 'snapchat']);

function normalizedId(provider: MarketingProvider, value: unknown): string {
  const id = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!id) return '';
  const pattern = ID_PATTERNS[provider];
  if (pattern && !pattern.test(id)) throw new Error(`Invalid ${provider} ID format.`);
  if (!pattern && id.length > 100) throw new Error(`Invalid ${provider} configuration.`);
  return id;
}

export function sanitizeSiteMarketingConfig(input: unknown, current?: SiteMarketingConfig): SiteMarketingConfig {
  if (!input || typeof input !== 'object') throw new Error('Invalid marketing settings.');
  const body = input as Partial<SiteMarketingConfig>;
  if (!body.providers || typeof body.providers !== 'object') throw new Error('Provider settings are required.');
  const providers = { ...emptySiteMarketingConfig().providers };
  for (const key of MARKETING_PROVIDERS) {
    const incoming = (body.providers as Record<string, unknown>)[key];
    if (!incoming || typeof incoming !== 'object') throw new Error(`Missing ${key} settings.`);
    const config = incoming as Record<string, unknown>;
    const enabled = config.enabled === true;
    const rawDelivery = config.delivery;
    if (!['direct', 'gtm', 'off'].includes(String(rawDelivery))) throw new Error(`Invalid ${key} delivery mode.`);
    const delivery = rawDelivery as MarketingDelivery;
    if (key === 'gtm' && delivery === 'gtm') throw new Error('Google Tag Manager cannot be managed by itself.');
    if (delivery === 'direct' && !DIRECT_PROVIDERS.has(key)) throw new Error(`${key} is configured through PRAG's GTM container.`);
    const id = normalizedId(key, config.id);
    if (enabled && delivery === 'direct' && ['gtm', 'ga4', 'meta', 'tiktok', 'snapchat'].includes(key) && !id) {
      throw new Error(`${key} needs an ID for direct delivery.`);
    }
    if (delivery === 'gtm' && id) throw new Error(`${key} IDs must be configured in GTM.`);
    providers[key] = { enabled, delivery: enabled ? delivery : 'off', id: enabled && delivery === 'direct' ? id : '' };
  }
  if (Object.entries(providers).some(([key, value]) => key !== 'gtm' && value.enabled && value.delivery === 'gtm')) {
    const container = providers.gtm;
    if (!container.enabled || container.delivery !== 'direct' || !container.id) {
      throw new Error('Enable a valid direct GTM container before assigning providers to Managed in GTM.');
    }
  }
  return {
    migrated: true,
    providers,
    updatedAt: new Date().toISOString(),
    updatedBy: current?.updatedBy,
  };
}

export function getLegacyMarketingConfig(site: 'corporate' | 'shop', store: { tracking?: { googleAnalyticsId?: string; googleTagManagerId?: string; metaPixelId?: string; tiktokPixelId?: string }; marketingIntegrations?: MarketingIntegrationsConfig }, corporateLegacy?: { googleAnalyticsId?: string; googleTagManagerId?: string; metaPixelId?: string }): SiteMarketingConfig {
  const existing = store.marketingIntegrations?.[site];
  if (existing?.migrated) {
    try { return sanitizeSiteMarketingConfig(existing, existing); }
    catch {
      const disabled = emptySiteMarketingConfig();
      disabled.migrated = true;
      return disabled;
    }
  }
  const values = site === 'shop' ? store.tracking : corporateLegacy;
  const defaultGa = site === 'shop' ? 'G-K1FJPNG5K9' : 'G-K0XL81C7CK';
  const validLegacyId = (key: MarketingProvider, id?: string) => {
    try { return normalizedId(key, id ?? ''); } catch { return ''; }
  };
  const read = (key: 'gtm' | 'ga4' | 'meta' | 'tiktok', id?: string) => ({
    enabled: Boolean(validLegacyId(key, id)), delivery: validLegacyId(key, id) ? 'direct' as const : 'off' as const, id: validLegacyId(key, id),
  });
  return {
    migrated: false,
    providers: {
      ...emptySiteMarketingConfig().providers,
      gtm: read('gtm', values?.googleTagManagerId),
      ga4: read('ga4', values?.googleAnalyticsId || defaultGa),
      meta: read('meta', values?.metaPixelId),
      tiktok: read('tiktok', site === 'shop' ? store.tracking?.tiktokPixelId : undefined),
    },
  };
}

export function publicMarketingConfig(site: SiteMarketingConfig) {
  return {
    migrated: site.migrated,
    providers: Object.fromEntries(MARKETING_PROVIDERS.map((key) => {
      const provider = site.providers[key];
      return [key, { enabled: provider.enabled, delivery: provider.delivery, id: provider.delivery === 'direct' ? provider.id : '' }];
    })),
  };
}
