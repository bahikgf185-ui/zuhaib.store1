import { useState } from 'react';
import { Layers, MessageCircle } from 'lucide-react';
import type { Product } from '../types.ts';
import { buildWhatsAppUrl, formatPrice, isSafeImageUrl } from '../utils/store.ts';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const [imageError, setImageError] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const safeSrc = isSafeImageUrl(product.imageUrl) ? product.imageUrl : '';
  const whatsappUrl = buildWhatsAppUrl(product);
  const formattedPrice = formatPrice(product.price, product.currency);

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 9,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  return (
    <article
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: tilt.active
          ? `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-3px)`
          : 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px)',
        transition: tilt.active
          ? 'transform 90ms ease-out, box-shadow 180ms ease-out'
          : 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 260ms ease-out',
      }}
      className="glass-panel glass-panel-hover group relative flex h-full flex-col overflow-hidden rounded-2xl p-4"
    >
      {/* Dynamic specular sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(360px circle at ${tilt.gx}% ${tilt.gy}%, rgba(56, 189, 248, 0.14), transparent 60%)`,
        }}
      />

      {/* Image trigger */}
      <button
        type="button"
        onClick={() => onSelect(product)}
        aria-label={`View details for ${product.name}`}
        className="relative mb-4 block aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl border border-white/[0.06] bg-[#0b0e17] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        {safeSrc && !imageError ? (
          <img
            src={safeSrc}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-900 via-[#0d1424] to-slate-950 p-4 text-center">
            <Layers className="h-7 w-7 text-sky-400/60" />
            <span className="max-w-[85%] truncate text-xs font-medium text-slate-400">
              {product.name}
            </span>
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05060a]/50 via-transparent to-transparent"
        />
      </button>

      {/* Clean unboxed metadata */}
      <div className="relative flex flex-1 flex-col">
        <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-400">
          <span className="truncate">{product.category || 'Software'}</span>
          <span aria-hidden="true">·</span>
          <span>{product.currency}</span>
        </div>

        <div className="mb-2 flex items-baseline justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="font-display cursor-pointer truncate text-left text-lg font-semibold text-white transition-colors hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {product.name}
          </button>
          <span className="font-display shrink-0 text-lg font-bold tabular-nums text-sky-300">
            {formattedPrice}
          </span>
        </div>

        <p className="mb-5 line-clamp-2 flex-1 text-sm leading-relaxed text-slate-400">
          {product.description || 'Professional software license with direct support.'}
        </p>

        {/* Automatic WhatsApp Buy Now button */}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Buy ${product.name} for ${formattedPrice} on WhatsApp`}
          className="whatsapp-cta flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">Buy on WhatsApp</span>
        </a>
      </div>
    </article>
  );
}
