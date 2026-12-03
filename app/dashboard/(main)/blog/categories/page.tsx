'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, FolderTree, Plus } from 'lucide-react';

interface BlogCategory {
  id: number;
  name: string;
  slug: string;
  count: number;
}

export default function BlogCategoriesPage() {
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [categoryName, setCategoryName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadCategories() {
      try {
        const res = await fetch('/api/posts/categories');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Could not load blog categories.');
        if (!cancelled) setCategories(data);
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Could not load blog categories.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadCategories();
    return () => { cancelled = true; };
  }, []);

  async function createCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/posts/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const category = await res.json();
      if (!res.ok) throw new Error(category.error ?? 'Could not create category.');
      setCategories((current) => [...current, category].sort((a, b) => a.name.localeCompare(b.name)));
      setCategoryName('');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not create category.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Blog Categories</h1>
        <p className="mt-1 text-sm text-gray-500">View and manage the categories available for blog posts.</p>
      </div>

      <form onSubmit={createCategory} className="flex flex-col sm:flex-row gap-3 bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <input
          value={categoryName}
          onChange={(event) => setCategoryName(event.target.value)}
          placeholder="Category name (e.g. Solar)"
          aria-label="New blog category name"
          className="w-full sm:max-w-sm h-11 px-4 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        <button
          type="submit"
          disabled={saving || !categoryName.trim()}
          className="inline-flex items-center justify-center gap-2 px-4 h-11 rounded-xl bg-sky-700 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-50"
        >
          <Plus size={16} /> {saving ? 'Adding...' : 'Add Category'}
        </button>
      </form>

      {error && (
        <div role="alert" className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Existing Categories</h2>
        </div>
        {loading ? (
          <p className="px-5 py-8 text-sm text-gray-400">Loading categories...</p>
        ) : categories.length === 0 ? (
          <div className="px-5 py-10 text-center text-gray-400">
            <FolderTree size={24} className="mx-auto mb-2" />
            <p className="text-sm">No blog categories found. Add one above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  {['Category', 'Slug', 'Posts'].map((heading) => (
                    <th key={heading} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {categories.map((category) => (
                  <tr key={category.id}>
                    <td className="px-5 py-4 font-medium text-gray-800">{category.name}</td>
                    <td className="px-5 py-4 text-gray-500">{category.slug}</td>
                    <td className="px-5 py-4 text-gray-500">{category.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
