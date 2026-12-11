import { promises as fs } from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { emptyMarketingIntegrations } from './marketingIntegrations';

export type PortalAccess = 'b2c' | 'b2b';

// ─── B2C Page types (mirrors B2B page system) ───────────────────────────────
export interface B2CPageSection {
  id: string;
  title: string;
  type: string;
  visible: boolean;
  summary: string;
  content?: string;
  kicker?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  imageUrl?: string;
  imageAlt?: string;
  mobileImageUrl?: string;
}

export interface B2CPageRecord {
  route: string;
  title: string;
  description: string;
  published: boolean;
  updatedAt: string;
  sections: B2CPageSection[];
}

export const B2B_SECTION_KEYS = [
  'overview',
  'careers',
  'support',
  'seo',
  'redirects',
  'enquiries',
  'distributors',
  'installations',
  'case-studies',
  'solutions',
  'pages',
  'super-settings',
  'site-settings',
  'scripts',
  'smtp',
  'forms',
  'access',
  'launch',
  'audit',
] as const;

export type B2BSectionKey = (typeof B2B_SECTION_KEYS)[number];

export interface ManagedUserState {
  active: boolean;
  portals: PortalAccess[];
  b2bSections?: B2BSectionKey[];
  b2cModules?: AdminModuleKey[];
  marketingIntegrationsAccess?: 'none' | 'view' | 'manage';
  marketingScriptsAccess?: 'none' | 'view' | 'manage';
  marketingAgencyInvite?: boolean;
  marketingAgencyInviteActive?: boolean;
  marketingAgencyInviteEmail?: string;
  marketingAgencyInviteExpiresAt?: string;
  marketingAgencyInvitedBy?: string;
  marketingAgencyInviteEmailSent?: boolean;
}

export type MarketingProvider = 'gtm' | 'ga4' | 'meta' | 'tiktok' | 'snapchat' | 'googleAds' | 'linkedin' | 'pinterest' | 'x' | 'reddit' | 'microsoftAds' | 'other';
export type MarketingDelivery = 'direct' | 'gtm' | 'off';
export interface MarketingProviderConfig {
  enabled: boolean;
  delivery: MarketingDelivery;
  id: string;
}
export interface SiteMarketingConfig {
  migrated: boolean;
  providers: Record<MarketingProvider, MarketingProviderConfig>;
  updatedAt?: string;
  updatedBy?: string;
}
export interface MarketingIntegrationsConfig {
  corporate: SiteMarketingConfig;
  shop: SiteMarketingConfig;
}

export interface WhatsAppChatOption {
  label: string;
  subtitle: string;
  prefill: string;
  number: string;
}

export interface TrackingConfig {
  ecommerceDomain: string;
  googleAnalyticsId: string;
  googleTagManagerId: string;
  googleSearchConsoleVerification: string;
  metaPixelId: string;
  tiktokPixelId: string;
  whatsappChatEnabled: boolean;
  whatsappChatNumber: string;
  whatsappChatText: string;
  whatsappChatOptions: WhatsAppChatOption[];
  customHeadScripts: string;
  customBodyScripts: string;
  customFooterScripts: string;
  /** Zoho SalesIQ widget code hash (e.g. "siq7f354a..."). Rendered as the two-tag
   *  SalesIQ embed on the storefront; kept separate from custom*Scripts because
   *  the SalesIQ snippet must load as two distinct <script> tags. */
  zohoSalesIqCode: string;
}

export interface SmtpConfig {
  provider: 'brevo' | 'microsoft365';
  useWordPressMailer: boolean;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
}

export interface FormRoutingRule {
  formKey: string;
  formName: string;
  fromEmail: string;
  senderName: string;
  recipients: string[];
}

export interface AuditRecord {
  id: string;
  at: string;
  actorEmail: string;
  action: string;
  target: string;
  details?: string;
}

export const ADMIN_MODULE_KEYS = [
  'dashboard',
  'products',
  'media',
  'orders',
  'reports',
  'customers',
  'blog',
  'pages',
  'stores',
  'shipping',
  'siteSettings',
  'adminSettings',
  'marketingIntegrations',
] as const;

export type AdminModuleKey = (typeof ADMIN_MODULE_KEYS)[number];
export type RoleModuleVisibility = Record<string, Partial<Record<AdminModuleKey, boolean>>>;

export interface AdminConfigStore {
  users: Record<string, ManagedUserState>;
  tracking: TrackingConfig;
  smtp: SmtpConfig;
  forms: FormRoutingRule[];
  roleModuleVisibility: RoleModuleVisibility;
  audit: AuditRecord[];
  marketingIntegrations?: MarketingIntegrationsConfig;
  roleMarketingIntegrationsAccess?: Record<string, 'none' | 'view' | 'manage'>;
  b2cPages?: B2CPageRecord[];
}

const FULL_ACCESS: Record<AdminModuleKey, boolean> = {
  dashboard: true,
  products: true,
  media: true,
  orders: true,
  reports: true,
  customers: true,
  blog: true,
  pages: true,
  stores: true,
  shipping: true,
  siteSettings: true,
  adminSettings: true,
  marketingIntegrations: false,
};

// ─── WordPress persistence (production) ──────────────────────────────────────
// When running on Vercel, adminStore reads/writes to WordPress via REST API
// so all data survives deployments. Set WP_APP_USER and WP_APP_PASSWORD
// (a WordPress Application Password) in your Vercel environment variables.
const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';
const WP_APP_USER = process.env.WP_APP_USER || '';
const WP_APP_PASSWORD = process.env.WP_APP_PASSWORD || '';

async function wpAuthHeader(token?: string): Promise<Record<string, string>> {
  // Prefer application-password auth when available; it works even when JWT auth
  // plugins are not present/enabled on the WordPress host.
  if (WP_APP_USER && WP_APP_PASSWORD) {
    const encoded = Buffer.from(`${WP_APP_USER}:${WP_APP_PASSWORD}`).toString('base64');
    return { Authorization: `Basic ${encoded}` };
  }

  if (token) return { Authorization: `Bearer ${token}` };

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('admin_token')?.value;
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // No request cookie context available.
  }

  return {};
}

// ─── Local filesystem (development) ──────────────────────────────────────────
const STORE_PATH = path.join(process.cwd(), '.admin-data', 'ecommerce-admin-config.json');

const DEFAULT_STORE: AdminConfigStore = {
  users: {},
  tracking: {
    ecommerceDomain: 'shop.prag.global',
    googleAnalyticsId: '',
    googleTagManagerId: '',
    googleSearchConsoleVerification: '',
    metaPixelId: '',
    tiktokPixelId: '',
    whatsappChatEnabled: false,
    whatsappChatNumber: '',
    whatsappChatText: 'Chat with us on WhatsApp',
    whatsappChatOptions: [
      { label: 'General Enquiries', subtitle: 'Ask anything', prefill: 'Hi, I have a general enquiry about your products.', number: '2348032170129' },
      { label: 'Sales', subtitle: 'Pricing & product advice', prefill: 'Hi, I am interested in purchasing from PRAG.', number: '2347036463977' },
      { label: 'Support', subtitle: 'Technical help', prefill: 'Hello, I need support from PRAG.', number: '2348111043239' },
      { label: 'Delivery', subtitle: 'Orders & logistics', prefill: 'Hi, I need to inquire about delivery options.', number: '2347036463977' },
    ],
    customHeadScripts: '',
    customBodyScripts: '',
    customFooterScripts: '',
    zohoSalesIqCode: '',
  },
  smtp: {
    provider: 'brevo',
    useWordPressMailer: false,
    host: 'smtp-relay.brevo.com',
    port: 587,
    secure: false,
    username: '',
    password: '',
    fromEmail: 'notifications@prag.global',
    fromName: 'PRAG',
  },
  forms: [
    {
      formKey: 'contact',
      formName: 'Contact Form',
      fromEmail: '',
      senderName: '',
      recipients: [],
    },
    {
      formKey: 'distributor',
      formName: 'Distributor Application',
      fromEmail: '',
      senderName: '',
      recipients: [],
    },
    {
      formKey: 'checkout',
      formName: 'Checkout Notifications',
      fromEmail: '',
      senderName: '',
      recipients: [],
    },
  ],
  roleModuleVisibility: {
    administrator: { ...FULL_ACCESS },
    shop_manager: {
      dashboard: true,
      products: true,
      media: true,
      orders: true,
      reports: true,
      customers: true,
      blog: true,
      stores: true,
      siteSettings: true,
      adminSettings: false,
    },
    author: { media: true, blog: true },
    contributor: { blog: true },
    editor: {
      dashboard: true,
      products: false,
      media: true,
      orders: false,
      reports: false,
      customers: false,
      blog: true,
      stores: false,
      siteSettings: false,
      adminSettings: false,
    },
  },
  roleMarketingIntegrationsAccess: { administrator: 'manage' },
  audit: [],
  marketingIntegrations: emptyMarketingIntegrations(),
  b2cPages: [],
};

function mergeWithDefaults(parsed: Partial<AdminConfigStore>): AdminConfigStore {
  return {
    ...DEFAULT_STORE,
    ...parsed,
    users: parsed.users ?? {},
    tracking: {
      ...DEFAULT_STORE.tracking,
      ...(parsed.tracking ?? {}),
      whatsappChatOptions: Array.isArray(parsed.tracking?.whatsappChatOptions) && parsed.tracking.whatsappChatOptions.length > 0
        ? parsed.tracking.whatsappChatOptions.map((opt) => ({
            label: String(opt?.label ?? '').trim(),
            subtitle: String(opt?.subtitle ?? '').trim(),
            prefill: String(opt?.prefill ?? '').trim(),
            number: String(opt?.number ?? '').trim(),
          }))
        : DEFAULT_STORE.tracking.whatsappChatOptions,
    },
    smtp: { ...DEFAULT_STORE.smtp, ...(parsed.smtp ?? {}) },
    forms: Array.isArray(parsed.forms) ? parsed.forms : DEFAULT_STORE.forms,
    roleModuleVisibility: {
      ...DEFAULT_STORE.roleModuleVisibility,
      ...(parsed.roleModuleVisibility ?? {}),
    },
    audit: Array.isArray(parsed.audit) ? parsed.audit : [],
    roleMarketingIntegrationsAccess: parsed.roleMarketingIntegrationsAccess ?? DEFAULT_STORE.roleMarketingIntegrationsAccess,
    marketingIntegrations: parsed.marketingIntegrations ?? DEFAULT_STORE.marketingIntegrations,
    b2cPages: Array.isArray(parsed.b2cPages) ? parsed.b2cPages : [],
  };
}

// ─── WordPress-backed read/write ──────────────────────────────────────────────

async function readFromWordPress(token?: string): Promise<AdminConfigStore> {
  const res = await fetch(`${WP_API_URL}/prag-core/v1/admin-config`, {
    headers: { 'Content-Type': 'application/json', ...(await wpAuthHeader(token)) },
    cache: 'no-store',
  });
  if (res.status === 204 || (res.status === 404 && !token)) return DEFAULT_STORE;
  if (!res.ok) throw new Error(`WP admin-config GET failed: ${res.status}`);
  const parsed = (await res.json()) as Partial<AdminConfigStore>;
  return mergeWithDefaults(parsed);
}

async function writeToWordPress(data: AdminConfigStore): Promise<void> {
  const res = await fetch(`${WP_API_URL}/prag-core/v1/admin-config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await wpAuthHeader()) },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`WP admin-config POST failed: ${res.status}`);
}

// ─── Local filesystem read/write (dev) ───────────────────────────────────────

async function ensureStoreFile() {
  try {
    const dir = path.dirname(STORE_PATH);
    await fs.mkdir(dir, { recursive: true });
    await fs.access(STORE_PATH);
  } catch {
    try {
      await fs.writeFile(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8');
    } catch {
      // Read-only env — skip initialization.
    }
  }
}

async function writeToFile(data: AdminConfigStore): Promise<void> {
  await ensureStoreFile();
  await fs.writeFile(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

// ─── Public API ───────────────────────────────────────────────────────────────

// Reads ALWAYS come from production WordPress so local dev mirrors the live
// site. Writes in dev go to the local sandbox file only and never reach
// production — edits made locally will not "stick" because the next read
// pulls from WordPress again. This is intentional: production is the single
// source of truth and localhost content can never reach the live site.
export async function readAdminStore(token?: string): Promise<AdminConfigStore> {
  try {
    const remote = await readFromWordPress(token);
    if (process.env.NODE_ENV === 'production') return remote;
    try {
      const local = JSON.parse(await fs.readFile(STORE_PATH, 'utf8')) as Partial<AdminConfigStore>;
      if (!local.marketingIntegrations && !local.roleMarketingIntegrationsAccess && !Object.values(local.users ?? {}).some((user) => user.marketingIntegrationsAccess || user.marketingAgencyInvite || user.marketingScriptsAccess)) return remote;
      const localMarketingUsers = Object.fromEntries(Object.entries(local.users ?? {}).filter(([, user]) => user.marketingIntegrationsAccess || user.marketingAgencyInvite || user.marketingScriptsAccess));
      const users = { ...remote.users };
      for (const [id, localUser] of Object.entries(localMarketingUsers)) {
        users[id] = { ...(remote.users[id] ?? { active: true, portals: ['b2c'] }), ...localUser };
      }
      return {
        ...remote,
        marketingIntegrations: local.marketingIntegrations ?? remote.marketingIntegrations,
        roleMarketingIntegrationsAccess: local.roleMarketingIntegrationsAccess ?? remote.roleMarketingIntegrationsAccess,
        users,
        audit: [...(local.audit ?? []).filter((entry) => entry.action.startsWith('marketing_integrations.') || entry.action.startsWith('marketing_agency.') || entry.action.startsWith('marketing_custom_scripts.')), ...remote.audit],
      };
    } catch {
      return remote;
    }
  } catch {
    if (token || process.env.NODE_ENV === 'production') throw new Error('Failed to read admin store from WordPress');
    return DEFAULT_STORE;
  }
}

export async function writeAdminStore(next: AdminConfigStore): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    await writeToWordPress(next);
  } else {
    await writeToFile(next);
  }
}

export async function updateAdminStore(
  updater: (current: AdminConfigStore) => AdminConfigStore,
): Promise<AdminConfigStore> {
  const current = await readAdminStore();
  const updated = updater(current);
  await writeAdminStore(updated);
  return updated;
}

export async function appendAuditLog(record: Omit<AuditRecord, 'id' | 'at'>) {
  await updateAdminStore((current) => {
    const entryId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const entry: AuditRecord = {
      id: entryId,
      at: new Date().toISOString(),
      ...record,
    };
    return {
      ...current,
      audit: [entry, ...current.audit].slice(0, 500),
    };
  });
}

// ─── B2C Pages helpers ───────────────────────────────────────────────────────

export async function readB2CPages(): Promise<B2CPageRecord[]> {
  const store = await readAdminStore();
  return store.b2cPages ?? [];
}

export async function writeB2CPages(pages: B2CPageRecord[]): Promise<void> {
  await updateAdminStore((current) => ({
    ...current,
    b2cPages: pages,
  }));
}

export async function updateB2CPage(
  route: string,
  updater: (page: B2CPageRecord) => B2CPageRecord,
): Promise<B2CPageRecord[]> {
  const pages = await readB2CPages();
  const idx = pages.findIndex((p) => p.route === route);
  if (idx === -1) throw new Error(`B2C page not found: ${route}`);
  const updated = updater(pages[idx]);
  const nextPages = [...pages];
  nextPages[idx] = { ...updated, updatedAt: new Date().toISOString() };
  await writeB2CPages(nextPages);
  return nextPages;
}

