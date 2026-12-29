export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  imageUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  name: string;
  description: string;
  price: number | string;
  currency?: string;
  category?: string;
  imageUrl: string;
}

export interface UploadedAsset {
  filename: string;
  url: string;
  size: number;
  mimeType: string;
  createdAt: string;
  usedByCount: number;
}

export interface AdminStatus {
  configured: boolean;
  setupRequired: boolean;
  authenticated: boolean;
  envConfigured: boolean;
}

export interface StoreStats {
  totalProducts: number;
  totalCategories: number;
  averagePrice: number;
  totalAssets: number;
}

export type SortOption = 'newest' | 'price-asc' | 'price-desc' | 'name-asc';
