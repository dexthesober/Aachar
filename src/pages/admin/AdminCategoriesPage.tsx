import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Edit3, Plus, Trash2, X } from 'lucide-react';
import { PageHeader } from '../../components/admin/PageHeader';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface AdminCategoryRow {
  id: number;
  name: string;
  nameHi: string;
  slug: string;
  description: string;
  image: string;
  parentId: number | null;
  seoTitle: string;
  seoDescription: string;
  showOnHome: boolean;
  sortOrder: number;
  productCount: number;
}

export const AdminCategoriesPage: React.FC = () => {
  const { sessionToken, pushToast } = useStore();
  const [cats, setCats] = useState<AdminCategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: '',
    nameHi: 'अचार',
    slug: '',
    description: '',
    image: '/src/assets/images/product_mango_achar_1796205207440.jpg',
    seoTitle: '',
    seoDescription: '',
    showOnHome: true,
    sortOrder: 10,
  });

  // Delete / reassign modal
  const [delTarget, setDelTarget] = useState<AdminCategoryRow | null>(null);
  const [reassignId, setReassignId] = useState<number>(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/categories', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) setCats(d.categories ?? []);
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditId(null);
    setForm({
      name: '',
      nameHi: 'अचार',
      slug: '',
      description: '',
      image: '/src/assets/images/product_mango_achar_1796205207440.jpg',
      seoTitle: '',
      seoDescription: '',
      showOnHome: true,
      sortOrder: cats.length + 1,
    });
    setModalOpen(true);
  };

  const openEdit = (c: AdminCategoryRow) => {
    setEditId(c.id);
    setForm({
      name: c.name,
      nameHi: c.nameHi,
      slug: c.slug,
      description: c.description,
      image: c.image,
      seoTitle: c.seoTitle || '',
      seoDescription: c.seoDescription || '',
      showOnHome: c.showOnHome,
      sortOrder: c.sortOrder,
    });
    setModalOpen(true);
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editId ? `/api/admin/categories/${editId}` : '/api/admin/categories';
    const method = editId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(form),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Failed to save category.', 'error');
      return;
    }
    pushToast(editId ? 'Category updated.' : 'Category created.', 'success');
    setModalOpen(false);
    void load();
  };

  const moveCategory = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= cats.length) return;
    const next = [...cats];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setCats(next);
    const res = await fetch('/api/admin/categories/reorder', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ orderedIds: next.map((c) => c.id) }),
    });
    if (res.ok) pushToast('Category order updated.', 'info');
  };

  const confirmDelete = async () => {
    if (!delTarget) return;
    const qs = delTarget.productCount > 0 && reassignId ? `?reassignTo=${reassignId}` : '';
    const res = await fetch(`/api/admin/categories/${delTarget.id}${qs}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Could not delete category.', 'error');
      return;
    }
    pushToast(`Deleted "${delTarget.name}"`, 'success');
    setDelTarget(null);
    void load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pickle Categories"
        subtitle="Organize homepage category tiles, display sort order, and SEO descriptions."
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Category</span>
          </button>
        }
      />

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-[#D8C7FA] bg-white" />
      ) : (
        <div className="space-y-2.5">
          {cats.map((c, idx) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D8C7FA] bg-white p-4"
            >
              <div className="flex items-center gap-3.5">
                <img
                  src={c.image}
                  alt={c.name}
                  className="h-12 w-12 rounded-lg border border-[#D8C7FA] object-cover"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-serif text-base font-bold text-[#0B0A0F]">{c.name}</h3>
                    <span className="text-xs text-[#6D6482]">({c.nameHi})</span>
                    {c.showOnHome && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        On Home
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-[#4A435C]">
                    /{c.slug} · {c.productCount} product(s)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void moveCategory(idx, -1)}
                  aria-label="Move up"
                  className="rounded border border-[#D8C7FA] p-1.5 text-[#4A435C] hover:bg-[#FAF9F6] disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === cats.length - 1}
                  onClick={() => void moveCategory(idx, 1)}
                  aria-label="Move down"
                  className="rounded border border-[#D8C7FA] p-1.5 text-[#4A435C] hover:bg-[#FAF9F6] disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="rounded border border-[#D8C7FA] px-2.5 py-1.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#FAF9F6]"
                >
                  <Edit3 className="inline h-3.5 w-3.5 mr-1" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fallback = cats.find((x) => x.id !== c.id);
                    setReassignId(fallback?.id || 0);
                    setDelTarget(c);
                  }}
                  className="rounded border border-[#D8C7FA] p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveCategory}
            className="w-full max-w-lg rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#D8C7FA] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">
                {editId ? 'Edit Category' : 'Add Category'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold">Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold">Hindi Name</label>
                <input
                  value={form.nameHi}
                  onChange={(e) => setForm({ ...form, nameHi: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold">Slug</label>
                <input
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="auto-generated"
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Image URL</label>
                <input
                  required
                  value={form.image}
                  onChange={(e) => setForm({ ...form, image: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold">Description</label>
                <textarea
                  required
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white p-2.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={form.showOnHome}
                    onChange={(e) => setForm({ ...form, showOnHome: e.target.checked })}
                  />
                  <span>Feature on Storefront Homepage</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white"
              >
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}

      {delTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs">
            <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">
              Delete "{delTarget.name}"?
            </h3>
            {delTarget.productCount > 0 ? (
              <div className="space-y-2">
                <p className="text-[#4A435C]">
                  This category currently holds <strong>{delTarget.productCount}</strong> product(s).
                  Choose where to reassign them before deletion:
                </p>
                <select
                  value={reassignId}
                  onChange={(e) => setReassignId(Number(e.target.value))}
                  className="w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                >
                  {cats
                    .filter((x) => x.id !== delTarget.id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <p className="text-[#4A435C]">No products are assigned to this category.</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDelTarget(null)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white"
              >
                Delete Category
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
