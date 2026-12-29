import { useEffect, useState } from 'react';
import { Layers, MessageCircle, X } from 'lucide-react';
import type { Product } from '../types.ts';
import { buildWhatsAppUrl, formatPrice, isSafeImageUrl } from '../utils/store.ts';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
}

export function ProductModal({ product, onClose }: ProductModalProps) {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const safeSrc = isSafeImageUrl(product.imageUrl) ? product.imageUrl : '';
  const formattedPrice = formatPrice(product.price, product.currency);
  const whatsappUrl = buildWhatsAppUrl(product);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      <button
        type="button"
        aria-label="Close product details"
        onClick={onClose}
        className="fixed inset-0 cursor-pointer bg-[#020307]/80 backdrop-blur-md"
      />

      <div className="glass-panel modal-enter relative z-10 grid w-full max-w-3xl overflow-hidden rounded-2xl md:grid-cols-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 z-20 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-[#05060a]/75 text-slate-200 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative aspect-[4/3] w-full bg-[#090d16] md:aspect-auto md:min-h-[360px]">
          {safeSrc && !imageError ? (
            <img
              src={safeSrc}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full min-h-[260px] w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-900 via-[#0e1526] to-slate-950 p-6 text-center">
              <Layers className="h-10 w-10 text-sky-400/60" />
              <span className="text-sm font-medium text-slate-400">{product.name}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col p-6 sm:p-8">
          <div className="mb-2 flex items-center gap-2 text-xs text-slate-400">
            <span>{product.category || 'Software'}</span>
            <span aria-hidden="true">·</span>
            <span>{product.currency}</span>
          </div>

          <h2
            id="product-modal-title"
            className="font-display mb-3 text-2xl font-bold tracking-tight text-white"
          >
            {product.name}
          </h2>

          <div className="font-display mb-5 text-3xl font-bold tabular-nums text-sky-300">
            {formattedPrice}
          </div>

          <p className="mb-8 flex-1 whitespace-pre-line text-sm leading-relaxed text-slate-300">
            {product.description || 'Professional software license with instant WhatsApp coordination and support.'}
          </p>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="whatsapp-cta flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span>Buy on WhatsApp</span>
          </a>

          <p className="mt-3 text-center text-xs text-slate-400">
            Opens WhatsApp directly with this product name and price pre-filled.
          </p>
        </div>
      </div>
    </div>
  );
}
