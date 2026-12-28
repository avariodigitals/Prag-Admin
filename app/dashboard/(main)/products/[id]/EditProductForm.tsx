'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Save, CheckCircle2, AlertCircle, Plus, Trash2, Library } from 'lucide-react';
import Image from 'next/image';
import MediaPicker from '@/components/MediaPicker';

const RichTextEditor = dynamic(() => import('@/components/RichTextEditor'), { ssr: false });
import { revalidateProducts } from '@/lib/revalidateFrontend';
import { MODEL_NO_META_KEY, readModelNo } from '@/lib/productSheet';

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';

const inputCls = 'w-full h-11 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 transition-all';
const labelCls = 'text-sm font-semibold text-gray-700';
const TABS = ['General', 'Description', 'Specifications', 'Images', 'Documents'];

interface Attribute { id: number; name: string; options: string[] }
interface ProductImage { id: number; src: string; alt: string }
interface ProductCategory { id: number; name: string; slug: string }
interface CustomTab {
  title: string;
  id: string;
  content: string;
}
interface ProductRecord {
  id: number;
  name?: string;
  sku?: string;
  regular_price?: string;
  sale_price?: string;
  status?: string;
  featured?: boolean;
  stock_status?: string;
  short_description?: string;
  description?: string;
  weight?: string;
  dimensions?: { length: string; width: string; height: string };
  attributes?: Attribute[];
  categories?: { id: number; name?: string; slug?: string }[];
  images?: ProductImage[];
  meta_data?: { key: string; value: unknown }[];
}
interface ProductDoc {
  id: number;
  title: string;
  file_url: string;
  file_type: string;
  file_size: string;
  media_id?: number;
}

export default function EditProductForm({
  product,
  categories,
  isCreateMode = false,
}: {
  product: ProductRecord;
  categories: ProductCategory[];
  isCreateMode?: boolean;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('General');
  const [status, setStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
  const [notRefreshed, setNotRefreshed] = useState<string[]>([]);

  const [name, setName] = useState(product.name ?? '');
  const savedModelNo = readModelNo(product.meta_data);
  const [modelNo, setModelNo] = useState(savedModelNo);
  const [sku, setSku] = useState(product.sku ?? '');
  const [regularPrice, setRegularPrice] = useState(product.regular_price ?? '');
  const [salePrice, setSalePrice] = useState(product.sale_price ?? '');
  const [productStatus, setProductStatus] = useState(product.status ?? 'publish');
  const [featured, setFeatured] = useState(product.featured ?? false);
  const [stockStatus, setStockStatus] = useState(product.stock_status ?? 'instock');
  const [shortDescription, setShortDescription] = useState(product.short_description ?? '');
  const [description, setDescription] = useState(product.description ?? '');
  const [weight, setWeight] = useState(product.weight ?? '');
  const [dimensions, setDimensions] = useState<{ length: string; width: string; height: string }>(product.dimensions ?? { length: '', width: '', height: '' });
  const [attributes, setAttributes] = useState<Attribute[]>(product.attributes ?? []);
  const [images, setImages] = useState<ProductImage[]>(product.images ?? []);
  const [selectedCategories, setSelectedCategories] = useState<{ id: number; name?: string; slug?: string }[]>(product.categories ?? []);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [categoryOptions, setCategoryOptions] = useState<ProductCategory[]>(categories ?? []);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [docs, setDocs] = useState<ProductDoc[]>([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docError, setDocError] = useState('');
  const [docStatus, setDocStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [docTitle, setDocTitle] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [customTabs, setCustomTabs] = useState<CustomTab[]>([]);
  const [customTabsLoading, setCustomTabsLoading] = useState(false);
  const [customTabsStatus, setCustomTabsStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<'main' | 'gallery'>('gallery');

  useEffect(() => {
    async function loadDocs() {
      if (!product.id) return;
      const res = await fetch(`/api/products/${product.id}/documents`, { cache: 'no-store' });
      if (!res.ok) return;
      setDocs(await res.json());
    }
    void loadDocs();
  }, [product.id]);

  useEffect(() => {
    async function loadCustomTabs() {
      if (!product.id) return;
      const res = await fetch(`/api/products/${product.id}/custom-tabs`, { cache: 'no-store' });
      if (!res.ok) return;
      const tabs = await res.json();
      setCustomTabs(Array.isArray(tabs) && tabs.length > 0 ? tabs : [{ title: 'Specifications', id: 'specifications', content: '' }]);
    }
    void loadCustomTabs();
  }, [product.id]);

  function addAttribute() {
    setAttributes(prev => [...prev, { id: Date.now(), name: '', options: [''] }]);
  }

  function removeAttribute(i: number) {
    setAttributes(prev => prev.filter((_, idx) => idx !== i));
  }

  function setAttrName(i: number, val: string) {
    setAttributes(prev => prev.map((a, idx) => idx === i ? { ...a, name: val } : a));
  }

  function setAttrOptions(i: number, val: string) {
    setAttributes(prev => prev.map((a, idx) => idx === i ? { ...a, options: val.split(',').map(s => s.trim()) } : a));
  }

  async function uploadImages(files: FileList | null, target: 'main' | 'gallery' = 'gallery') {
    if (!files || files.length === 0) return;
    setUploadingImages(true);

    const uploaded: ProductImage[] = [];
    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        setUploadingImages(false);
        setStatus('error');
        setTimeout(() => setStatus('idle'), 2500);
        return;
      }

      const media = await res.json() as { id: number; source_url: string };
      uploaded.push({ id: media.id ?? Date.now(), src: media.source_url, alt: name || file.name.replace(/\.[^.]+$/, '') });
    }

    if (target === 'main') {
      setImages((prev) => [...uploaded, ...prev]);
    } else {
      setImages((prev) => [...prev, ...uploaded]);
    }
    setUploadingImages(false);
  }

  function removeImage(i: number) {
    setImages(prev => prev.filter((_, idx) => idx !== i));
  }

  async function createCategory() {
    const name = newCategoryName.trim();
    if (!name) return;
    const res = await fetch('/api/product-categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      setStatus('error');
      setTimeout(() => setStatus('idle'), 2500);
      return;
    }

    const created = await res.json();
    setCategoryOptions((prev) => [...prev, created]);
    setSelectedCategories((prev) => [...prev, { id: created.id, name: created.name, slug: created.slug }]);
    setNewCategoryName('');
  }

  function toggleCategory(category: ProductCategory) {
    const exists = selectedCategories.some((c) => c.id === category.id);
    if (exists) {
      setSelectedCategories((prev) => prev.filter((c) => c.id !== category.id));
      return;
    }
    setSelectedCategories((prev) => [...prev, { id: category.id, name: category.name, slug: category.slug }]);
  }

  async function uploadDocument() {
    if (!product.id || !docFile) return;
    setDocError('');
    setDocStatus('idle');
    setUploadingDoc(true);
    const tokenRes = await fetch('/api/auth/client-token', { cache: 'no-store' });
    if (!tokenRes.ok) {
      setUploadingDoc(false);
      setDocError('Could not authorize document upload. Please sign in again.');
      setDocStatus('error');
      setTimeout(() => setDocStatus('idle'), 3000);
      return;
    }

    const { token } = await tokenRes.json() as { token?: string };
    if (!token) {
      setUploadingDoc(false);
      setDocError('Missing upload token. Please sign in again.');
      setDocStatus('error');
      setTimeout(() => setDocStatus('idle'), 3000);
      return;
    }

    const uploadFormData = new FormData();
    uploadFormData.append('file', docFile, docFile.name);

    const uploadRes = await fetch(`${WP_API_URL}/wp/v2/media`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: uploadFormData,
    });

    if (!uploadRes.ok) {
      const err = await uploadRes.json().catch(() => ({ message: 'Document upload failed' }));
      setUploadingDoc(false);
      setDocError(String(err.message ?? err.error ?? 'Document upload failed'));
      setDocStatus('error');
      setTimeout(() => setDocStatus('idle'), 3000);
      return;
    }

    const media = await uploadRes.json() as { source_url?: string };
    const ext = docFile.name.includes('.') ? docFile.name.split('.').pop()?.toLowerCase() ?? 'file' : 'file';
    const sizeMb = (docFile.size / (1024 * 1024)).toFixed(2);

    const createRes = await fetch('/api/docs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: docTitle.trim() || docFile.name,
        file_url: media.source_url ?? '',
        file_type: ext,
        file_size: `${sizeMb} MB`,
        pages: '',
        product_id: product.id,
      }),
    });

    setUploadingDoc(false);

    if (!createRes.ok) {
      const err = await createRes.json().catch(() => ({ error: 'Document record creation failed' }));
      setDocError(String(err.error ?? 'Document record creation failed'));
      setDocStatus('error');
      setTimeout(() => setDocStatus('idle'), 3000);
      return;
    }

    const created = await createRes.json();
    setDocs((prev) => [created, ...prev]);
    await revalidateProducts();
    setDocTitle('');
    setDocFile(null);
    setDocStatus('success');
    setTimeout(() => setDocStatus('idle'), 1800);
  }

  async function deleteDocument(doc: ProductDoc) {
    if (!product.id) return;
    setDocError('');
    const res = await fetch(`/api/products/${product.id}/documents?docId=${doc.id}&mediaId=${doc.media_id ?? ''}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Delete failed' }));
      setDocError(String(err.error ?? 'Delete failed'));
      setDocStatus('error');
      setTimeout(() => setDocStatus('idle'), 2500);
      return;
    }
    setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    await revalidateProducts();
  }

  async function saveCustomTabs() {
    if (!product.id) return;
    setCustomTabsLoading(true);
    setCustomTabsStatus('idle');
    try {
      const res = await fetch(`/api/products/${product.id}/custom-tabs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(customTabs),
      });
      setCustomTabsStatus(res.ok ? 'success' : 'error');
      if (res.ok) {
        await revalidateProducts();
        setTimeout(() => setCustomTabsStatus('idle'), 2500);
      }
    } catch {
      setCustomTabsStatus('error');
    } finally {
      setCustomTabsLoading(false);
    }
  }

  async function handleSave() {
    setStatus('saving');
    const payload = {
      name,
      sku,
      regular_price: regularPrice,
      sale_price: salePrice,
      status: productStatus,
      featured,
      stock_status: stockStatus,
      short_description: shortDescription,
      description,
      weight,
      dimensions,
      categories: selectedCategories.map((c) => ({ id: c.id })),
      attributes: attributes.map(a => ({ id: a.id, name: a.name, options: a.options, visible: true })),
      images: images.map(img => ({ id: img.id, src: img.src, alt: img.alt })),
      ...(modelNo.trim() !== savedModelNo && { meta_data: [{ key: MODEL_NO_META_KEY, value: modelNo.trim() }] }),
    };

    const res = await fetch('/api/products', {
      method: isCreateMode ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(isCreateMode ? payload : { id: product.id, ...payload }),
    });

    setStatus(res.ok ? 'success' : 'error');
    if (res.ok) {
      const data = await res.json();
      setNotRefreshed(await revalidateProducts().catch(() => []));
      setTimeout(() => {
        setStatus('idle');
        if (isCreateMode && data?.id) {
          router.push(`/dashboard/products/${data.id}`);
          return;
        }
        router.refresh();
      }, 1200);
    }
    else setTimeout(() => setStatus('idle'), 3000);
  }

  return (
    <div className="space-y-6">
      {status === 'success' && (
        <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-100 rounded-xl text-green-700 text-sm">
          <CheckCircle2 size={16} /> Product saved successfully!
        </div>
      )}
      {notRefreshed.length > 0 && (
        <div role="status" className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-100 rounded-xl text-amber-800 text-sm">
          <AlertCircle size={16} className="shrink-0" /> Saved, but {notRefreshed.join(' and ')} could not be refreshed. The change will appear there within a few minutes.
        </div>
      )}
      {status === 'error' && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm">
          <AlertCircle size={16} /> Failed to save. Please try again.
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200 overflow-x-auto">
        {TABS.map(tab => (
          <button key={tab} type="button" onClick={() => setActiveTab(tab)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px ${
              activeTab === tab ? 'border-sky-700 text-sky-700' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}>
            {tab}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-5">

        {/* ── General ── */}
        {activeTab === 'General' && (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <label className={labelCls}>Product Name</label>
              <input value={name} onChange={e => setName(e.target.value)} className={inputCls} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="product-model-no" className={labelCls}>Model No <span className="text-gray-400 font-normal">optional</span></label>
                <input id="product-model-no" value={modelNo} onChange={e => setModelNo(e.target.value)} className={inputCls} />
                <p className="text-xs text-gray-400">Shown before the SKU on the product page only. Hidden when empty.</p>
              </div>
              <div className="space-y-1.5">
                <label className={labelCls}>SKU</label>
                <input value={sku} onChange={e => setSku(e.target.value)} className={inputCls} placeholder="PRAG-001" />
              </div>
              <div className="space-y-1.5">
                <label className={labelCls}>Regular Price (₦)</label>
                <input value={regularPrice} onChange={e => setRegularPrice(e.target.value)} className={inputCls} placeholder="0.00" />
              </div>
              <div className="space-y-1.5">
                <label className={labelCls}>Sale Price (₦) <span className="text-gray-400 font-normal">optional</span></label>
                <input value={salePrice} onChange={e => setSalePrice(e.target.value)} className={inputCls} placeholder="0.00" />
              </div>
              <div className="space-y-1.5">
                <label className={labelCls}>Status</label>
                <select value={productStatus} onChange={e => setProductStatus(e.target.value)} className={inputCls}>
                  <option value="publish">Published</option>
                  <option value="draft">Draft</option>
                  <option value="pending">Pending Review</option>
                  <option value="private">Private</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className={labelCls}>Stock Status</label>
                <select value={stockStatus} onChange={e => setStockStatus(e.target.value)} className={inputCls}>
                  <option value="instock">In Stock</option>
                  <option value="outofstock">Out of Stock</option>
                  <option value="onbackorder">On Backorder</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-gray-100">
              <label className={labelCls}>Categories</label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {categoryOptions.map((category) => {
                  const checked = selectedCategories.some((c) => c.id === category.id);
                  return (
                    <label key={category.id} className="flex items-center gap-2 text-sm text-gray-700">
                      <input type="checkbox" checked={checked} onChange={() => toggleCategory(category)} />
                      {category.name}
                    </label>
                  );
                })}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className={`${inputCls} flex-1`}
                  placeholder="Create new category"
                />
                <button type="button" onClick={createCategory} className="px-4 h-11 bg-gray-900 text-white rounded-xl text-sm font-medium hover:bg-black transition-colors">Create</button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setFeatured((f: boolean) => !f)}
                className={`w-10 h-6 rounded-full transition-colors relative ${featured ? 'bg-sky-700' : 'bg-gray-200'}`}>
                <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all ${featured ? 'left-5' : 'left-1'}`} />
              </button>
              <label className={labelCls}>Featured Product</label>
            </div>
          </div>
        )}

        {/* ── Description ── */}
        {activeTab === 'Description' && (
          <div className="space-y-5">
            <RichTextEditor
              label="Short Description"
              value={shortDescription}
              onChange={setShortDescription}
              simple
              placeholder="Brief product summary shown on listing pages..."
            />
            <RichTextEditor
              label="Full Description"
              value={description}
              onChange={setDescription}
              placeholder="Full product description..."
            />
          </div>
        )}

        {/* ── Specifications ── */}
        {activeTab === 'Specifications' && (
          <div className="space-y-5">
            {/* Custom Tab Content (YIKES Custom Product Tabs) */}
            <div className="space-y-3 pt-0">
              <div className="flex items-center justify-between">
                <label className={labelCls}>Custom Specification Tab (from WordPress)</label>
                <button type="button" onClick={saveCustomTabs} disabled={customTabsLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-700 text-white rounded-lg text-xs font-medium hover:bg-sky-800 transition-colors disabled:opacity-60">
                  <Save size={13} /> {customTabsLoading ? 'Saving...' : 'Save Custom Tab'}
                </button>
              </div>
              {customTabsStatus === 'success' && (
                <div className="p-2.5 rounded-lg border border-green-100 bg-green-50 text-green-700 text-xs">
                  Custom tab saved successfully.
                </div>
              )}
              {customTabsStatus === 'error' && (
                <div className="p-2.5 rounded-lg border border-red-100 bg-red-50 text-red-600 text-xs">
                  Failed to save custom tab. Please try again.
                </div>
              )}
              {customTabs.map((tab, i) => (
                <div key={i} className="space-y-2 p-3 bg-gray-50 rounded-xl">
                  <div className="flex items-center gap-3">
                    <input
                      value={tab.title}
                      onChange={e => setCustomTabs(prev => prev.map((t, idx) => idx === i ? { ...t, title: e.target.value } : t))}
                      className="flex-1 h-9 px-3 rounded-lg border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
                      placeholder="Tab title (e.g. Specifications)"
                    />
                    {customTabs.length > 1 && (
                      <button type="button" onClick={() => setCustomTabs(prev => prev.filter((_, idx) => idx !== i))}
                        className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <RichTextEditor
                    value={tab.content}
                    onChange={html => setCustomTabs(prev => prev.map((t, idx) => idx === i ? { ...t, content: html } : t))}
                    placeholder="Specification table or content from WordPress..."
                  />
                </div>
              ))}
              <button type="button" onClick={() => setCustomTabs(prev => [...prev, { title: 'Specifications', id: `specifications-${Date.now()}`, content: '' }])}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors">
                <Plus size={13} /> Add Custom Tab
              </button>
            </div>

            <div className="space-y-3 pt-4 border-t border-gray-100">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className={labelCls}>Weight (kg)</label>
                  <input value={weight} onChange={e => setWeight(e.target.value)} className={inputCls} placeholder="0.00" />
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>Length (cm)</label>
                  <input value={dimensions.length} onChange={e => setDimensions(d => ({ ...d, length: e.target.value }))} className={inputCls} placeholder="0" />
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>Width (cm)</label>
                  <input value={dimensions.width} onChange={e => setDimensions(d => ({ ...d, width: e.target.value }))} className={inputCls} placeholder="0" />
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>Height (cm)</label>
                  <input value={dimensions.height} onChange={e => setDimensions(d => ({ ...d, height: e.target.value }))} className={inputCls} placeholder="0" />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <label className={labelCls}>Custom Attributes</label>
                <button type="button" onClick={addAttribute}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-700 text-white rounded-lg text-xs font-medium hover:bg-sky-800 transition-colors">
                  <Plus size={13} /> Add Attribute
                </button>
              </div>
              {attributes.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-6 border-2 border-dashed border-gray-200 rounded-xl">No attributes yet. Click &quot;Add Attribute&quot;.</p>
              )}
              {attributes.map((attr, i) => (
                <div key={i} className="flex items-start gap-3 p-3 bg-gray-50 rounded-xl">
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-gray-500">Attribute Name</label>
                      <input value={attr.name} onChange={e => setAttrName(i, e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                        placeholder="e.g. Capacity, Voltage" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-gray-500">Values (comma separated)</label>
                      <input value={attr.options.join(', ')} onChange={e => setAttrOptions(i, e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                        placeholder="e.g. 5KWH, 24V" />
                    </div>
                  </div>
                  <button type="button" onClick={() => removeAttribute(i)}
                    className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors mt-5">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Images ── */}
        {activeTab === 'Images' && (
          <div className="space-y-6">
            {/* Main Image */}
            <div className="space-y-3">
              <label className={labelCls}>Main Product Image</label>
              <p className="text-xs text-gray-400">This is the primary image shown on product listings and search results.</p>
              {images[0] ? (
                <div className="flex items-start gap-4">
                  <div className="relative w-32 h-32 rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shrink-0">
                    <Image src={images[0].src} alt={images[0].alt || 'Main product'} fill className="object-contain p-2" sizes="128px" unoptimized />
                    <span className="absolute top-1 left-1 bg-sky-700 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">Main</span>
                    <button type="button" onClick={() => removeImage(0)}
                      className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center justify-center px-4 h-10 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors">
                      {uploadingImages ? 'Uploading...' : 'Replace Main Image'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (event) => {
                          if (event.target.files?.[0]) {
                            await uploadImages(event.target.files, 'main');
                          }
                          event.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => { setMediaPickerTarget('main'); setMediaPickerOpen(true); }}
                      className="inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <Library size={15} />
                      Select from Library
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center justify-center px-4 h-11 rounded-xl border-2 border-dashed border-gray-300 text-sm font-medium text-gray-500 hover:bg-gray-50 cursor-pointer transition-colors">
                    {uploadingImages ? 'Uploading...' : 'Upload Main Image'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (event) => {
                        if (event.target.files?.[0]) {
                          await uploadImages(event.target.files, 'main');
                        }
                        event.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => { setMediaPickerTarget('main'); setMediaPickerOpen(true); }}
                    className="inline-flex items-center gap-2 px-4 h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <Library size={15} />
                    Select from Library
                  </button>
                </div>
              )}
            </div>

            {/* Product Gallery */}
            <div className="space-y-3 pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <label className={labelCls}>Product Gallery</label>
                <span className="text-xs text-gray-400">{Math.max(0, images.length - 1)} image{images.length - 1 === 1 ? '' : 's'}</span>
              </div>
              <p className="text-xs text-gray-400">Additional images shown on the product detail page gallery.</p>
              {images.length > 1 ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {images.slice(1).map((img, i) => (
                    <div key={i} className="relative group rounded-xl overflow-hidden border border-gray-200 aspect-square bg-gray-50">
                      <Image src={img.src} alt={img.alt || 'Gallery'} fill className="object-contain p-2" sizes="150px" unoptimized />
                      <button type="button" onClick={() => removeImage(i + 1)}
                        className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 border-2 border-dashed border-gray-200 rounded-xl text-center">
                  <p className="text-sm text-gray-400">No gallery images yet. Upload or select from the library below.</p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center justify-center px-4 h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors">
                  {uploadingImages ? 'Uploading...' : 'Upload Gallery Images'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={async (event) => {
                      await uploadImages(event.target.files, 'gallery');
                      event.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => { setMediaPickerTarget('gallery'); setMediaPickerOpen(true); }}
                  className="inline-flex items-center gap-2 px-4 h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <Library size={15} />
                  Select from Library
                </button>
              </div>
            </div>
          </div>
        )}

        <MediaPicker
          open={mediaPickerOpen}
          onClose={() => setMediaPickerOpen(false)}
          multiple={mediaPickerTarget === 'gallery'}
          excludeIds={images.map((img) => img.id)}
          onSelect={(items) => {
            const newImages: ProductImage[] = items.map((item) => ({
              id: item.id,
              src: item.source_url,
              alt: item.alt || item.title || name,
            }));
            if (mediaPickerTarget === 'main') {
              setImages((prev) => [...newImages, ...prev]);
            } else {
              setImages((prev) => [...prev, ...newImages]);
            }
          }}
        />

        {activeTab === 'Documents' && (
          <div className="space-y-5">
            {!product.id && (
              <div className="p-3 bg-yellow-50 border border-yellow-100 rounded-xl text-yellow-700 text-sm">
                Save this product first, then upload technical documents.
              </div>
            )}

            {product.id > 0 && (
              <>
                <div className="space-y-3">
                  <label className={labelCls}>Upload Technical Document</label>
                  {docStatus === 'success' && (
                    <div className="p-2.5 rounded-lg border border-green-100 bg-green-50 text-green-700 text-xs">
                      Document uploaded successfully.
                    </div>
                  )}
                  {docError && (
                    <div className="p-2.5 rounded-lg border border-red-100 bg-red-50 text-red-600 text-xs">
                      {docError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} className={`${inputCls} md:col-span-2`} placeholder="Document title (optional)" />
                    <input type="file" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} className="h-11 px-3 rounded-xl border border-gray-200 text-sm" />
                  </div>
                  <button type="button" onClick={uploadDocument} disabled={!docFile || uploadingDoc}
                    className="px-4 py-2 bg-sky-700 text-white rounded-lg text-sm font-medium hover:bg-sky-800 disabled:opacity-60">
                    {uploadingDoc ? 'Uploading...' : 'Upload'}
                  </button>
                </div>

                <div className="pt-4 border-t border-gray-100">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Uploaded Documents</h3>
                  {docs.length === 0 ? (
                    <p className="text-sm text-gray-400">No documents uploaded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {docs.map((doc) => (
                        <div key={doc.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200">
                          <div>
                            <p className="text-sm font-medium text-gray-900">{doc.title}</p>
                            <p className="text-xs text-gray-500">{doc.file_type?.toUpperCase() || 'FILE'} {doc.file_size ? `• ${doc.file_size}` : ''}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <a href={doc.file_url} target="_blank" rel="noreferrer" className="px-2.5 py-1 text-xs rounded bg-gray-100 text-gray-700 hover:bg-gray-200">Open</a>
                            <button type="button" onClick={() => deleteDocument(doc)} className="px-2.5 py-1 text-xs rounded bg-red-50 text-red-600 hover:bg-red-100">Delete</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={handleSave} disabled={status === 'saving'}
          className="flex items-center gap-2 px-6 py-3 bg-sky-700 text-white rounded-xl text-sm font-semibold hover:bg-sky-800 transition-colors disabled:opacity-60">
          <Save size={16} />
          {status === 'saving' ? 'Saving...' : isCreateMode ? 'Create Product' : 'Save Product'}
        </button>
      </div>
    </div>
  );
}
