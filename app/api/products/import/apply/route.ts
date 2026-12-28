import { NextRequest, NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/apiAccess';
import { getSession } from '@/lib/auth';
import { appendAuditLog } from '@/lib/adminStore';
import { buildRow, getField, type ProductTab } from '@/lib/productSheet';
import { loadLookups, loadProductsById, saveTabs, wcRequest } from '@/lib/productTransfer';

export const maxDuration = 300;

const MAX_ROWS = 20;

interface ImportRow { row: number; id: number | null; cells: Record<string, string> }
interface BatchItem { id?: number; error?: { message?: string } }
interface Prepared { row: number; id: number | null; payload: Record<string, unknown>; tabs?: ProductTab[] }

function readRows(value: unknown): ImportRow[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ROWS) return null;
  const valid = value.every((item) => item && Number.isInteger(item.row)
    && (item.id === null || (Number.isInteger(item.id) && item.id > 0))
    && item.cells && typeof item.cells === 'object'
    && Object.values(item.cells).every((cell) => typeof cell === 'string'));
  return valid ? value as ImportRow[] : null;
}

/** Saves a small group of rows. Values are checked again here against the live products. */
export async function POST(req: NextRequest) {
  const denied = await authorizeApi('products');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rows = readRows((await req.json().catch(() => null))?.rows);
  if (!rows) return NextResponse.json({ error: 'Invalid import rows' }, { status: 400 });

  const results: { row: number; ok: boolean; message?: string }[] = [];
  const prepared: Prepared[] = [];
  try {
    const [current, lookups] = await Promise.all([
      loadProductsById(rows.flatMap((row) => (row.id ? [row.id] : []))),
      loadLookups([...new Set(rows.flatMap((row) => Object.keys(row.cells)))]),
    ]);
    for (const { row, id, cells } of rows) {
      const product = id ? current.get(id) : null;
      if (id && !product) { results.push({ row, ok: false, message: 'This product no longer exists' }); continue; }
      const { payload, tabs, errors, changes } = buildRow(cells, product ?? null, lookups);
      if (errors.length > 0) {
        results.push({ row, ok: false, message: errors.map((error) => `${getField(error.key)?.label}: ${error.message}`).join('. ') });
      } else if (changes.length === 0) results.push({ row, ok: true });
      else prepared.push({ row, id, payload, tabs });
    }
  } catch (error) {
    console.error('Product import could not start:', error);
    return NextResponse.json({ error: 'WooCommerce could not be reached. These rows were not saved.' }, { status: 502 });
  }

  const updates = prepared.filter((item) => item.id && Object.keys(item.payload).length > 0);
  const creates = prepared.filter((item) => !item.id);
  const saved: { item: Prepared; id: number }[] = prepared.filter((item) => item.id && !updates.includes(item)).map((item) => ({ item, id: item.id as number }));

  if (updates.length + creates.length > 0) {
    try {
      const res = await wcRequest('/products/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          update: updates.map(({ id, payload }) => ({ id, ...payload })),
          create: creates.map(({ payload }) => payload),
        }),
      }, 240_000);
      const data = await res.json() as { update?: BatchItem[]; create?: BatchItem[] };
      const collect = (items: Prepared[], responses: BatchItem[] = []) => items.forEach((item, index) => {
        const response = responses[index];
        if (response?.id && !response.error) saved.push({ item, id: response.id });
        else results.push({ row: item.row, ok: false, message: response?.error?.message ?? 'WooCommerce did not confirm this row' });
      });
      collect(updates, data.update);
      collect(creates, data.create);
    } catch (error) {
      console.error('Product import batch failed:', error);
      // The request may have been carried out even though the answer never arrived.
      for (const item of [...updates, ...creates]) {
        results.push({ row: item.row, ok: false, message: 'WooCommerce did not confirm this row. Import the same file again: rows already saved will be skipped' });
      }
    }
  }

  await Promise.all(saved.map(async ({ item, id }) => {
    const ok = !item.tabs || await saveTabs(id, item.tabs, session.token);
    results.push(ok ? { row: item.row, ok } : { row: item.row, ok, message: 'Specifications could not be saved. Any other changes in this row were saved' });
  }));

  if (saved.length > 0) {
    // The products are already saved, so a logging problem must not report them as failed.
    await appendAuditLog({
      actorEmail: session.user?.user_email ?? 'unknown',
      action: 'products.imported',
      target: 'products:import',
      details: `Imported ${saved.length} products: ${saved.map(({ id }) => `#${id}`).join(', ')}`,
    }).catch((error) => console.error('Product import was not logged:', error));
  }
  return NextResponse.json({ results: results.sort((a, b) => a.row - b.row) });
}
