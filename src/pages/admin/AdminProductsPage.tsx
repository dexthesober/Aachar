import React, { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Edit3,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { ImageUploader } from '../../components/admin/ImageUploader';
import { PageHeader } from '../../components/admin/PageHeader';
import { RichTextEditor } from '../../components/admin/RichTextEditor';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { can, PERMISSIONS } from '../../lib/admin/permissions';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface VariantFormItem {
  id?: number;
  weightLabel: string;
  sku: string;
  price: number;
  mrp: number;
  costPrice: number;
  stock: number;
  lowStockThreshold: number;
  maxPerOrder: number;
  weightGrams: number;
  batchNumber: string;
  expiryDate: string;
  active: boolean;
}

interface AdminProductRow {
  id: number;
  name: string;
  nameHi: string;
  slug: string;
  brand: string;
  categoryId: number;
  categoryName: string;
  shortDesc: string;
  description: string;
  ingredients: string;
  nutritionInfo: {
    servingSize: string;
    calories: string;
    protein: string;
    carbs: string;
    fat: string;
    sodium: string;
  };
  storageTips: string;
  howToUse: string;
  servingSuggestions: string;
  shelfLife: string;
  spiceLevel: number;
  isOilFree: boolean;
  isJainFriendly: boolean;
  isVegetarian: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isFeatured: boolean;
  active: boolean;
  gstRate: number;
  hsnCode: string;
  tags: string[];
  images: string[];
  seoTitle: string;
  seoDescription: string;
  ogImage: string | null;
  version: number;
  totalStock: number;
  minPrice: number;
  isLowStock: boolean;
  variants: Array<VariantFormItem & { expiryDate: string | null }>;
}

interface CategoryItem {
  id: number;
  name: string;
  slug: string;
}

interface ProductFormState {
  id?: number;
  version?: number;
  name: string;
  nameHi: string;
  slug: string;
  brand: string;
  categoryId: number;
  shortDesc: string;
  description: string;
  ingredients: string;
  nutritionInfo: {
    servingSize: string;
    calories: string;
    protein: string;
    carbs: string;
    fat: string;
    sodium: string;
  };
  storageTips: string;
  howToUse: string;
  servingSuggestions: string;
  shelfLife: string;
  spiceLevel: number;
  isOilFree: boolean;
  isJainFriendly: boolean;
  isVegetarian: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isFeatured: boolean;
  active: boolean;
  gstRate: number;
  hsnCode: string;
  tagsText: string;
  images: string[];
  seoTitle: string;
  seoDescription: string;
  variants: VariantFormItem[];
}

function emptyProductForm(defaultCatId: number): ProductFormState {
  return {
    name: '',
    nameHi: 'अचार',
    slug: '',
    brand: 'Rana Aachar',
    categoryId: defaultCatId,
    shortDesc: '',
    description: '<p>Handcrafted in small batches at our Jaipur courtyard kitchen.</p>',
    ingredients: 'Raw mango, kachi ghani mustard oil, Mathania red chilli, fennel, fenugreek, rock salt.',
    nutritionInfo: {
      servingSize: '15g',
      calories: '42 kcal',
      protein: '0.5g',
      carbs: '2.4g',
      fat: '3.4g',
      sodium: '390mg',
    },
    storageTips: 'Always use a clean, dry spoon. Keep jar tightly sealed.',
    howToUse: 'Serve alongside hot parathas, dal-chawal, or mathri.',
    servingSuggestions: 'Pair with dal-chawal, stuffed parathas, or khichdi.',
    shelfLife: '12 Months',
    spiceLevel: 3,
    isOilFree: false,
    isJainFriendly: false,
    isVegetarian: true,
    isBestseller: false,
    isNewArrival: true,
    isFeatured: false,
    active: true,
    gstRate: 12,
    hsnCode: '20019000',
    tagsText: 'Homemade, Sun-Cured',
    images: ['/src/assets/images/product_mango_achar_1796205207440.jpg'],
    seoTitle: '',
    seoDescription: '',
    variants: [
      {
        weightLabel: '500g',
        sku: `RA-${Date.now().toString().slice(-4)}-500`,
        price: 399,
        mrp: 475,
        costPrice: 185,
        stock: 30,
        lowStockThreshold: 10,
        maxPerOrder: 10,
        weightGrams: 500,
        batchNumber: 'BATCH-2026-A',
        expiryDate: new Date(Date.now() + 300 * 86400_000).toISOString().slice(0, 10),
        active: true,
      },
    ],
  };
}

export const AdminProductsPage: React.FC<{ currentUrl?: string }> = ({ currentUrl = '' }) => {
  const { user, sessionToken, pushToast } = useStore();
  const initialQ = new URLSearchParams(currentUrl.split('?')[1] || '').get('q') || '';
  const [rows, setRows] = useState<AdminProductRow[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [search, setSearch] = useState(initialQ);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Array<string | number>>([]);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'basic' | 'variants' | 'images' | 'details' | 'seo'>('basic');
  const [form, setForm] = useState<ProductFormState>(() => emptyProductForm(1));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<AdminProductRow | null>(null);

  // CSV import modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvDryRun, setCsvDryRun] = useState<{
    canCommit?: boolean;
    summary?: { total: number; toCreate: number; toUpdate: number; errors: number };
    rows?: Array<{ rowNumber: number; sku: string; action: string; errors: string[] }>;
  } | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        q: search.trim(),
        status: statusFilter,
        sortBy,
        sortDir,
        page: String(page),
        limit: '20',
        ...(categoryFilter ? { categoryId: categoryFilter } : {}),
      });
      const res = await fetch(`/api/admin/products?${qs.toString()}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setRows(d.rows ?? []);
        setCategories(d.categories ?? []);
        setPagination(d.pagination ?? { page: 1, limit: 20, total: 0, totalPages: 1 });
      }
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, sortBy, sortDir, page, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setForm(emptyProductForm(categories[0]?.id || 1));
    setActiveTab('basic');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: AdminProductRow) => {
    setForm({
      id: p.id,
      version: p.version,
      name: p.name,
      nameHi: p.nameHi,
      slug: p.slug,
      brand: p.brand || 'Rana Aachar',
      categoryId: p.categoryId,
      shortDesc: p.shortDesc,
      description: p.description,
      ingredients: p.ingredients,
      nutritionInfo: p.nutritionInfo,
      storageTips: p.storageTips,
      howToUse: p.howToUse || 'Serve alongside hot parathas or dal-chawal.',
      servingSuggestions: p.servingSuggestions,
      shelfLife: p.shelfLife,
      spiceLevel: p.spiceLevel,
      isOilFree: p.isOilFree,
      isJainFriendly: p.isJainFriendly,
      isVegetarian: p.isVegetarian,
      isBestseller: p.isBestseller,
      isNewArrival: p.isNewArrival,
      isFeatured: p.isFeatured,
      active: p.active,
      gstRate: p.gstRate,
      hsnCode: p.hsnCode || '20019000',
      tagsText: (p.tags || []).join(', '),
      images: p.images || [],
      seoTitle: p.seoTitle || '',
      seoDescription: p.seoDescription || '',
      variants: p.variants.map((v) => ({
        id: v.id,
        weightLabel: v.weightLabel,
        sku: v.sku,
        price: v.price,
        mrp: v.mrp,
        costPrice: v.costPrice ?? 120,
        stock: v.stock,
        lowStockThreshold: v.lowStockThreshold ?? 10,
        maxPerOrder: v.maxPerOrder ?? 10,
        weightGrams: v.weightGrams ?? 500,
        batchNumber: v.batchNumber || 'BATCH-2026-A',
        expiryDate: v.expiryDate ? String(v.expiryDate).slice(0, 10) : '',
        active: v.active,
      })),
    });
    setActiveTab('basic');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: form.name,
        nameHi: form.nameHi,
        ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
        brand: form.brand,
        categoryId: Number(form.categoryId),
        shortDesc: form.shortDesc,
        description: form.description,
        ingredients: form.ingredients,
        nutritionInfo: form.nutritionInfo,
        storageTips: form.storageTips,
        howToUse: form.howToUse,
        servingSuggestions: form.servingSuggestions,
        shelfLife: form.shelfLife,
        spiceLevel: Number(form.spiceLevel),
        isOilFree: form.isOilFree,
        isJainFriendly: form.isJainFriendly,
        isVegetarian: form.isVegetarian,
        isBestseller: form.isBestseller,
        isNewArrival: form.isNewArrival,
        isFeatured: form.isFeatured,
        active: form.active,
        gstRate: Number(form.gstRate),
        hsnCode: form.hsnCode,
        tags: form.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        images: form.images,
        seoTitle: form.seoTitle || `${form.name} | Rana Aachar`,
        seoDescription: form.seoDescription || form.shortDesc,
        ...(form.version ? { version: form.version } : {}),
        variants: form.variants.map((v) => ({
          ...v,
          expiryDate: v.expiryDate ? v.expiryDate : null,
        })),
      };

      const url = form.id ? `/api/admin/products/${form.id}` : '/api/admin/products';
      const method = form.id ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(json.error || 'Failed to save product.');
        return;
      }
      pushToast(form.id ? `Updated "${json.product.name}"` : `Created "${json.product.name}"`, 'success');
      setModalOpen(false);
      void load();
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (p: AdminProductRow) => {
    const res = await fetch(`/api/admin/products/${p.id}/duplicate`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (res.ok) {
      pushToast(`Duplicated "${p.name}" as Draft`, 'success');
      void load();
    } else {
      pushToast('Failed to duplicate product.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/products/${deleteTarget.id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      pushToast(
        d.mode === 'archived'
          ? `Archived "${deleteTarget.name}" (linked to past orders)`
          : `Deleted "${deleteTarget.name}"`,
        'info'
      );
      setDeleteTarget(null);
      void load();
    }
  };

  const handleBulkAction = async (
    action: 'publish' | 'unpublish' | 'archive' | 'export_csv'
  ) => {
    const ids = selectedIds.map(Number);
    if (ids.length === 0) return;
    const res = await fetch('/api/admin/products/bulk-action', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ action, ids }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Bulk action failed.', 'error');
      return;
    }
    if (action === 'export_csv' && d.csv) {
      const blob = new Blob([d.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'rana-aachar-products-selected.csv';
      a.click();
      URL.revokeObjectURL(url);
    } else {
      pushToast(`Updated ${d.affected ?? ids.length} products`, 'success');
      setSelectedIds([]);
      void load();
    }
  };

  const runCsvImport = async (dryRun: boolean) => {
    setCsvBusy(true);
    try {
      const res = await fetch('/api/admin/products/import-csv', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ csv: csvText, dryRun }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(d.error || 'CSV validation failed.', 'error');
        return;
      }
      setCsvDryRun(d);
      if (!dryRun && d.mode === 'committed') {
        pushToast(`CSV imported: ${d.createdCount} created, ${d.updatedCount} updated`, 'success');
        setCsvOpen(false);
        void load();
      }
    } finally {
      setCsvBusy(false);
    }
  };

  const columns: DataTableColumn<AdminProductRow>[] = [
    {
      key: 'name',
      header: 'Product',
      sortable: true,
      csvValue: (p) => p.name,
      render: (p) => (
        <div className="flex items-center gap-3">
          <img
            src={p.images?.[0] || '/src/assets/images/product_mango_achar_1796205207440.jpg'}
            alt={p.name}
            className="h-10 w-10 rounded-lg border border-[#D8C7FA] object-cover"
          />
          <div>
            <p className="font-semibold text-[#0B0A0F]">{p.name}</p>
            <p className="font-mono text-[11px] text-[#6D6482]">
              /{p.slug} · {p.categoryName}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'variants',
      header: 'SKUs',
      render: (p) => (
        <span className="font-mono text-xs text-[#4A435C]">
          {p.variants.length} pack(s)
        </span>
      ),
    },
    {
      key: 'price',
      header: 'From Price',
      sortable: true,
      align: 'right',
      csvValue: (p) => p.minPrice,
      render: (p) => <span className="font-mono font-bold">₹{p.minPrice}</span>,
    },
    {
      key: 'stock',
      header: 'Total Stock',
      sortable: true,
      align: 'right',
      csvValue: (p) => p.totalStock,
      render: (p) => (
        <span className={`font-mono font-bold ${p.isLowStock ? 'text-[#6C42B8]' : 'text-[#6C42B8]'}`}>
          {p.totalStock}
        </span>
      ),
    },
    {
      key: 'active',
      header: 'Status',
      render: (p) => <StatusBadge status={p.active ? 'active' : 'draft'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          {can(user, PERMISSIONS.PRODUCTS_EDIT) && (
            <>
              <button
                type="button"
                onClick={() => openEdit(p)}
                title="Edit product"
                className="rounded border border-[#D8C7FA] bg-white p-1.5 text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleDuplicate(p)}
                title="Duplicate as Draft"
                className="rounded border border-[#D8C7FA] bg-white p-1.5 text-[#4A435C] hover:bg-[#F4F1EB]"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {can(user, PERMISSIONS.PRODUCTS_DELETE) && (
            <button
              type="button"
              onClick={() => setDeleteTarget(p)}
              title="Archive / Delete"
              className="rounded border border-[#D8C7FA] bg-white p-1.5 text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products & Variants"
        subtitle="Manage pickle jars, SKU pack pricing, margins, batch expiry, nutrition & Google SEO metadata."
        actions={
          can(user, PERMISSIONS.PRODUCTS_EDIT) && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setCsvDryRun(null);
                  setCsvOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#6C42B8]" />
                <span>CSV Import</span>
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#55309A]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add New Pickle</span>
              </button>
            </div>
          )
        }
      />

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        loading={loading}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search product name, slug or SKU..."
        filterSlot={
          <div className="flex flex-wrap gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="draft">Draft / Archived</option>
              <option value="low_stock">Low Stock SKUs</option>
            </select>
          </div>
        }
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={(k, d) => {
          setSortBy(k);
          setSortDir(d);
        }}
        selectedIds={can(user, PERMISSIONS.PRODUCTS_EDIT) ? selectedIds : undefined}
        onSelectedIdsChange={
          can(user, PERMISSIONS.PRODUCTS_EDIT) ? setSelectedIds : undefined
        }
        bulkActions={
          <>
            <button
              type="button"
              onClick={() => void handleBulkAction('publish')}
              className="rounded-md bg-[#6C42B8] px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              Publish
            </button>
            <button
              type="button"
              onClick={() => void handleBulkAction('unpublish')}
              className="rounded-md border border-[#D8C7FA] bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              Move to Draft
            </button>
            <button
              type="button"
              onClick={() => void handleBulkAction('export_csv')}
              className="rounded-md border border-[#D8C7FA] bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              Export CSV
            </button>
          </>
        }
        pagination={pagination}
        onPageChange={setPage}
        onRowClick={can(user, PERMISSIONS.PRODUCTS_EDIT) ? openEdit : undefined}
      />

      {/* Tabbed Create/Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <form
            onSubmit={handleSaveProduct}
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#D8C7FA] bg-white px-6 py-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">
                  {form.id ? `Edit: ${form.name}` : 'Create New Pickle Product'}
                </h2>
                <p className="text-xs text-[#4A435C]">
                  Complete Basic, Variants, Images, Details & SEO tabs before saving.
                </p>
              </div>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-[#4A435C]" />
              </button>
            </div>

            <div className="glass-tablist flex w-full overflow-x-auto no-scrollbar gap-1 border-b border-[#D8C7FA]/75 px-6 py-2 sm:flex-wrap">
              {(['basic', 'variants', 'images', 'details', 'seo'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === tab
                      ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                      : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
                  }`}
                >
                  {tab === 'seo' ? 'SEO & SERP' : tab}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
                  {formError}
                </div>
              )}

              {activeTab === 'basic' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="font-semibold">Product Name (EN)</label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Product Name (Hindi)</label>
                    <input
                      value={form.nameHi}
                      onChange={(e) => setForm({ ...form, nameHi: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">URL Slug (auto-generated if blank)</label>
                    <input
                      value={form.slug}
                      onChange={(e) => setForm({ ...form, slug: e.target.value })}
                      placeholder="rajasthani-mango-pickle"
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Category</label>
                    <select
                      value={form.categoryId}
                      onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-semibold">Short Summary</label>
                    <input
                      required
                      value={form.shortDesc}
                      onChange={(e) => setForm({ ...form, shortDesc: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <RichTextEditor
                      label="Full Story & Description"
                      value={form.description}
                      onChange={(html) => setForm({ ...form, description: html })}
                      minHeightClass="min-h-[140px]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.active}
                        onChange={(e) => setForm({ ...form, active: e.target.checked })}
                      />
                      <span className="font-semibold">Published on Storefront</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.isBestseller}
                        onChange={(e) => setForm({ ...form, isBestseller: e.target.checked })}
                      />
                      <span>Bestseller</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.isNewArrival}
                        onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })}
                      />
                      <span>New Arrival</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.isFeatured}
                        onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                      />
                      <span>Featured</span>
                    </label>
                  </div>
                </div>
              )}

              {activeTab === 'variants' && (
                <div className="space-y-4">
                  {form.variants.map((v, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#D8C7FA] bg-white p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-serif text-sm font-bold text-[#0B0A0F]">
                          Variant #{idx + 1} ({v.weightLabel || 'New Pack'})
                        </span>
                        {form.variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                variants: form.variants.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-xs font-semibold text-rose-600 hover:underline"
                          >
                            Remove Pack
                          </button>
                        )}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-4">
                        <div>
                          <label className="font-semibold">Pack Size</label>
                          <input
                            required
                            value={v.weightLabel}
                            onChange={(e) => {
                              const next = [...form.variants];
                              next[idx] = { ...v, weightLabel: e.target.value };
                              setForm({ ...form, variants: next });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="font-semibold">SKU Code</label>
                          <input
                            required
                            value={v.sku}
                            onChange={(e) => {
                              const next = [...form.variants];
                              next[idx] = { ...v, sku: e.target.value.toUpperCase() };
                              setForm({ ...form, variants: next });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold">Selling Price (₹)</label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={v.price}
                            onChange={(e) => {
                              const next = [...form.variants];
                              next[idx] = { ...v, price: Number(e.target.value) };
                              setForm({ ...form, variants: next });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold">MRP (₹)</label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={v.mrp}
                            onChange={(e) => {
                              const next = [...form.variants];
                              next[idx] = { ...v, mrp: Number(e.target.value) };
                              setForm({ ...form, variants: next });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold">Cost Price (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={v.costPrice}
                            onChange={(e) => {
                              const next = [...form.variants];
                              next[idx] = { ...v, costPrice: Number(e.target.value) };
                              setForm({ ...form, variants: next });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold">Stock Jars</label>
                          <input
                            type="number"
                            min={0}
                            value={v.stock}
                            onChange={(e) => {
                              const next = [...form.variants];
                              next[idx] = { ...v, stock: Number(e.target.value) };
                              setForm({ ...form, variants: next });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold">Batch Number</label>
                          <input
                            value={v.batchNumber}
                            onChange={(e) => {
                              const next = [...form.variants];
                              next[idx] = { ...v, batchNumber: e.target.value };
                              setForm({ ...form, variants: next });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="font-semibold">Expiry Date</label>
                          <input
                            type="date"
                            value={v.expiryDate}
                            onChange={(e) => {
                              const next = [...form.variants];
                              next[idx] = { ...v, expiryDate: e.target.value };
                              setForm({ ...form, variants: next });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        variants: [
                          ...form.variants,
                          {
                            weightLabel: '1kg',
                            sku: `RA-${Date.now().toString().slice(-4)}-1K`,
                            price: 699,
                            mrp: 825,
                            costPrice: 320,
                            stock: 20,
                            lowStockThreshold: 8,
                            maxPerOrder: 10,
                            weightGrams: 1000,
                            batchNumber: 'BATCH-2026-A',
                            expiryDate: new Date(Date.now() + 300 * 86400_000).toISOString().slice(0, 10),
                            active: true,
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3.5 py-2 font-semibold text-[#0B0A0F]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Weight Variant</span>
                  </button>
                </div>
              )}

              {activeTab === 'images' && (
                <ImageUploader
                  images={form.images}
                  onChange={(imgs) => setForm({ ...form, images: imgs })}
                />
              )}

              {activeTab === 'details' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="font-semibold">Ingredients List</label>
                    <textarea
                      rows={2}
                      value={form.ingredients}
                      onChange={(e) => setForm({ ...form, ingredients: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white p-2.5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">How To Use / Serve</label>
                    <input
                      value={form.howToUse}
                      onChange={(e) => setForm({ ...form, howToUse: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Shelf Life</label>
                    <input
                      value={form.shelfLife}
                      onChange={(e) => setForm({ ...form, shelfLife: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">HSN Code</label>
                    <input
                      value={form.hsnCode}
                      onChange={(e) => setForm({ ...form, hsnCode: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">GST Rate (%)</label>
                    <select
                      value={form.gstRate}
                      onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    >
                      <option value={0}>0% (Exempt)</option>
                      <option value={5}>5% (Chutneys & Murabba)</option>
                      <option value={12}>12% (Pickles & Hampers)</option>
                      <option value={18}>18%</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold">Spice Level (1-5)</label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={form.spiceLevel}
                      onChange={(e) => setForm({ ...form, spiceLevel: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Tags (comma separated)</label>
                    <input
                      value={form.tagsText}
                      onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap gap-4">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.isOilFree}
                        onChange={(e) => setForm({ ...form, isOilFree: e.target.checked })}
                      />
                      <span>Zero-Oil</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.isJainFriendly}
                        onChange={(e) => setForm({ ...form, isJainFriendly: e.target.checked })}
                      />
                      <span>Jain Friendly (No Onion/Garlic)</span>
                    </label>
                  </div>
                </div>
              )}

              {activeTab === 'seo' && (
                <div className="space-y-4">
                  <div>
                    <label className="font-semibold">SEO Title</label>
                    <input
                      value={form.seoTitle}
                      onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                      placeholder={`${form.name || 'Pickle Name'} | Rana Aachar`}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Meta Description</label>
                    <textarea
                      rows={3}
                      value={form.seoDescription}
                      onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                      placeholder={form.shortDesc}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white p-2.5"
                    />
                  </div>
                  <div className="rounded-xl border border-[#D8C7FA] bg-white p-4 space-y-1">
                    <p className="text-[10px] font-bold uppercase text-[#6D6482]">
                      Google SERP Live Preview
                    </p>
                    <p className="text-xs text-[#6C42B8]">
                      https://ranaaachar.in/product/{form.slug || 'sun-cured-pickle'}
                    </p>
                    <p className="text-base font-medium text-[#55309A]">
                      {form.seoTitle || `${form.name || 'Artisanal Pickle'} | Rana Aachar`}
                    </p>
                    <p className="text-xs text-[#4A435C]">
                      {form.seoDescription ||
                        form.shortDesc ||
                        'Small-batch Rajasthani pickles sun-cured in kachi ghani mustard oil.'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#D8C7FA] bg-white px-6 py-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[#6C42B8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#55309A] disabled:opacity-50"
              >
                {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Create Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Import Modal */}
      {csvOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">
                Bulk CSV Product Import (Dry-Run Validation)
              </h3>
              <button type="button" onClick={() => setCsvOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-[#4A435C]">
                Upload or paste CSV matching our template columns. Existing SKUs update price/stock;
                new SKUs create products.
              </p>
              <a
                href="/api/admin/products/csv-template"
                className="shrink-0 font-semibold text-[#6C42B8] hover:underline"
              >
                Download Template
              </a>
            </div>

            <textarea
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste CSV rows here..."
              className="w-full rounded-lg border border-[#D8C7FA] bg-white p-3 font-mono text-[11px]"
            />

            {csvDryRun?.summary && (
              <div className="rounded-lg border border-[#D8C7FA] bg-white p-3 space-y-2">
                <p className="font-semibold">
                  Dry Run: {csvDryRun.summary.total} rows ·{' '}
                  <span className="text-[#6C42B8]">{csvDryRun.summary.toCreate} create</span> ·{' '}
                  <span className="text-sky-700">{csvDryRun.summary.toUpdate} update</span> ·{' '}
                  <span className="text-rose-700">{csvDryRun.summary.errors} errors</span>
                </p>
                {csvDryRun.rows
                  ?.filter((r) => r.errors.length > 0)
                  .slice(0, 5)
                  .map((r) => (
                    <p key={r.rowNumber} className="text-rose-700">
                      Row {r.rowNumber} ({r.sku || 'No SKU'}): {r.errors.join(', ')}
                    </p>
                  ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={csvBusy || !csvText.trim()}
                onClick={() => void runCsvImport(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#0B0A0F] bg-white px-4 py-2 font-semibold text-[#0B0A0F]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Validate Dry-Run</span>
              </button>
              <button
                type="button"
                disabled={csvBusy || !csvDryRun?.canCommit}
                onClick={() => void runCsvImport(false)}
                className="rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white disabled:opacity-40"
              >
                Commit Valid Import
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Archive or Delete Product"
        message={`Are you sure you want to archive/delete "${deleteTarget?.name}"? Products referenced in past customer orders are safely archived rather than permanently deleted.`}
        confirmLabel="Confirm Archive / Delete"
        tone="danger"
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
