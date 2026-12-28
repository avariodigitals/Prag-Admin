export const dynamic = 'force-dynamic';

import { getSession, isSuperAdmin } from '@/lib/auth';
import { getProducts, getProductCategories } from '@/lib/api';
import Image from 'next/image';
import Link from 'next/link';
import ProductActions from './ProductActions';
import QuickEditButton from './QuickEditButton';
import ProductTransfer from './ProductTransfer';

interface Props { searchParams: Promise<{ page?: string; search?: string; status?: string; category?: string; orderby?: string; order?: string; stock?: string }> }

const STATUS_BADGE: Record<string, string> = {
  publish: 'bg-green-100 text-green-700',
  draft: 'bg-gray-100 text-gray-600',
  pending: 'bg-yellow-100 text-yellow-700',
  private: 'bg-purple-100 text-purple-700',
};

function pageHref(page: number, params: { search?: string; status?: string; category?: string; orderby?: string; order?: string; stock?: string }) {
  const qs = new URLSearchParams();
  qs.set('page', String(page));
  if (params.search) qs.set('search', params.search);
  if (params.status) qs.set('status', params.status);
  if (params.category) qs.set('category', params.category);
  if (params.orderby) qs.set('orderby', params.orderby);
  if (params.order) qs.set('order', params.order);
  if (params.stock) qs.set('stock', params.stock);
  return `?${qs.toString()}`;
}

export default async function ProductsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const session = await getSession();
  const page = Number(sp.page ?? 1);
  const orderby = sp.orderby ?? '';
  const order = sp.order ?? '';
  const [productResult, categories] = await Promise.all([
    getProducts(page, sp.search ?? '', sp.status ?? 'any', sp.category ?? '', orderby, order, sp.stock ?? ''),
    getProductCategories(),
  ]);
  const { data: products, total } = productResult;
  const totalPages = Math.ceil(total / 20);
  const canManageAccess = session ? await isSuperAdmin(session.token) : false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Products</h1>
        <p className="text-gray-500 text-sm mt-1">{total} total products in WooCommerce</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link href="/dashboard/products/new" className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-700 text-white hover:bg-sky-800 transition-colors">Create Product</Link>
          <ProductTransfer filters={{ search: sp.search, status: sp.status, category: sp.category, stock: sp.stock }} />
          {canManageAccess && (
            <Link href="/dashboard/admin-settings" className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-900 text-white hover:bg-black transition-colors">Manage Access</Link>
          )}
        </div>
      </div>

      <form className="flex flex-col md:flex-row gap-3">
        <input name="search" defaultValue={sp.search} placeholder="Search by name or SKU..."
          className="h-10 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 w-full md:w-64" />
        <select name="status" defaultValue={sp.status ?? 'any'}
          className="h-10 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 w-full md:w-auto">
          <option value="any">All Status</option>
          <option value="publish">Published</option>
          <option value="draft">Draft</option>
          <option value="pending">Pending</option>
        </select>
        <select name="category" defaultValue={sp.category ?? ''}
          className="h-10 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 w-full md:w-auto">
          <option value="">All Categories</option>
          {categories.map((c: { id: number; name: string }) => (
            <option key={c.id} value={String(c.id)}>{c.name}</option>
          ))}
        </select>
        <select name="stock" defaultValue={sp.stock ?? ''}
          className="h-10 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 w-full md:w-auto">
          <option value="">All Stock</option>
          <option value="instock">In Stock</option>
          <option value="outofstock">Out of Stock</option>
          <option value="onbackorder">On Backorder</option>
        </select>
        <select name="orderby" defaultValue={orderby}
          className="h-10 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 w-full md:w-auto">
          <option value="">Sort: Default</option>
          <option value="price">Price</option>
          <option value="title">Name</option>
          <option value="sku">SKU</option>
          <option value="date">Date Created</option>
          <option value="modified">Date Modified</option>
          <option value="id">Product ID</option>
        </select>
        <select name="order" defaultValue={order || 'desc'}
          className="h-10 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 w-full md:w-auto">
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </select>
        <button type="submit" className="h-10 px-5 bg-sky-700 text-white rounded-xl text-sm font-medium hover:bg-sky-800 transition-colors w-full md:w-auto">Filter</button>
      </form>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Product', 'Status', 'Stock', 'Price', 'Featured', 'Actions'].map(h => (
                  <th key={h} className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
                )).flatMap((node, i) => i === 0 ? [
                  node,
                  <th key="SKU" className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <Link href={pageHref(page, { ...sp, orderby: 'sku', order: orderby === 'sku' && order === 'asc' ? 'desc' : 'asc' })} className="hover:text-sky-700 inline-flex items-center gap-1">
                      SKU
                      {orderby === 'sku' && <span className="text-sky-700">{order === 'asc' ? '↑' : '↓'}</span>}
                    </Link>
                  </th>
                ] : [node])}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {products.length === 0
                ? <tr><td colSpan={7} className="px-6 py-10 text-center text-gray-400">No products found</td></tr>
                : products.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-gray-100 overflow-hidden shrink-0 relative">
                          {p.images?.[0] && <Image src={p.images[0].src} alt={p.name} fill className="object-contain p-1" sizes="40px" unoptimized />}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900 line-clamp-1 max-w-[200px]">{p.name}</p>
                          <p className="text-xs text-gray-400">#{p.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs font-mono text-gray-500">
                      {p.sku || '—'}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${STATUS_BADGE[p.status] ?? 'bg-gray-100 text-gray-600'}`}>{p.status}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-xs font-medium ${p.stock_status === 'instock' ? 'text-green-600' : 'text-red-500'}`}>
                        {p.stock_status === 'instock' ? 'In Stock' : 'Out of Stock'}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-900">
                      {p.price ? `₦${Number(p.price).toLocaleString('en-NG')}` : '—'}
                    </td>
                    <td className="px-6 py-4">
                      <ProductActions id={p.id} field="featured" value={p.featured} label="Featured" />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Link href={`/dashboard/products/${p.id}`}
                          title="Open full product editor"
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-700 text-white hover:bg-sky-800 transition-colors cursor-pointer">
                          Edit
                        </Link>
                        <QuickEditButton
                          product={{
                            id: p.id,
                            name: p.name,
                            stock_status: p.stock_status,
                            regular_price: p.regular_price,
                            sale_price: p.sale_price,
                            images: p.images,
                          }}
                        />
                        <ProductActions
                          id={p.id}
                          field="status"
                          value={p.status}
                          label={p.status === 'publish' ? 'Unpublish' : 'Publish'}
                          toggleValue={p.status === 'publish' ? 'draft' : 'publish'}
                        />
                        <ProductActions
                          id={p.id}
                          field="delete"
                          value={false}
                          label="Delete"
                          productName={p.name}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between">
            <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              {page > 1 && <Link href={pageHref(page - 1, sp)} className="px-4 py-2 text-sm border border-gray-200 rounded-xl hover:bg-gray-50">← Prev</Link>}
              {page < totalPages && <Link href={pageHref(page + 1, sp)} className="px-4 py-2 text-sm bg-sky-700 text-white rounded-xl hover:bg-sky-800">Next →</Link>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
