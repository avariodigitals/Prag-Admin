import type { Lookups, SheetProduct, Term } from './productSheet';

// Unlike lib/api.ts, every failure here throws: a silently incomplete export or
// comparison could be imported again and damage products.

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';
const PAGE_SIZE = 100;

export async function wcRequest(path: string, init: RequestInit = {}, timeoutMs = 45_000): Promise<Response> {
  const url = new URL(`${WP_API_URL}/wc/v3${path}`);
  url.searchParams.set('consumer_key', process.env.WC_CONSUMER_KEY ?? '');
  url.searchParams.set('consumer_secret', process.env.WC_CONSUMER_SECRET ?? '');
  const res = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`WooCommerce responded with ${res.status}`);
  return res;
}

async function loadAll<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
  const page = (number: number) => wcRequest(`${path}?${new URLSearchParams({ ...params, per_page: String(PAGE_SIZE), page: String(number) })}`);
  const first = await page(1);
  const pages = Number(first.headers.get('X-WP-TotalPages') ?? 1);
  const items = await first.json() as T[];
  const rest = Array.from({ length: Math.max(0, pages - 1) }, (_, index) => index + 2);
  // A few at a time, so WordPress is not flooded.
  for (let i = 0; i < rest.length; i += 3) {
    const batch = await Promise.all(rest.slice(i, i + 3).map(async (number) => (await page(number)).json() as Promise<T[]>));
    items.push(...batch.flat());
  }
  return items;
}

// "edit" returns descriptions as saved. The default adds paragraph tags, which would
// make every product look changed on import.
const PRODUCT_PARAMS = { context: 'edit', status: 'any', orderby: 'id', order: 'asc' };

export interface ProductFilters { search?: string; status?: string; category?: string; stock?: string }

export async function loadProducts(filters: ProductFilters = {}): Promise<SheetProduct[]> {
  const params = {
    ...PRODUCT_PARAMS,
    ...(filters.status && { status: filters.status }),
    ...(filters.category && { category: filters.category }),
    ...(filters.stock && { stock_status: filters.stock }),
  };
  if (!filters.search) return loadAll<SheetProduct>('/products', params);
  // WooCommerce's search does not cover SKUs, so the products page queries both too.
  const [byName, bySku] = await Promise.all([
    loadAll<SheetProduct>('/products', { ...params, search: filters.search }),
    loadAll<SheetProduct>('/products', { ...params, sku: filters.search }),
  ]);
  return [...new Map([...byName, ...bySku].map((product) => [product.id, product])).values()];
}

export async function loadProductsById(ids: number[]): Promise<Map<number, SheetProduct>> {
  if (ids.length === 0) return new Map();
  const products = await loadAll<SheetProduct>('/products', { ...PRODUCT_PARAMS, include: ids.join(',') });
  return new Map(products.map((product) => [product.id, product]));
}

export async function loadLookups(fields: string[]): Promise<Lookups> {
  const [categories, tags] = await Promise.all([
    fields.includes('categories') ? loadAll<Term>('/products/categories') : [],
    fields.includes('tags') ? loadAll<Term>('/products/tags') : [],
  ]);
  return { categories, tags };
}

interface RawDocument { title?: { rendered?: string }; meta?: { file_url?: string; product_id?: string | number } }

export async function addDocuments(products: SheetProduct[], token: string): Promise<void> {
  const byProduct = new Map<string, { title: string; url: string }[]>();
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const res = await fetch(`${WP_API_URL}/wp/v2/prag_document?per_page=100&page=${page}&_fields=id,title,meta`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`Product documents could not be loaded (${res.status})`);
    pages = Number(res.headers.get('X-WP-TotalPages') ?? 1);
    for (const doc of await res.json() as RawDocument[]) {
      const id = String(doc.meta?.product_id ?? '');
      byProduct.set(id, [...(byProduct.get(id) ?? []), { title: doc.title?.rendered ?? '', url: doc.meta?.file_url ?? '' }]);
    }
  }
  for (const product of products) product.documents = byProduct.get(String(product.id)) ?? [];
}

export async function saveTabs(productId: number, tabs: unknown, token: string): Promise<boolean> {
  try {
    const res = await fetch(`${WP_API_URL}/prag-core/v1/products/${productId}/custom-tabs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(tabs),
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok;
  } catch { return false; }
}

/** Vercel limits ordinary responses to 4.5 MB; streamed ones may be larger. */
export function streamBody(bytes: Uint8Array): ReadableStream<Uint8Array> {
  const size = 256 * 1024;
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) { controller.close(); return; }
      controller.enqueue(bytes.slice(offset, offset + size));
      offset += size;
    },
  });
}
