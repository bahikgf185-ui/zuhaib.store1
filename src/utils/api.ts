import type { AdminStatus, Product, ProductInput, UploadedAsset } from '../types.ts';

async function parseResponse<T>(res: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }

  return payload as T;
}

function authHeaders(token: string | null): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchProducts(): Promise<Product[]> {
  const res = await fetch('/api/products', { cache: 'no-store' });
  const data = await parseResponse<{ products: Product[] }>(res);
  return Array.isArray(data.products) ? data.products : [];
}

export async function fetchAdminStatus(token: string | null): Promise<AdminStatus> {
  const res = await fetch('/api/admin/status', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: 'no-store',
  });
  return parseResponse<AdminStatus>(res);
}

export async function setupAdminCode(code: string): Promise<{ token: string; expiresAt: number }> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return parseResponse<{ token: string; expiresAt: number }>(res);
}

export async function loginAdmin(code: string): Promise<{ token: string; expiresAt: number }> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return parseResponse<{ token: string; expiresAt: number }>(res);
}

export async function logoutAdmin(token: string | null): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    headers: authHeaders(token),
  });
}

export async function createProduct(token: string, input: ProductInput): Promise<Product> {
  const res = await fetch('/api/products', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(input),
  });
  const data = await parseResponse<{ product: Product }>(res);
  return data.product;
}

export async function updateProduct(
  token: string,
  id: string,
  input: ProductInput,
): Promise<Product> {
  const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(input),
  });
  const data = await parseResponse<{ product: Product }>(res);
  return data.product;
}

export async function deleteProduct(token: string, id: string): Promise<void> {
  const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseResponse<{ ok: boolean }>(res);
}

export async function fetchUploadedAssets(token: string): Promise<UploadedAsset[]> {
  const res = await fetch('/api/uploads', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  const data = await parseResponse<{ assets: UploadedAsset[] }>(res);
  return Array.isArray(data.assets) ? data.assets : [];
}

export async function uploadImageAsset(token: string, dataUrl: string): Promise<UploadedAsset> {
  const res = await fetch('/api/uploads', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ dataUrl }),
  });
  const data = await parseResponse<{ asset: UploadedAsset }>(res);
  return data.asset;
}

export async function deleteUploadedAsset(token: string, filename: string): Promise<void> {
  const res = await fetch(`/api/uploads/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseResponse<{ ok: boolean }>(res);
}

export async function downloadSourceZip(token: string): Promise<void> {
  const res = await fetch('/api/admin/export-zip', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });

  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data && typeof data.error === 'string') message = data.error;
    } catch {
      // Keep fallback message
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'premium-pro-app-store.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
