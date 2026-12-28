'use server';

const PRAG_URL = process.env.NEXT_PUBLIC_B2C_URL || 'https://shop.prag.global';
const B2B_URL = process.env.NEXT_PUBLIC_B2B_URL || 'https://prag.global';

type RevalidateOptions = {
  paths?: string[];
  tags?: string[];
  b2bOnly?: boolean;
  b2cOnly?: boolean;
};

const B2C_TAGS = [
  'product-categories',
  'products-list',
  'featured-products',
  'flash-sale-products',
  'product-by-slug',
  'product-reviews',
  'tech-documents',
  'product-custom-tabs',
  'all-product-slugs',
  'site-settings',
  'wordpress-content',
  'wc-products',
  'wc-settings',
  'wc-stores',
];

const B2B_TAGS = [
  'b2b-categories',
  'b2b-products-list',
  'b2b-product-by-slug',
  'b2b-product-reviews',
  'b2b-tech-documents',
  'b2b-site-settings',
  'b2b-stores',
  'b2b-product-custom-tabs',
  'b2b-all-product-slugs',
  'b2b-hidden-categories',
];

/** Returns the sites that did not refresh, so callers can tell the user. */
export async function revalidateFrontend(options: RevalidateOptions = {}): Promise<string[]> {
  const secret = process.env.REVALIDATE_SECRET || process.env.NEXT_PUBLIC_REVALIDATE_SECRET || 'dev-secret';
  const { paths, tags, b2bOnly, b2cOnly } = options;

  const body = JSON.stringify({
    paths: paths ?? ['/', '/products'],
    tags: tags ?? [],
  });

  const fetchOpts = {
    method: 'POST' as const,
    headers: { 'Content-Type': 'application/json' },
    body,
  };

  const targets: string[] = [];
  if (!b2bOnly) targets.push(PRAG_URL);
  if (!b2cOnly) targets.push(B2B_URL);

  const failed = await Promise.all(
    targets.map(async (base) => {
      try {
        const res = await fetch(`${base}/api/revalidate?secret=${encodeURIComponent(secret)}`, {
          ...fetchOpts,
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) {
          console.warn(`[revalidate] ${base} responded ${res.status}`);
          return new URL(base).host;
        }
        return null;
      } catch (err) {
        console.warn(`[revalidate] ${base} failed:`, err);
        return base.replace(/^https?:\/\//, '');
      }
    })
  );
  return failed.filter((site) => site !== null);
}

export async function revalidateMarketingFrontends() {
  const secret = process.env.REVALIDATE_SECRET || process.env.NEXT_PUBLIC_REVALIDATE_SECRET || 'dev-secret';
  const targets = [
    process.env.MARKETING_REVALIDATE_B2C_URL || process.env.NEXT_PUBLIC_B2C_URL,
    process.env.MARKETING_REVALIDATE_B2B_URL || process.env.NEXT_PUBLIC_B2B_URL,
  ];
  const results = await Promise.all(targets.map(async (base) => {
    if (!base) return false;
    try {
      const response = await fetch(`${base.replace(/\/$/, '')}/api/revalidate?secret=${encodeURIComponent(secret)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths: ['/'], tags: ['marketing-integrations', 'ecommerce-config', 'b2b-public-content'] }),
        signal: AbortSignal.timeout(10_000),
      });
      return response.ok;
    } catch { return false; }
  }));
  return { success: results.every(Boolean), results };
}

export async function revalidateProducts(): Promise<string[]> {
  return revalidateFrontend({
    paths: ['/', '/products', '/products/voltage-stabilizers', '/products/inverters', '/products/batteries', '/products/solar', '/sitemap.xml'],
    tags: [
      'products-list', 'product-by-slug', 'featured-products', 'flash-sale-products',
      'product-categories', 'all-product-slugs', 'product-custom-tabs', 'tech-documents',
      'wc-products', 'wordpress-content', 'product-reviews',
      'b2b-products-list', 'b2b-product-by-slug', 'b2b-categories', 'b2b-all-product-slugs',
      'b2b-product-custom-tabs', 'b2b-tech-documents', 'b2b-product-reviews',
    ],
  });
}

export async function revalidateBlog() {
  await revalidateFrontend({
    paths: ['/blog', '/sitemap.xml'],
    tags: ['wordpress-content'],
    b2cOnly: true,
  });
}

export async function revalidateStores() {
  await revalidateFrontend({
    paths: ['/stores', '/sitemap.xml'],
    tags: ['wc-stores', 'b2b-stores'],
  });
}

export async function revalidateSettings() {
  await revalidateFrontend({
    paths: ['/', '/products', '/sitemap.xml', '/robots.txt'],
    tags: ['site-settings', 'b2b-site-settings', 'wordpress-content', 'wc-settings'],
  });
}

export async function revalidateB2BContent() {
  await revalidateFrontend({
    paths: ['/', '/sitemap.xml', '/robots.txt'],
    tags: ['b2b-site-settings', 'b2b-categories', 'b2b-products-list', 'b2b-public-content', 'b2b-sitemap'],
    b2bOnly: true,
  });
}

export async function revalidateCategories() {
  await revalidateFrontend({
    paths: ['/', '/products', '/sitemap.xml'],
    tags: [
      'product-categories', 'site-settings', 'wc-settings', 'wordpress-content',
      'b2b-categories', 'b2b-hidden-categories', 'b2b-site-settings',
    ],
  });
}
