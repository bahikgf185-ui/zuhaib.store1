import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { Product, UploadedAsset } from './src/types.ts';
import {
  MAX_IMAGE_BYTES,
  detectImageMimeFromMagicBytes,
  isSafeUploadFilename,
  validateAccessCodeInput,
  validateProductInput,
} from './src/utils/validation.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const PRODUCTS_FILE = path.resolve(DATA_DIR, 'products.json');
const AUTH_FILE = path.resolve(DATA_DIR, 'auth.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

// Ensure persistent directories exist and database starts strictly empty
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(PRODUCTS_FILE)) {
  fs.writeFileSync(PRODUCTS_FILE, '[]\n', 'utf8');
}

interface StoredAuthCredential {
  algorithm: 'scrypt';
  salt: string;
  hash: string;
  createdAt: string;
}

interface SessionRecord {
  expiresAt: number;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 10;

const sessions = new Map<string, SessionRecord>();
const loginAttempts = new Map<string, RateLimitBucket>();

let writeQueue: Promise<void> = Promise.resolve();

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function createSession(): { token: string; expiresAt: number } {
  const now = Date.now();
  for (const [digest, record] of sessions.entries()) {
    if (record.expiresAt <= now) {
      sessions.delete(digest);
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = now + SESSION_TTL_MS;
  sessions.set(hashToken(token), { expiresAt });
  return { token, expiresAt };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const digest = hashToken(token);
  const record = sessions.get(digest);
  if (!record) return false;
  if (record.expiresAt <= Date.now()) {
    sessions.delete(digest);
    return false;
  }
  return true;
}

function getEnvAccessCode(): string {
  return (process.env.ADMIN_ACCESS_CODE || '').trim();
}

function readStoredCredential(): StoredAuthCredential | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAuthCredential>;
    if (
      parsed.algorithm === 'scrypt' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      parsed.salt.length > 0 &&
      parsed.hash.length > 0
    ) {
      return {
        algorithm: 'scrypt',
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function hashAccessCode(code: string, saltHex: string): Buffer {
  return crypto.scryptSync(code, Buffer.from(saltHex, 'hex'), 64);
}

function verifyAccessCode(submitted: string): boolean {
  const envCode = getEnvAccessCode();
  if (envCode.length > 0) {
    const a = crypto.createHash('sha256').update(submitted).digest();
    const b = crypto.createHash('sha256').update(envCode).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const stored = readStoredCredential();
  if (!stored) return false;
  const derived = hashAccessCode(submitted, stored.salt);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getAdminConfigurationState(): { configured: boolean; envConfigured: boolean } {
  const envConfigured = getEnvAccessCode().length > 0;
  const storedConfigured = readStoredCredential() !== null;
  return {
    configured: envConfigured || storedConfigured,
    envConfigured,
  };
}

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = loginAttempts.get(key);
  if (!bucket || bucket.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= AUTH_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const existing = loginAttempts.get(key);
  if (!existing || existing.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearFailedAttempts(key: string): void {
  loginAttempts.delete(key);
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

function readProducts(): Product[] {
  try {
    if (!fs.existsSync(PRODUCTS_FILE)) return [];
    const raw = fs.readFileSync(PRODUCTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Product[]) : [];
  } catch {
    return [];
  }
}

function writeProductsAtomic(products: Product[]): Promise<void> {
  const operation = async () => {
    const tmpPath = path.resolve(DATA_DIR, `products.tmp.${crypto.randomUUID()}.json`);
    const payload = JSON.stringify(products, null, 2) + '\n';
    await fs.promises.writeFile(tmpPath, payload, 'utf8');
    await fs.promises.rename(tmpPath, PRODUCTS_FILE);
  };
  const next = writeQueue.then(operation, operation);
  writeQueue = next.catch(() => undefined);
  return next;
}

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function resolveSafeUploadPath(filename: string): string | null {
  if (!isSafeUploadFilename(filename)) return null;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  return resolved;
}

function listUploadedAssets(products: Product[]): UploadedAsset[] {
  let entries: string[] = [];
  try {
    entries = fs.readdirSync(UPLOADS_DIR);
  } catch {
    return [];
  }

  const assets: UploadedAsset[] = [];
  for (const filename of entries) {
    const resolved = resolveSafeUploadPath(filename);
    if (!resolved) continue;
    try {
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) continue;
      const ext = path.extname(filename).toLowerCase();
      const url = `/api/uploads/${filename}`;
      const usedByCount = products.filter((p) => p.imageUrl === url).length;
      assets.push({
        filename,
        url,
        size: stat.size,
        mimeType: MIME_BY_EXT[ext] || 'application/octet-stream',
        createdAt: stat.mtime.toISOString(),
        usedByCount,
      });
    } catch {
      // Skip unreadable file entry
    }
  }

  return assets.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '8mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    const products = readProducts();
    res.json({ status: 'ok', productCount: products.length });
  });

  // Public product endpoints
  app.get('/api/products', (_req, res) => {
    const products = readProducts().sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    res.json({ products, updatedAt: new Date().toISOString() });
  });

  app.get('/api/products/:id', (req, res) => {
    const products = readProducts();
    const product = products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product });
  });

  // Safe public serving of uploaded images
  app.get('/api/uploads/:filename', (req, res) => {
    const resolved = resolveSafeUploadPath(req.params.filename);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Admin auth status
  app.get('/api/admin/status', (req, res) => {
    const { configured, envConfigured } = getAdminConfigurationState();
    const authenticated = isTokenValid(extractBearerToken(req));
    res.json({
      configured,
      setupRequired: !configured,
      authenticated,
      envConfigured,
    });
  });

  // One-time first-run admin claim (only allowed when no env secret and no stored hash exist)
  app.post('/api/admin/setup', (req, res) => {
    const { configured } = getAdminConfigurationState();
    if (configured) {
      res.status(403).json({ error: 'Admin access code is already configured.' });
      return;
    }

    const clientKey = getClientKey(req);
    const limit = checkRateLimit(clientKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many attempts. Please try again in ${limit.retryAfterSec} seconds.`,
      });
      return;
    }

    const parsed = validateAccessCodeInput(req.body?.code);
    if (!parsed.ok || !parsed.data) {
      recordFailedAttempt(clientKey);
      res.status(400).json({ error: parsed.error || 'Invalid access code.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashAccessCode(parsed.data, salt).toString('hex');
    const record: StoredAuthCredential = {
      algorithm: 'scrypt',
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };

    try {
      // Atomic exclusive create prevents concurrent claim races
      fs.writeFileSync(AUTH_FILE, JSON.stringify(record, null, 2) + '\n', {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600,
      });
    } catch {
      res.status(403).json({ error: 'Admin access code has already been initialized.' });
      return;
    }

    clearFailedAttempts(clientKey);
    const session = createSession();
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      message: 'Admin access code saved and session unlocked.',
    });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const { configured } = getAdminConfigurationState();
    if (!configured) {
      res.status(400).json({
        error: 'Admin access code is not configured yet. Complete first-run setup first.',
        setupRequired: true,
      });
      return;
    }

    const clientKey = getClientKey(req);
    const limit = checkRateLimit(clientKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many failed attempts. Please wait ${limit.retryAfterSec} seconds.`,
      });
      return;
    }

    const parsed = validateAccessCodeInput(req.body?.code);
    if (!parsed.ok || !parsed.data) {
      recordFailedAttempt(clientKey);
      res.status(401).json({ error: 'Invalid access code.' });
      return;
    }

    if (!verifyAccessCode(parsed.data)) {
      recordFailedAttempt(clientKey);
      res.status(401).json({ error: 'Invalid access code.' });
      return;
    }

    clearFailedAttempts(clientKey);
    const session = createSession();
    res.json({ token: session.token, expiresAt: session.expiresAt });
  });

  // Admin logout
  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      sessions.delete(hashToken(token));
    }
    res.json({ ok: true });
  });

  // Protected image upload
  app.post('/api/uploads', requireAdmin, async (req, res) => {
    try {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Upload a valid PNG, JPG, WEBP, or GIF image.' });
        return;
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
        res.status(400).json({ error: 'Image file size must be between 1 byte and 5 MB.' });
        return;
      }

      const detected = detectImageMimeFromMagicBytes(new Uint8Array(buffer));
      if (!detected) {
        res.status(400).json({ error: 'The uploaded file is not a valid raster image.' });
        return;
      }

      const filename = `${crypto.randomUUID()}.${detected.ext}`;
      const targetPath = resolveSafeUploadPath(filename);
      if (!targetPath) {
        res.status(400).json({ error: 'Failed to allocate safe upload path.' });
        return;
      }

      await fs.promises.writeFile(targetPath, buffer);
      const asset: UploadedAsset = {
        filename,
        url: `/api/uploads/${filename}`,
        size: buffer.length,
        mimeType: detected.mimeType,
        createdAt: new Date().toISOString(),
        usedByCount: 0,
      };
      res.status(201).json({ asset });
    } catch {
      res.status(500).json({ error: 'Failed to save uploaded image.' });
    }
  });

  // Protected asset manager listing
  app.get('/api/uploads', requireAdmin, (_req, res) => {
    const products = readProducts();
    const assets = listUploadedAssets(products);
    res.json({ assets });
  });

  // Protected asset deletion
  app.delete('/api/uploads/:filename', requireAdmin, async (req, res) => {
    const resolved = resolveSafeUploadPath(req.params.filename);
    if (!resolved) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }

    const products = readProducts();
    const url = `/api/uploads/${req.params.filename}`;
    const inUse = products.some((p) => p.imageUrl === url);
    if (inUse) {
      res.status(409).json({
        error: 'This image is currently assigned to a product. Edit or delete that product first.',
      });
      return;
    }

    try {
      await fs.promises.unlink(resolved);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete image.' });
    }
  });

  // Protected product CRUD
  app.post('/api/products', requireAdmin, async (req, res) => {
    const validation = validateProductInput(req.body);
    if (!validation.ok || !validation.data) {
      res.status(400).json({ error: validation.error || 'Invalid product details.' });
      return;
    }

    const now = new Date().toISOString();
    const product: Product = {
      id: crypto.randomUUID(),
      ...validation.data,
      createdAt: now,
      updatedAt: now,
    };

    const products = readProducts();
    products.unshift(product);
    await writeProductsAtomic(products);
    res.status(201).json({ product });
  });

  app.put('/api/products/:id', requireAdmin, async (req, res) => {
    const validation = validateProductInput(req.body);
    if (!validation.ok || !validation.data) {
      res.status(400).json({ error: validation.error || 'Invalid product details.' });
      return;
    }

    const products = readProducts();
    const index = products.findIndex((p) => p.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const updated: Product = {
      ...products[index],
      ...validation.data,
      updatedAt: new Date().toISOString(),
    };
    products[index] = updated;
    await writeProductsAtomic(products);
    res.json({ product: updated });
  });

  app.delete('/api/products/:id', requireAdmin, async (req, res) => {
    const products = readProducts();
    const index = products.findIndex((p) => p.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const [removed] = products.splice(index, 1);
    await writeProductsAtomic(products);
    res.json({ ok: true, removed });
  });

  // Protected one-click source code ZIP download (strictly confined to root archive file)
  app.get('/api/admin/export-zip', requireAdmin, (_req, res) => {
    const zipFilename = 'premium-pro-app-store.zip';
    const zipPath = path.resolve(ROOT_DIR, zipFilename);
    if (!zipPath.startsWith(ROOT_DIR + path.sep) || !fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Source archive is not available yet.' });
      return;
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(zipPath);
  });

  // Return JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Payload error handler
  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err && err.status === 413) {
      res.status(413).json({ error: 'Upload payload is too large (maximum 5 MB image).' });
      return;
    }
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    next(err);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PREMIUM PRO APP STORE running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
