import type { ProductInput } from '../types.ts';
import { isSafeImageUrl } from './store.ts';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_CURRENCIES = ['USD', 'PKR', 'EUR', 'GBP'] as const;

const SAFE_FILENAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|gif)$/i;

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface NormalizedProductPayload {
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  imageUrl: string;
}

export function validateProductInput(raw: unknown): ValidationResult<NormalizedProductPayload> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Product data is required.' };
  }

  const input = raw as Partial<ProductInput>;
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const category = typeof input.category === 'string' ? input.category.trim() : '';
  const imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';
  const currency = typeof input.currency === 'string' && input.currency.trim()
    ? input.currency.trim().toUpperCase()
    : 'USD';

  if (name.length < 2 || name.length > 120) {
    return { ok: false, error: 'Product name must be between 2 and 120 characters.' };
  }

  if (description.length > 2000) {
    return { ok: false, error: 'Description must be 2,000 characters or fewer.' };
  }

  if (category.length > 60) {
    return { ok: false, error: 'Category must be 60 characters or fewer.' };
  }

  const numericPrice = typeof input.price === 'number'
    ? input.price
    : typeof input.price === 'string' && input.price.trim() !== ''
      ? Number(input.price)
      : Number.NaN;

  if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > 999999.99) {
    return { ok: false, error: 'Enter a valid price between 0 and 999,999.99.' };
  }

  if (!(ALLOWED_CURRENCIES as readonly string[]).includes(currency)) {
    return { ok: false, error: 'Select a supported currency (USD, PKR, EUR, or GBP).' };
  }

  if (!imageUrl || !isSafeImageUrl(imageUrl)) {
    return { ok: false, error: 'Upload a product image or provide a valid https:// image URL.' };
  }

  return {
    ok: true,
    data: {
      name,
      description,
      price: Math.round(numericPrice * 100) / 100,
      currency,
      category: category || 'Software',
      imageUrl,
    },
  };
}

export function validateAccessCodeInput(raw: unknown): ValidationResult<string> {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Access code is required.' };
  }
  const code = raw.trim();
  if (code.length < 4 || code.length > 64) {
    return { ok: false, error: 'Access code must be between 4 and 64 characters.' };
  }
  return { ok: true, data: code };
}

export function isSafeUploadFilename(filename: string): boolean {
  if (typeof filename !== 'string') return false;
  return SAFE_FILENAME_RE.test(filename);
}

export interface DetectedImageType {
  ext: 'png' | 'jpg' | 'webp' | 'gif';
  mimeType: string;
}

export function detectImageMimeFromMagicBytes(bytes: Uint8Array): DetectedImageType | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: 'png', mimeType: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mimeType: 'image/jpeg' };
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { ext: 'gif', mimeType: 'image/gif' };
  }

  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: 'webp', mimeType: 'image/webp' };
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
