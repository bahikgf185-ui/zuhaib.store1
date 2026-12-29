import { useMemo, useState } from 'react';
import { ArrowDown, ChevronDown, MessageCircle, PackageOpen, Search } from 'lucide-react';
import type { Product, SortOption } from '../types.ts';
import {
  STORE_NAME,
  WHATSAPP_NUMBER,
  buildDirectWhatsAppUrl,
  extractCategories,
  filterAndSortProducts,
} from '../utils/store.ts';
import { ProductCard } from './ProductCard.tsx';
import { ProductModal } from './ProductModal.tsx';

interface StorefrontViewProps {
  products: Product[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigateAdmin: () => void;
}

export function StorefrontView({
  products,
  loading,
  error,
  onRetry,
  onNavigateAdmin,
}: StorefrontViewProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const categories = useMemo(() => extractCategories(products), [products]);

  const visibleProducts = useMemo(
    () => filterAndSortProducts(products, { query, category: activeCategory, sort }),
    [products, query, activeCategory, sort],
  );

  const directWhatsAppUrl = buildDirectWhatsAppUrl(WHATSAPP_NUMBER);

  const scrollToCatalog = () => {
    const el = document.getElementById('catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div id="top" className="relative z-10 flex min-h-[calc(100vh-4rem)] flex-col">
      {/* Hero section */}
      <section className="mx-auto flex w-full max-w-6xl flex-col items-center px-5 pt-14 pb-16 text-center sm:px-8 sm:pt-20 sm:pb-20">
        <p className="mb-4 text-xs font-medium tracking-[0.22em] text-sky-300/90 uppercase">
          Curated Digital Software
        </p>

        <h1
          className="font-display mb-5 max-w-4xl border-[#ffffff] text-4xl font-bold tracking-tight text-white sm:text-6xl lg:text-[4rem]"
          style={{ textWrap: 'balance', lineHeight: 1.06, borderColor: '#ffffff' }}
        >
          Professional apps built for modern workflows.
        </h1>

        <p
          className="mb-9 max-w-2xl text-base leading-relaxed text-slate-300/90 sm:text-lg"
          style={{ textWrap: 'balance' }}
        >
          Discover verified desktop tools, creative suites, and productivity software with direct
          ordering and personal support through WhatsApp.
        </p>

        <div className="flex flex-col items-center justify-center gap-3.5 sm:flex-row sm:gap-4">
          <button
            type="button"
            onClick={scrollToCatalog}
            className="neon-cta-white inline-flex min-h-12 w-full min-w-[216px] cursor-pointer items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:w-auto"
          >
            <span>Browse Apps</span>
            <ArrowDown className="h-4 w-4" />
          </button>

          <a
            href={directWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-panel-subtle inline-flex min-h-12 w-full min-w-[216px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-slate-100 transition-all hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:w-auto"
          >
            <MessageCircle className="h-4 w-4 text-emerald-400" />
            <span>Contact on WhatsApp</span>
          </a>
        </div>
      </section>

      {/* Catalog section */}
      <section
        id="catalog"
        className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 pb-24 sm:px-8"
      >
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              App Catalog
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              {products.length === 0
                ? 'Freshly initialized storefront ready for upcoming releases.'
                : `${visibleProducts.length} of ${products.length} ${products.length === 1 ? 'app' : 'apps'} available`}
            </p>
          </div>

          {products.length > 0 && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search apps..."
                  aria-label="Search apps"
                  className="glass-input h-10 w-full rounded-xl pl-10 pr-4 text-sm placeholder:text-slate-500 sm:w-56"
                />
              </div>

              <div className="relative">
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortOption)}
                  aria-label="Sort apps"
                  className="glass-input h-10 w-full cursor-pointer appearance-none rounded-xl pl-3.5 pr-9 text-sm sm:w-auto"
                >
                  <option value="newest" className="bg-[#0a0e18] text-slate-100">
                    Newest first
                  </option>
                  <option value="price-asc" className="bg-[#0a0e18] text-slate-100">
                    Price: Low to high
                  </option>
                  <option value="price-desc" className="bg-[#0a0e18] text-slate-100">
                    Price: High to low
                  </option>
                  <option value="name-asc" className="bg-[#0a0e18] text-slate-100">
                    Name: A to Z
                  </option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
            </div>
          )}
        </div>

        {/* Category filter tabs when categories exist */}
        {products.length > 0 && categories.length > 1 && (
          <div
            role="tablist"
            aria-label="Filter by category"
            className="mb-8 flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'all'}
              onClick={() => setActiveCategory('all')}
              className={`cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                activeCategory === 'all'
                  ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/40'
                  : 'bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-slate-200'
              }`}
            >
              All Apps
            </button>
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={activeCategory === category}
                onClick={() => setActiveCategory(category)}
                className={`cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  activeCategory === category
                    ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/40'
                    : 'bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-slate-200'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div
            aria-label="Loading apps"
            className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {[0, 1, 2].map((key) => (
              <div
                key={key}
                className="glass-panel-subtle h-[360px] animate-pulse rounded-2xl p-4"
              >
                <div className="mb-4 aspect-[4/3] w-full rounded-xl bg-white/[0.04]" />
                <div className="mb-2 h-4 w-24 rounded bg-white/[0.06]" />
                <div className="mb-3 h-5 w-2/3 rounded bg-white/[0.07]" />
                <div className="mt-auto h-11 w-full rounded-xl bg-white/[0.05]" />
              </div>
            ))}
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <div className="glass-panel mx-auto max-w-xl rounded-2xl px-8 py-12 text-center">
            <h3 className="font-display mb-2 text-xl font-semibold text-white">
              Unable to load catalog
            </h3>
            <p className="mb-6 text-sm text-slate-400">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="cursor-pointer rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-200"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Empty store state (default initial state) */}
        {!loading && !error && products.length === 0 && (
          <div
            data-testid="empty-store"
            className="glass-panel mx-auto flex max-w-2xl flex-col items-center rounded-2xl px-8 py-16 text-center sm:py-20"
          >
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-400/20 bg-sky-400/[0.08] text-sky-300 shadow-[0_0_40px_-10px_rgba(56,189,248,0.5)]">
              <PackageOpen className="h-8 w-8" />
            </div>
            <h3 className="font-display mb-2.5 text-2xl font-semibold text-white">
              No apps published yet
            </h3>
            <p className="mb-8 max-w-md text-sm leading-relaxed text-slate-400">
              Our catalog is currently empty while new professional software releases are prepared.
              Check back soon or message us directly on WhatsApp for inquiries.
            </p>
            <a
              href={directWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="whatsapp-cta inline-flex min-h-11 items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Message Us on WhatsApp</span>
            </a>
          </div>
        )}

        {/* Search no-match state */}
        {!loading && !error && products.length > 0 && visibleProducts.length === 0 && (
          <div className="glass-panel-subtle mx-auto max-w-lg rounded-2xl px-8 py-12 text-center">
            <h3 className="font-display mb-2 text-lg font-semibold text-white">
              No matching apps found
            </h3>
            <p className="mb-5 text-sm text-slate-400">
              Try a different keyword or reset the category filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveCategory('all');
              }}
              className="cursor-pointer rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/[0.12]"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* Product grid */}
        {!loading && !error && visibleProducts.length > 0 && (
          <div
            data-testid="product-grid"
            className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7"
          >
            {visibleProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={setSelectedProduct}
              />
            ))}
          </div>
        )}
      </section>

      {/* About section */}
      <section
        id="about"
        className="mx-auto w-full max-w-6xl scroll-mt-20 border-t border-white/[0.07] px-5 py-20 sm:px-8"
      >
        <div className="grid gap-10 md:grid-cols-3 md:gap-12">
          <div>
            <p className="font-mono mb-2 text-xs text-sky-400/90">01</p>
            <h3 className="font-display mb-2 text-lg font-semibold text-white">
              Direct WhatsApp Ordering
            </h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Select any app and tap Buy on WhatsApp to open chat with the product name and price
              already included in your message.
            </p>
          </div>
          <div>
            <p className="font-mono mb-2 text-xs text-sky-400/90">02</p>
            <h3 className="font-display mb-2 text-lg font-semibold text-white">
              Curated Software Catalog
            </h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Every listing is published and maintained directly by the store owner with clear
              pricing, imagery, and concise details.
            </p>
          </div>
          <div>
            <p className="font-mono mb-2 text-xs text-sky-400/90">03</p>
            <h3 className="font-display mb-2 text-lg font-semibold text-white">
              Personal Assistance
            </h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Have a question before purchasing? Reach out directly for licensing details, setup
              guidance, and fast delivery coordination.
            </p>
          </div>
        </div>
      </section>

      {/* Contact section */}
      <section
        id="contact"
        className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 pb-20 sm:px-8"
      >
        <div className="glass-panel flex flex-col items-start justify-between gap-6 rounded-2xl p-8 sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="font-display mb-2 text-2xl font-bold text-white">
              Ready to order or have questions?
            </h2>
            <p className="text-sm text-slate-400">
              Message us anytime on WhatsApp at{' '}
              <span className="font-mono text-slate-200">+{WHATSAPP_NUMBER}</span>.
            </p>
          </div>
          <a
            href={directWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="whatsapp-cta inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Start WhatsApp Chat</span>
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-white/[0.07] bg-[#05060a]/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:px-8">
          <p>
            © {new Date().getFullYear()} {STORE_NAME}. All rights reserved.
          </p>
          <div className="flex items-center gap-6">
            <a
              href={directWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-slate-300"
            >
              WhatsApp Support
            </a>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="cursor-pointer transition-colors hover:text-cyan-300"
            >
              Admin Login
            </button>
          </div>
        </div>
      </footer>

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
}
