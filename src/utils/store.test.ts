import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WHATSAPP_NUMBER,
  buildWhatsAppUrl,
  computeStoreStats,
  filterAndSortProducts,
  formatPrice,
  isSafeImageUrl,
} from './store.ts';
import {
  detectImageMimeFromMagicBytes,
  formatFileSize,
  isSafeUploadFilename,
  validateAccessCodeInput,
  validateProductInput,
} from './validation.ts';
import type { Product } from '../types.ts';

const sampleProducts: Product[] = [
  {
    id: '1',
    name: 'Chronos Editor Pro',
    description: 'High-speed video timeline editor.',
    price: 79,
    currency: 'USD',
    category: 'Creative',
    imageUrl: 'https://example.com/chronos.png',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
  },
  {
    id: '2',
    name: 'Aurora Vault',
    description: 'Encrypted password and key suite.',
    price: 29.5,
    currency: 'USD',
    category: 'Security',
    imageUrl: '/api/uploads/550e8400-e29b-41d4-a716-446655440000.png',
    createdAt: '2026-01-05T10:00:00.000Z',
    updatedAt: '2026-01-05T10:00:00.000Z',
  },
  {
    id: '3',
    name: 'Atlas Analytics',
    description: 'Business intelligence desktop app.',
    price: 149,
    currency: 'USD',
    category: 'Business',
    imageUrl: 'https://example.com/atlas.png',
    createdAt: '2026-01-03T10:00:00.000Z',
    updatedAt: '2026-01-03T10:00:00.000Z',
  },
];

test('buildWhatsAppUrl targets 923224829861 with encoded product name and price', () => {
  const url = buildWhatsAppUrl(sampleProducts[0]);
  assert.ok(url.startsWith(`https://wa.me/${WHATSAPP_NUMBER}?text=`));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.match(decoded, /Chronos Editor Pro/);
  assert.match(decoded, /\$79/);
});

test('formatPrice handles integer and decimal amounts', () => {
  assert.equal(formatPrice(49, 'USD'), '$49');
  assert.equal(formatPrice(29.5, 'USD'), '$29.50');
  assert.equal(formatPrice(1200, 'USD'), '$1,200');
});

test('isSafeImageUrl allows uploads and https/http and blocks javascript/data schemes', () => {
  assert.equal(isSafeImageUrl('/api/uploads/550e8400-e29b-41d4-a716-446655440000.png'), true);
  assert.equal(isSafeImageUrl('https://cdn.example.com/app.webp'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageUrl('/api/uploads/../../etc/passwd'), false);
});

test('filterAndSortProducts filters by query and category and sorts accurately', () => {
  const byQuery = filterAndSortProducts(sampleProducts, { query: 'vault' });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, '2');

  const byCategory = filterAndSortProducts(sampleProducts, { category: 'Business' });
  assert.equal(byCategory.length, 1);
  assert.equal(byCategory[0].id, '3');

  const priceAsc = filterAndSortProducts(sampleProducts, { sort: 'price-asc' });
  assert.deepEqual(priceAsc.map((p) => p.id), ['2', '1', '3']);

  const newest = filterAndSortProducts(sampleProducts, { sort: 'newest' });
  assert.deepEqual(newest.map((p) => p.id), ['2', '3', '1']);
});

test('computeStoreStats aggregates totals and average cleanly including empty state', () => {
  assert.deepEqual(computeStoreStats([], 0), {
    totalProducts: 0,
    totalCategories: 0,
    averagePrice: 0,
    totalAssets: 0,
  });

  const stats = computeStoreStats(sampleProducts, 4);
  assert.equal(stats.totalProducts, 3);
  assert.equal(stats.totalCategories, 3);
  assert.equal(stats.averagePrice, 85.83);
  assert.equal(stats.totalAssets, 4);
});

test('validateProductInput enforces required fields and normalizes values', () => {
  const valid = validateProductInput({
    name: '  Studio Pro  ',
    description: 'Clean audio mastering suite.',
    price: '49.99',
    currency: 'usd',
    category: '  Audio ',
    imageUrl: '/api/uploads/550e8400-e29b-41d4-a716-446655440000.webp',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.data?.name, 'Studio Pro');
  assert.equal(valid.data?.price, 49.99);
  assert.equal(valid.data?.currency, 'USD');
  assert.equal(valid.data?.category, 'Audio');

  const badPrice = validateProductInput({
    name: 'Bad App',
    description: 'Oops',
    price: -5,
    imageUrl: 'https://example.com/a.png',
  });
  assert.equal(badPrice.ok, false);

  const badUrl = validateProductInput({
    name: 'XSS App',
    description: 'Nope',
    price: 10,
    imageUrl: 'javascript:alert(1)',
  });
  assert.equal(badUrl.ok, false);
});

test('validateAccessCodeInput checks bounds', () => {
  assert.equal(validateAccessCodeInput('12').ok, false);
  assert.equal(validateAccessCodeInput('555666').ok, true);
});

test('isSafeUploadFilename rejects path traversal and non-UUID names', () => {
  assert.equal(isSafeUploadFilename('550e8400-e29b-41d4-a716-446655440000.png'), true);
  assert.equal(isSafeUploadFilename('../secret.png'), false);
  assert.equal(isSafeUploadFilename('550e8400-e29b-41d4-a716-446655440000.svg'), false);
});

test('detectImageMimeFromMagicBytes identifies PNG, JPEG, WEBP, GIF and rejects SVG', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const svg = new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));

  assert.equal(detectImageMimeFromMagicBytes(png)?.ext, 'png');
  assert.equal(detectImageMimeFromMagicBytes(jpg)?.ext, 'jpg');
  assert.equal(detectImageMimeFromMagicBytes(webp)?.ext, 'webp');
  assert.equal(detectImageMimeFromMagicBytes(svg), null);
});

test('formatFileSize renders readable units', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(1024 * 1024 * 1.5), '1.50 MB');
});
