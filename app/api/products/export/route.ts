import { NextRequest, NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/apiAccess';
import { getSession } from '@/lib/auth';
import { appendAuditLog } from '@/lib/adminStore';
import { PRODUCT_FIELDS } from '@/lib/productSheet';
import { writeProductFile } from '@/lib/productFile';
import { addDocuments, loadProducts, streamBody } from '@/lib/productTransfer';

export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const denied = await authorizeApi('products');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const params = req.nextUrl.searchParams;
  const format = params.get('format') === 'csv' ? 'csv' : 'xlsx';
  const requested = new Set((params.get('fields') ?? '').split(','));
  // The ID is always included: it is how an import finds the right product.
  const fields = PRODUCT_FIELDS.filter((field) => field.key === 'id' || requested.has(field.key));
  if (fields.length < 2) return NextResponse.json({ error: 'Select at least one field' }, { status: 400 });

  try {
    const products = await loadProducts({
      search: params.get('search') ?? '', status: params.get('status') ?? '',
      category: params.get('category') ?? '', stock: params.get('stock') ?? '',
    });
    if (fields.some((field) => field.key === 'documents')) await addDocuments(products, session.token);
    const file = await writeProductFile(products, fields, format);
    await appendAuditLog({
      actorEmail: session.user?.user_email ?? 'unknown',
      action: 'products.exported',
      target: `products:${format}`,
      details: `Exported ${products.length} products (${fields.length} fields)`,
    });
    return new NextResponse(streamBody(file), {
      headers: {
        'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="products-${new Date().toISOString().slice(0, 10)}.${format}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Product export failed:', error);
    return NextResponse.json({ error: 'The products could not all be loaded, so no file was created. Please try again.' }, { status: 502 });
  }
}
