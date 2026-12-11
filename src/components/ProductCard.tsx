import React, { useState } from 'react';
import { Heart, ShoppingBag } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { getDefaultVariant, type ProductDTO } from '../lib/catalog';
import { formatINR } from '../lib/pricing';
import { t } from '../lib/i18n';
import { useStore } from '../store/useStore';
import { Badge, PriceDisplay, RatingStars, SpiceIndicator } from './ui/index';

interface ProductCardProps {
  product: ProductDTO;
  onNavigate: (path: string) => void;
  showComboSavings?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onNavigate,
  showComboSavings = false,
}) => {
  const { lang, addToCart, wishlistIds, toggleWishlist } = useStore();
  const reduceMotion = useReducedMotion();
  const defaultVariant = getDefaultVariant(product);
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    defaultVariant?.id ?? 0
  );
  const [imgError, setImgError] = useState(false);

  const activeVariants = product.variants.filter((v) => v.active);
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ?? defaultVariant;
  const isWishlisted = wishlistIds.includes(product.id);

  const isOutOfStock = !selectedVariant || selectedVariant.stock <= 0;
  const isLowStock =
    Boolean(selectedVariant) &&
    selectedVariant!.stock > 0 &&
    selectedVariant!.stock <= 10;
  const comboSavings =
    showComboSavings && selectedVariant && selectedVariant.mrp > selectedVariant.price
      ? selectedVariant.mrp - selectedVariant.price
      : 0;

  const primaryImage = product.images[0] || '';
  const secondaryImage = product.images[1] || '';

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedVariant || selectedVariant.stock <= 0) return;
    addToCart({
      productId: product.id,
      variantId: selectedVariant.id,
      name: product.name,
      nameHi: product.nameHi,
      slug: product.slug,
      weightLabel: selectedVariant.weightLabel,
      sku: selectedVariant.sku,
      price: selectedVariant.price,
      mrp: selectedVariant.mrp,
      gstRate: product.gstRate,
      image: primaryImage,
      maxStock: selectedVariant.stock,
    });
  };

  const title = lang === 'hi' ? product.nameHi : product.name;

  // Single concise status tag maximum on card frame (zero badge clutter)
  let statusBadge: React.ReactNode = null;
  if (isOutOfStock) {
    statusBadge = <Badge variant="outline">{t(lang, 'outOfStock')}</Badge>;
  } else if (comboSavings > 0) {
    statusBadge = <Badge variant="chilli">Save {formatINR(comboSavings)}</Badge>;
  } else if (isLowStock) {
    statusBadge = (
      <Badge variant="turmeric">Only {selectedVariant!.stock} left</Badge>
    );
  }

  return (
    <article className="group flex h-full flex-col rounded-lg border border-[#D8C7FA] bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* 4:3 Media Frame with Secondary Hover Swap */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-lg bg-[#F4F1EB]">
        <a
          href={`/product/${product.slug}`}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(`/product/${product.slug}`);
          }}
          className="block h-full w-full"
          aria-label={`View ${product.name}`}
        >
          {!imgError && primaryImage ? (
            <>
              <img
                src={primaryImage}
                alt={product.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className={`h-full w-full object-cover transition-all duration-300 ${
                  secondaryImage
                    ? 'group-hover:opacity-0 group-hover:scale-[1.02]'
                    : 'group-hover:scale-[1.03]'
                }`}
              />
              {secondaryImage && (
                <img
                  src={secondaryImage}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                />
              )}
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4F1EB] to-[#EAE5DC] p-4 text-center">
              <span className="font-serif text-lg font-semibold text-[#0B0A0F]">
                {product.name}
              </span>
              <span className="mt-1 text-xs text-[#4A435C]">{product.categoryName}</span>
            </div>
          )}
        </a>

        {statusBadge && (
          <div className="pointer-events-none absolute left-2.5 top-2.5">
            {statusBadge}
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void toggleWishlist(product.id, selectedVariant?.price);
          }}
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Save ${product.name} to wishlist`
          }
          className="absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-md bg-white/95 text-[#0B0A0F] shadow-xs hover:bg-white transition-colors"
        >
          <motion.span
            key={isWishlisted ? 'wish-on' : 'wish-off'}
            initial={reduceMotion ? false : { scale: 0.72 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 450, damping: 18 }}
            className="inline-flex"
          >
            <Heart
              className={`h-4 w-4 ${
                isWishlisted ? 'fill-[#6C42B8] text-[#6C42B8]' : 'text-[#4A435C]'
              }`}
            />
          </motion.span>
        </button>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#4A435C]">
            <span className="truncate font-medium uppercase tracking-wide text-[11px] text-[#4A435C]">
              {product.categoryName}
            </span>
            <RatingStars rating={product.ratingAvg} size="sm" />
          </div>

          <a
            href={`/product/${product.slug}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/product/${product.slug}`);
            }}
            className="mt-1.5 block font-serif text-base font-semibold leading-snug text-[#0B0A0F] hover:text-[#6C42B8] transition-colors"
          >
            {title}
          </a>

          <div className="mt-1.5">
            <SpiceIndicator level={product.spiceLevel} lang={lang} />
          </div>

          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4A435C]">
            {product.shortDesc}
          </p>
        </div>

        {/* Weight Variants + Price + Add to Bag */}
        <div className="mt-4 space-y-3 border-t border-[#F4F1EB] pt-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={`Select pack weight for ${product.name}`}
          >
            {activeVariants.map((variant) => {
              const active = variant.id === selectedVariant?.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setSelectedVariantId(variant.id)}
                  aria-pressed={active}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#0B0A0F] text-white'
                      : 'bg-[#F4F1EB] text-[#4A435C] hover:bg-[#EAE5DC] hover:text-[#0B0A0F]'
                  }`}
                >
                  {variant.weightLabel}
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              {selectedVariant ? (
                <PriceDisplay
                  price={selectedVariant.price}
                  mrp={selectedVariant.mrp}
                  size="sm"
                />
              ) : (
                <span className="font-mono text-sm text-[#4A435C]">—</span>
              )}
            </div>

            <button
              type="button"
              onClick={handleAdd}
              disabled={isOutOfStock}
              aria-label={`Add ${product.name} ${selectedVariant?.weightLabel ?? ''} to bag`}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-[#0B0A0F]/15 bg-[#D4BFFF] px-3 text-xs font-bold text-[#0B0A0F] hover:bg-[#C2A4FF] transition-colors disabled:border-[#D8C7FA] disabled:bg-[#F4F1EB] disabled:text-[#7E7494] whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{isOutOfStock ? t(lang, 'outOfStock') : t(lang, 'addToBag')}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
