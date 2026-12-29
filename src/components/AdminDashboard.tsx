import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  ImagePlus,
  Images,
  Layers,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Product, UploadedAsset } from '../types.ts';
import {
  createProduct,
  deleteProduct,
  deleteUploadedAsset,
  downloadSourceZip,
  fetchUploadedAssets,
  updateProduct,
  uploadImageAsset,
} from '../utils/api.ts';
import {
  buildWhatsAppUrl,
  computeStoreStats,
  formatPrice,
  isSafeImageUrl,
} from '../utils/store.ts';
import {
  ALLOWED_CURRENCIES,
  MAX_IMAGE_BYTES,
  formatFileSize,
  validateProductInput,
} from '../utils/validation.ts';

type AdminTab = 'products' | 'editor' | 'images';

interface AdminDashboardProps {
  token: string;
  products: Product[];
  onProductsChanged: (updatedProducts: Product[]) => void;
  onLogout: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface EditorFormState {
  name: string;
  category: string;
  price: string;
  currency: string;
  description: string;
  imageUrl: string;
}

const emptyForm: EditorFormState = {
  name: '',
  category: 'Software',
  price: '',
  currency: 'USD',
  description: '',
  imageUrl: '',
};

export function AdminDashboard({
  token,
  products,
  onProductsChanged,
  onLogout,
  onNotify,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [assets, setAssets] = useState<UploadedAsset[]>([]);
  const [loadingAssets, setLoadingAssets] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EditorFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteAsset, setConfirmDeleteAsset] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAssets = useCallback(async () => {
    setLoadingAssets(true);
    try {
      const list = await fetchUploadedAssets(token);
      setAssets(list);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load images.', 'error');
    } finally {
      setLoadingAssets(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets, products.length]);

  const stats = useMemo(
    () => computeStoreStats(products, assets.length),
    [products, assets.length],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(q),
    );
  }, [products, searchQuery]);

  const startNewProduct = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormError(null);
    setShowUrlInput(false);
    setActiveTab('editor');
  };

  const startEditProduct = (product: Product) => {
    setEditingId(product.id);
    setForm({
      name: product.name,
      category: product.category || 'Software',
      price: String(product.price),
      currency: product.currency || 'USD',
      description: product.description || '',
      imageUrl: product.imageUrl,
    });
    setFormError(null);
    setShowUrlInput(product.imageUrl.startsWith('http'));
    setActiveTab('editor');
  };

  const processImageFile = async (file: File) => {
    setFormError(null);
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setFormError('Upload a PNG, JPG, WEBP, or GIF image file.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setFormError('Image must be 5 MB or smaller.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      const asset = await uploadImageAsset(token, dataUrl);
      setAssets((prev) => [asset, ...prev]);
      setForm((prev) => ({ ...prev, imageUrl: asset.url }));
      onNotify('Image uploaded to server storage.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image upload failed.';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void processImageFile(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void processImageFile(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const validation = validateProductInput({
      name: form.name,
      category: form.category,
      price: form.price,
      currency: form.currency,
      description: form.description,
      imageUrl: form.imageUrl,
    });

    if (!validation.ok || !validation.data) {
      setFormError(validation.error || 'Please check the product details.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const updated = await updateProduct(token, editingId, validation.data);
        const nextList = products.map((item) => (item.id === updated.id ? updated : item));
        onProductsChanged(nextList);
        onNotify(`Updated "${updated.name}".`, 'success');
      } else {
        const created = await createProduct(token, validation.data);
        onProductsChanged([created, ...products]);
        onNotify(`Published "${created.name}" to the store.`, 'success');
      }
      setEditingId(null);
      setForm(emptyForm);
      setActiveTab('products');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save product.';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    try {
      await deleteProduct(token, product.id);
      onProductsChanged(products.filter((item) => item.id !== product.id));
      setConfirmDeleteId(null);
      onNotify(`Deleted "${product.name}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleDeleteAsset = async (asset: UploadedAsset) => {
    try {
      await deleteUploadedAsset(token, asset.filename);
      setAssets((prev) => prev.filter((item) => item.filename !== asset.filename));
      if (form.imageUrl === asset.url) {
        setForm((prev) => ({ ...prev, imageUrl: '' }));
      }
      setConfirmDeleteAsset(null);
      onNotify('Image deleted from library.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete image.', 'error');
    }
  };

  const previewPrice = Number.isFinite(Number(form.price)) && form.price.trim() !== ''
    ? Math.max(0, Number(form.price))
    : 0;
  const previewUrl = buildWhatsAppUrl({
    name: form.name.trim() || 'App Name',
    price: previewPrice,
    currency: form.currency,
  });

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      await downloadSourceZip(token);
      onNotify('Source code ZIP download started.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Download failed.', 'error');
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="relative z-10 mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage store apps, pricing, descriptions, and uploaded product images.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={startNewProduct}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-200"
          >
            <Plus className="h-4 w-4" />
            <span>Add App</span>
          </button>

          <button
            type="button"
            disabled={downloadingZip}
            onClick={() => void handleDownloadZip()}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-sm font-medium text-cyan-200 transition-colors hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>{downloadingZip ? 'Preparing...' : 'Download ZIP'}</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.1]"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Live metrics */}
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-panel-subtle rounded-2xl p-5">
          <p className="mb-1 text-xs text-slate-400">Total Apps</p>
          <p className="font-display text-2xl font-bold tabular-nums text-white">
            {stats.totalProducts}
          </p>
        </div>
        <div className="glass-panel-subtle rounded-2xl p-5">
          <p className="mb-1 text-xs text-slate-400">Categories</p>
          <p className="font-display text-2xl font-bold tabular-nums text-white">
            {stats.totalCategories}
          </p>
        </div>
        <div className="glass-panel-subtle rounded-2xl p-5">
          <p className="mb-1 text-xs text-slate-400">Average Price</p>
          <p className="font-display text-2xl font-bold tabular-nums text-sky-300">
            {formatPrice(stats.averagePrice, 'USD')}
          </p>
        </div>
        <div className="glass-panel-subtle rounded-2xl p-5">
          <p className="mb-1 text-xs text-slate-400">Uploaded Images</p>
          <p className="font-display text-2xl font-bold tabular-nums text-white">
            {stats.totalAssets}
          </p>
        </div>
      </div>

      {/* Navigation tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="mb-7 inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0a0d16]/80 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'products'}
          onClick={() => setActiveTab('products')}
          className={`cursor-pointer whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'products'
              ? 'bg-sky-400/20 text-sky-200'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Products ({products.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'editor'}
          onClick={() => setActiveTab('editor')}
          className={`cursor-pointer whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'editor'
              ? 'bg-sky-400/20 text-sky-200'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          {editingId ? 'Edit App' : 'Add New App'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'images'}
          onClick={() => {
            setActiveTab('images');
            void loadAssets();
          }}
          className={`cursor-pointer whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'images'
              ? 'bg-sky-400/20 text-sky-200'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Image Library ({assets.length})
        </button>
      </div>

      {/* Tab 1: Products list */}
      {activeTab === 'products' && (
        <div className="glass-panel overflow-hidden rounded-2xl">
          <div className="flex flex-col gap-3 border-b border-white/[0.08] p-5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Store Inventory</h2>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Filter inventory..."
                aria-label="Filter inventory"
                className="glass-input h-9 w-full rounded-lg pl-9 pr-3 text-sm sm:w-56"
              />
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <Layers className="mb-3 h-8 w-8 text-slate-500" />
              <p className="font-display text-lg font-semibold text-white">
                {products.length === 0 ? 'Your store is empty' : 'No matching products'}
              </p>
              <p className="mt-1 mb-6 max-w-sm text-sm text-slate-400">
                {products.length === 0
                  ? 'Add your first app with an image, description, and price to publish it live.'
                  : 'Clear your filter to view all published products.'}
              </p>
              {products.length === 0 && (
                <button
                  type="button"
                  onClick={startNewProduct}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-200"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add First App</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredProducts.map((product) => {
                const isConfirming = confirmDeleteId === product.id;
                const priceText = formatPrice(product.price, product.currency);
                return (
                  <div
                    key={product.id}
                    className="flex flex-col gap-4 p-5 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center"
                  >
                    <div className="h-16 w-22 shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#0b0e17]">
                      {isSafeImageUrl(product.imageUrl) ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Layers className="h-5 w-5 text-slate-500" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h3 className="font-display truncate text-base font-semibold text-white">
                          {product.name}
                        </h3>
                        <span className="font-mono text-sm font-semibold tabular-nums text-sky-300">
                          {priceText}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {product.category}
                        {product.description ? ` · ${product.description}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditProduct(product)}
                        aria-label={`Edit ${product.name}`}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.1]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>

                      {isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(product)}
                            className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-xs text-slate-300 hover:bg-white/[0.08]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(product.id)}
                          aria-label={`Delete ${product.name}`}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Add / Edit Product Form */}
      {activeTab === 'editor' && (
        <div className="grid items-start gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className="glass-panel space-y-5 rounded-2xl p-6 sm:p-8 lg:col-span-7"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">
                {editingId ? 'Edit Product' : 'Publish New App'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={startNewProduct}
                  className="cursor-pointer text-xs font-medium text-sky-300 hover:text-sky-200"
                >
                  Switch to New
                </button>
              )}
            </div>

            {/* Image uploader */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">Product Image</label>
                <button
                  type="button"
                  onClick={() => setShowUrlInput((prev) => !prev)}
                  className="cursor-pointer text-xs text-sky-300 hover:text-sky-200"
                >
                  {showUrlInput ? 'Upload file instead' : 'Or paste image URL'}
                </button>
              </div>

              {showUrlInput ? (
                <input
                  type="url"
                  value={form.imageUrl}
                  onChange={(event) => setForm((prev) => ({ ...prev, imageUrl: event.target.value }))}
                  placeholder="https://example.com/app-preview.png"
                  aria-label="Product image URL"
                  className="glass-input h-11 w-full rounded-xl px-4 text-sm placeholder:text-slate-500"
                />
              ) : (
                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`relative flex flex-col items-center justify-center rounded-xl border border-dashed px-5 py-7 text-center transition-colors ${
                    isDragging
                      ? 'border-sky-400 bg-sky-400/10'
                      : 'border-white/20 bg-white/[0.02] hover:border-white/30'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleFileChange}
                    aria-label="Upload product image"
                    className="sr-only"
                  />
                  <Upload className="mb-2 h-6 w-6 text-sky-300" />
                  <p className="text-sm font-medium text-slate-200">
                    {uploading ? 'Uploading image...' : 'Drop an image here or choose a file'}
                  </p>
                  <p className="mt-1 mb-4 text-xs text-slate-500">
                    PNG, JPG, WEBP, or GIF up to 5 MB
                  </p>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="cursor-pointer rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] disabled:opacity-50"
                  >
                    {uploading ? 'Uploading...' : form.imageUrl ? 'Replace Image' : 'Select Image'}
                  </button>
                </div>
              )}

              {form.imageUrl && (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                  <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-[#090d16]">
                    {isSafeImageUrl(form.imageUrl) && (
                      <img
                        src={form.imageUrl}
                        alt="Selected preview"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <p className="min-w-0 flex-1 truncate font-mono text-xs text-slate-300">
                    {form.imageUrl}
                  </p>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, imageUrl: '' }))}
                    className="cursor-pointer rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-white"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="product-name"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Product Name
              </label>
              <input
                id="product-name"
                type="text"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="e.g. Apex Video Suite Pro"
                required
                className="glass-input h-11 w-full rounded-xl px-4 text-sm placeholder:text-slate-500"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="product-price"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Price
                </label>
                <input
                  id="product-price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.price}
                  onChange={(event) => setForm((prev) => ({ ...prev, price: event.target.value }))}
                  placeholder="49"
                  required
                  className="glass-input h-11 w-full rounded-xl px-4 text-sm tabular-nums placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="product-currency"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Currency
                </label>
                <select
                  id="product-currency"
                  value={form.currency}
                  onChange={(event) => setForm((prev) => ({ ...prev, currency: event.target.value }))}
                  className="glass-input h-11 w-full cursor-pointer rounded-xl px-3.5 text-sm"
                >
                  {ALLOWED_CURRENCIES.map((cur) => (
                    <option key={cur} value={cur} className="bg-[#0a0e18] text-slate-100">
                      {cur}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="product-category"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Category
                </label>
                <input
                  id="product-category"
                  type="text"
                  value={form.category}
                  onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
                  placeholder="Software"
                  className="glass-input h-11 w-full rounded-xl px-4 text-sm placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="product-description"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Description
              </label>
              <textarea
                id="product-description"
                rows={4}
                value={form.description}
                onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                placeholder="Describe key features, platform support, and license details..."
                className="glass-input w-full rounded-xl px-4 py-3 text-sm leading-relaxed placeholder:text-slate-500"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              >
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Save Changes'
                      : 'Publish Product'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                  setFormError(null);
                  setActiveTab('products');
                }}
                className="min-h-11 cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] px-5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.08]"
              >
                Cancel
              </button>
            </div>
          </form>

          {/* Live storefront card preview */}
          <div className="lg:col-span-5">
            <p className="mb-3 text-xs font-medium text-slate-400">Live Card Preview</p>
            <div className="glass-panel flex flex-col rounded-2xl p-4">
              <div className="mb-4 aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-[#0b0e17]">
                {form.imageUrl && isSafeImageUrl(form.imageUrl) ? (
                  <img
                    src={form.imageUrl}
                    alt="Live card preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-500">
                    <ImagePlus className="h-8 w-8" />
                    <span className="text-xs">Upload an image to preview</span>
                  </div>
                )}
              </div>

              <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-400">
                <span>{form.category.trim() || 'Software'}</span>
                <span aria-hidden="true">·</span>
                <span>{form.currency}</span>
              </div>

              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="font-display truncate text-lg font-semibold text-white">
                  {form.name.trim() || 'App Name'}
                </h3>
                <span className="font-display shrink-0 text-lg font-bold tabular-nums text-sky-300">
                  {formatPrice(previewPrice, form.currency)}
                </span>
              </div>

              <p className="mb-5 line-clamp-2 text-sm leading-relaxed text-slate-400">
                {form.description.trim() ||
                  'Your product description will appear here with automatic WhatsApp checkout.'}
              </p>

              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="whatsapp-cta flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Buy on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Image Library Manager */}
      {activeTab === 'images' && (
        <div className="glass-panel rounded-2xl p-6 sm:p-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Uploaded Images</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Upload once and reuse across products. Unused images can be safely deleted.
              </p>
            </div>
            <div>
              <input
                type="file"
                id="library-upload"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
                className="sr-only"
              />
              <label
                htmlFor="library-upload"
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-200"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
              </label>
            </div>
          </div>

          {loadingAssets ? (
            <p className="py-12 text-center text-sm text-slate-400">Loading uploaded images...</p>
          ) : assets.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-center">
              <Images className="mb-3 h-8 w-8 text-slate-500" />
              <p className="font-display text-base font-semibold text-white">No uploaded images yet</p>
              <p className="mt-1 text-sm text-slate-400">
                Upload product visuals here or directly while adding a new app.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {assets.map((asset) => {
                const isConfirming = confirmDeleteAsset === asset.filename;
                return (
                  <div
                    key={asset.filename}
                    className="glass-panel-subtle flex flex-col overflow-hidden rounded-xl p-3"
                  >
                    <div className="mb-3 aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#090d16]">
                      <img
                        src={asset.url}
                        alt={asset.filename}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="mb-3 flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="truncate font-mono">{formatFileSize(asset.size)}</span>
                      <span>
                        {asset.usedByCount > 0
                          ? `Used by ${asset.usedByCount}`
                          : 'Unused'}
                      </span>
                    </div>
                    <div className="mt-auto flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, imageUrl: asset.url }));
                          setShowUrlInput(false);
                          setActiveTab('editor');
                        }}
                        className="flex-1 cursor-pointer rounded-lg border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.12]"
                      >
                        Use in Editor
                      </button>

                      {isConfirming ? (
                        <button
                          type="button"
                          onClick={() => void handleDeleteAsset(asset)}
                          className="cursor-pointer rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={asset.usedByCount > 0}
                          onClick={() => setConfirmDeleteAsset(asset.filename)}
                          aria-label={`Delete image ${asset.filename}`}
                          className="cursor-pointer rounded-lg border border-rose-500/25 bg-rose-500/10 p-2 text-rose-200 transition-colors hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
