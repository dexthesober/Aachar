import React, { useState } from 'react';
import { Bell, CheckCircle2, Flame } from 'lucide-react';
import type { VariantDTO } from '../../lib/catalog';
import { formatINR } from '../../lib/pricing';
import { computePer100gPrice } from '../../lib/shop-url';
import { computeDiscountPercent } from '../../lib/search';

interface VariantSelectorProps {
  productId: number;
  variants: VariantDTO[];
  selectedVariant: VariantDTO | undefined;
  gstRate: number;
  onSelect: (variant: VariantDTO) => void;
}

export const VariantSelector: React.FC<VariantSelectorProps> = ({
  productId,
  variants,
  selectedVariant,
  gstRate,
  onSelect,
}) => {
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notifyLoading, setNotifyLoading] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const activeVariants = variants.filter((v) => v.active);
  const isOutOfStock = !selectedVariant || selectedVariant.stock <= 0;
  const isLowStock =
    Boolean(selectedVariant) && selectedVariant!.stock > 0 && selectedVariant!.stock <= 10;
  const discountPct = selectedVariant
    ? computeDiscountPercent(selectedVariant.price, selectedVariant.mrp)
    : 0;
  const per100g = selectedVariant
    ? computePer100gPrice(selectedVariant.price, selectedVariant.weightLabel)
    : null;

  const handleNotifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVariant) return;
    setNotifyLoading(true);
    setNotifyMsg(null);
    try {
      const res = await fetch('/api/notify-stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          variantId: selectedVariant.id,
          email: notifyEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotifyMsg({
          type: 'error',
          text: data.error || 'Could not save your alert email.',
        });
      } else {
        setNotifyMsg({
          type: 'success',
          text: data.message || 'We will email you as soon as this batch is jarred.',
        });
        setNotifyEmail('');
      }
    } catch {
      setNotifyMsg({
        type: 'error',
        text: 'Network error saving restock alert. Please try again.',
      });
    } finally {
      setNotifyLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#0B0A0F]">Select Jar Weight / Pack Size</span>
          {selectedVariant && (
            <span className="font-mono text-[#4A435C] tabular-nums">
              SKU: {selectedVariant.sku} ·{' '}
              {selectedVariant.stock > 0
                ? `${selectedVariant.stock} jars ready`
                : 'Sold out'}
            </span>
          )}
        </div>

        <div
          className="flex flex-wrap gap-2"
          role="radiogroup"
          aria-label="Jar weight options"
        >
          {activeVariants.map((variant) => {
            const active = variant.id === selectedVariant?.id;
            const soldOut = variant.stock <= 0;
            const unit100 = computePer100gPrice(variant.price, variant.weightLabel);

            return (
              <button
                key={variant.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setNotifyMsg(null);
                  onSelect(variant);
                }}
                className={`min-h-[48px] rounded-lg border px-4 py-2 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#0B0A0F] bg-[#0B0A0F] text-[#FAF9F6] shadow-xs'
                    : soldOut
                      ? 'border-dashed border-[#C9B9EE] bg-[#F4F1EB]/60 text-[#6D6482] hover:border-[#0B0A0F]'
                      : 'border-[#D8C7FA] bg-white text-[#0B0A0F] hover:border-[#0B0A0F]'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <span className="text-sm font-semibold">{variant.weightLabel}</span>
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    {formatINR(variant.price)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] opacity-80">
                  {soldOut ? (
                    <span className="font-semibold text-[#6C42B8]">Out of stock</span>
                  ) : unit100 ? (
                    <span className="font-mono tabular-nums">{formatINR(unit100)} / 100g</span>
                  ) : (
                    <span>In stock</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Price & Stock Banner */}
      <div className="glass-surface rounded-xl border border-[#D8C7FA]/80 px-4 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums">
            <span className="font-mono text-3xl font-bold text-[#0B0A0F]">
              {selectedVariant ? formatINR(selectedVariant.price) : '—'}
            </span>
            {selectedVariant && selectedVariant.mrp > selectedVariant.price && (
              <span className="font-mono text-base text-[#6D6482] line-through">
                {formatINR(selectedVariant.mrp)}
              </span>
            )}
            {discountPct > 0 && (
              <span className="rounded bg-[#6C42B8]/15 px-2 py-0.5 font-mono text-xs font-bold text-[#6C42B8]">
                {discountPct}% OFF
              </span>
            )}
          </div>

          {per100g && (
            <span className="font-mono text-xs text-[#4A435C] tabular-nums">
              {formatINR(per100g)} / 100g
            </span>
          )}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#4A435C]">
            Inclusive of {gstRate}% GST · Packed fresh in Jaipur
          </span>
          {isLowStock && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#6C42B8]">
              <Flame className="h-3.5 w-3.5" />
              Only {selectedVariant!.stock} jars left in this batch
            </span>
          )}
        </div>

        {/* Out-of-Stock Notify Me Form */}
        {isOutOfStock && selectedVariant && (
          <div className="mt-3 border-t border-[#D8C7FA]/75 pt-3">
            <p className="flex min-w-0 items-start gap-1.5 text-xs font-semibold text-[#6C42B8]">
              <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1 break-words">
                The {selectedVariant.weightLabel} jar is sun-curing right now. Get notified first:
              </span>
            </p>
            <form onSubmit={handleNotifySubmit} className="mt-2 flex flex-col gap-2 sm:flex-row">
              <label htmlFor="notify-stock-email" className="sr-only">
                Email address for back-in-stock alert
              </label>
              <input
                id="notify-stock-email"
                type="email"
                required
                value={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 flex-1 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs text-[#0B0A0F]"
              />
              <button
                type="submit"
                disabled={notifyLoading}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-50 cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{notifyLoading ? 'Saving...' : 'Notify me'}</span>
              </button>
            </form>
            {notifyMsg && (
              <p
                className={`mt-2 flex items-center gap-1.5 text-xs font-medium ${
                  notifyMsg.type === 'success' ? 'text-[#6C42B8]' : 'text-[#6C42B8]'
                }`}
              >
                {notifyMsg.type === 'success' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                <span>{notifyMsg.text}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
