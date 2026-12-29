import type { Product, SortOption, StoreStats } from '../types.ts';

export const WHATSAPP_NUMBER = '923224829861';
export const STORE_NAME = 'PREMIUM PRO APP STORE';
export const SYNC_CHANNEL_NAME = 'premium-pro-app-store-sync';

const SAFE_UPLOAD_PATH_RE = /^\/api\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|gif)$/i;

export function isSafeImageUrl(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (SAFE_UPLOAD_PATH_RE.test(trimmed)) return true;
  if (trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatPrice(price: number, currency = 'USD'): string {
  const safeAmount = Number.isFinite(price) && price >= 0 ? price : 0;
  const normalizedCurrency = (currency || 'USD').toUpperCase();

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: normalizedCurrency,
      minimumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `$${safeAmount % 1 === 0 ? safeAmount.toFixed(0) : safeAmount.toFixed(2)}`;
  }
}

export function buildWhatsAppMessage(product: Pick<Product, 'name' | 'price' | 'currency'>): string {
  const formattedPrice = formatPrice(product.price, product.currency);
  return [
    `Hello! I would like to buy this app from ${STORE_NAME}:`,
    `Product: ${product.name}`,
    `Price: ${formattedPrice}`,
    'Please share payment and delivery details.',
  ].join('\n');
}

export function buildWhatsAppUrl(
  product: Pick<Product, 'name' | 'price' | 'currency'>,
  phoneNumber = WHATSAPP_NUMBER,
): string {
  const cleanPhone = phoneNumber.replace(/[^\d]/g, '');
  const message = buildWhatsAppMessage(product);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function buildDirectWhatsAppUrl(phoneNumber = WHATSAPP_NUMBER): string {
  const cleanPhone = phoneNumber.replace(/[^\d]/g, '');
  const message = `Hello! I have a question about apps available on ${STORE_NAME}.`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function extractCategories(products: Product[]): string[] {
  const set = new Set<string>();
  for (const product of products) {
    const clean = product.category.trim();
    if (clean) set.add(clean);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function filterAndSortProducts(
  products: Product[],
  options: { query?: string; category?: string; sort?: SortOption },
): Product[] {
  const query = (options.query || '').trim().toLowerCase();
  const category = (options.category || 'all').trim().toLowerCase();
  const sort: SortOption = options.sort || 'newest';

  const filtered = products.filter((product) => {
    if (category && category !== 'all' && product.category.trim().toLowerCase() !== category) {
      return false;
    }
    if (!query) return true;
    const haystack = `${product.name} ${product.description} ${product.category}`.toLowerCase();
    return haystack.includes(query);
  });

  return [...filtered].sort((a, b) => {
    switch (sort) {
      case 'price-asc':
        return a.price - b.price || a.name.localeCompare(b.name);
      case 'price-desc':
        return b.price - a.price || a.name.localeCompare(b.name);
      case 'name-asc':
        return a.name.localeCompare(b.name);
      case 'newest':
      default:
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
  });
}

export function computeStoreStats(products: Product[], assetCount: number): StoreStats {
  const totalProducts = products.length;
  const categories = extractCategories(products);
  const sum = products.reduce((acc, item) => acc + (Number.isFinite(item.price) ? item.price : 0), 0);
  const averagePrice = totalProducts > 0 ? Math.round((sum / totalProducts) * 100) / 100 : 0;

  return {
    totalProducts,
    totalCategories: categories.length,
    averagePrice,
    totalAssets: Math.max(0, assetCount),
  };
}
