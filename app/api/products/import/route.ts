import { NextRequest, NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/apiAccess';
import { MAX_IMPORT_BYTES, buildRow, getField, type SheetProduct } from '@/lib/productSheet';
import { readProductFile, type ParsedFile } from '@/lib/productFile';
import { loadLookups, loadProducts, streamBody } from '@/lib/productTransfer';

export const maxDuration = 120;

/** Compares an uploaded file with the live products. Changes nothing. */
export async function POST(req: NextRequest) {
  const denied = await authorizeApi('products');
  if (denied) return denied;

  const file = (await req.formData().catch(() => null))?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a file to import' }, { status: 400 });
  if (!/\.(xlsx|csv)$/i.test(file.name)) return NextResponse.json({ error: 'Use an .xlsx or .csv file' }, { status: 400 });
  if (file.size > MAX_IMPORT_BYTES) return NextResponse.json({ error: 'The file is larger than 4 MB. Export fewer fields or save it as .xlsx' }, { status: 400 });

  let parsed: ParsedFile;
  try {
    parsed = await readProductFile(file.name, new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    return NextResponse.json({ error: `The file could not be read: ${error instanceof Error ? error.message : 'unknown problem'}` }, { status: 400 });
  }
  if (!parsed.fields.includes('id') && !parsed.fields.includes('sku')) {
    return NextResponse.json({ error: 'The first row must contain a "Product ID" or "SKU" column so products can be matched' }, { status: 400 });
  }
  if (parsed.rows.length === 0) return NextResponse.json({ error: 'The file has no product rows' }, { status: 400 });

  try {
    const [products, lookups] = await Promise.all([loadProducts(), loadLookups(parsed.fields)]);
    const byId = new Map(products.map((product) => [String(product.id), product]));
    const bySku = new Map(products.filter((product) => product.sku).map((product) => [String(product.sku).trim().toLowerCase(), product]));
    const seen = new Map<string, number>();

    const rows = parsed.rows.map(({ row, cells }) => {
      const id = cells.id?.trim();
      const sku = cells.sku?.trim().toLowerCase();
      const skuOwner = sku ? bySku.get(sku) : undefined;
      const current: SheetProduct | null = (id ? byId.get(id) : skuOwner) ?? null;
      const result = buildRow(cells, current, lookups);
      const errors = [...result.errors];
      if (id && !current) errors.splice(0, errors.length, { key: 'id', message: `No product has the ID ${id}. Leave the ID empty to create a product` });
      if (current && skuOwner && skuOwner.id !== current.id) errors.push({ key: 'sku', message: `This SKU already belongs to product ${skuOwner.id}` });
      for (const identity of [current ? `id:${current.id}` : '', sku ? `sku:${sku}` : ''].filter(Boolean)) {
        const earlier = seen.get(identity);
        if (earlier && earlier !== row) {
          errors.push({ key: identity.startsWith('id') ? 'id' : 'sku', message: `Row ${earlier} is for the same product` });
          break;
        }
        seen.set(identity, row);
      }
      return {
        row,
        id: current?.id ?? null,
        name: String(current?.name ?? cells.name ?? ''),
        isNew: !id && !current,
        changes: result.changes.map((change) => ({ ...change, from: change.from.slice(0, 300) })),
        errors,
      };
    });

    const body = {
      fields: parsed.fields.filter((key) => !getField(key)?.readOnly),
      ignoredColumns: parsed.ignoredColumns,
      unchanged: rows.filter((row) => row.changes.length === 0 && row.errors.length === 0).length,
      rows: rows.filter((row) => row.changes.length > 0 || row.errors.length > 0),
    };
    return new NextResponse(streamBody(new TextEncoder().encode(JSON.stringify(body))), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Product import check failed:', error);
    return NextResponse.json({ error: 'The current products could not be loaded to compare with your file. Please try again.' }, { status: 502 });
  }
}
