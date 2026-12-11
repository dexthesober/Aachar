import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, MapPin, Truck, XCircle } from 'lucide-react';
import { formatINR } from '../lib/pricing';
import { formatEstimatedDeliveryDate } from '../lib/shop-url';

export interface PincodeResult {
  pincode: string;
  city: string;
  state: string;
  deliveryDays: number;
  estimatedDeliveryDate?: string;
  serviceable: boolean;
  codAvailable: boolean;
  standardRate: number;
  expressRate: number;
  freeShippingThreshold?: number;
}

interface PincodeCheckerProps {
  onAutofill?: (result: PincodeResult) => void;
}

const PINCODE_STORAGE_KEY = 'rana-aachar-last-pincode';

export const PincodeChecker: React.FC<PincodeCheckerProps> = ({ onAutofill }) => {
  const [pincode, setPincode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PincodeResult | null>(null);
  const [error, setError] = useState('');

  const runCheck = useCallback(
    async (rawCode: string, persist = true) => {
      const cleaned = rawCode.replace(/\D/g, '');
      if (!/^[1-9]\d{5}$/.test(cleaned)) {
        setError('Enter a valid 6-digit Indian pincode.');
        setResult(null);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/pincode/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pincode: cleaned }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Unable to verify pincode.');
          setResult(null);
          return;
        }
        setResult(data);
        if (persist) {
          try {
            window.localStorage.setItem(PINCODE_STORAGE_KEY, cleaned);
          } catch {
            // Non-blocking
          }
        }
        onAutofill?.(data);
      } catch {
        setError('Network error checking delivery availability.');
      } finally {
        setLoading(false);
      }
    },
    [onAutofill]
  );

  // Restore last checked pincode automatically
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PINCODE_STORAGE_KEY);
      if (saved && /^[1-9]\d{5}$/.test(saved)) {
        setPincode(saved);
        void runCheck(saved, false);
      }
    } catch {
      // Ignore storage failures
    }
  }, [runCheck]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runCheck(pincode, true);
  };

  const etaDate =
    result?.estimatedDeliveryDate ||
    (result ? formatEstimatedDeliveryDate(result.deliveryDays) : '');

  return (
    <div className="rounded-lg border border-[#D8C7FA] bg-[#F4F1EB]/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0B0A0F]">
          <MapPin className="h-4 w-4 text-[#6C42B8]" />
          <span>Check Delivery Date &amp; COD Availability</span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#4A435C]">
          Pan-India Dispatch
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-2.5 flex gap-2">
        <label htmlFor="pincode-check-input" className="sr-only">
          6-digit delivery pincode
        </label>
        <input
          id="pincode-check-input"
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
          placeholder="Enter 6-digit pincode (e.g. 302001)"
          className="h-10 flex-1 rounded-md border border-[#D8C7FA] bg-white px-3 font-mono text-xs tabular-nums text-[#0B0A0F]"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-10 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-60 whitespace-nowrap cursor-pointer"
        >
          {loading ? 'Checking...' : 'Check'}
        </button>
      </form>

      {error && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-[#6C42B8]">
          <XCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {result && (
        <div className="mt-3 space-y-1.5 rounded-md border border-[#D8C7FA] bg-white p-3 text-xs text-[#0B0A0F]">
          {result.serviceable ? (
            <>
              <p className="flex items-center gap-1.5 font-semibold text-[#6C42B8]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Delivers to {result.city}, {result.state} ({result.pincode})
                </span>
              </p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#0B0A0F]">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Calendar className="h-3.5 w-3.5 text-[#B896FA]" />
                  Estimated delivery by <strong>{etaDate}</strong> ({result.deliveryDays}–
                  {result.deliveryDays + 1} business days)
                </span>
              </p>
              <p className="flex items-center gap-1.5 text-[#4A435C] tabular-nums">
                <Truck className="h-3.5 w-3.5 shrink-0 text-[#4A435C]" />
                <span>
                  Standard {formatINR(result.standardRate)} (Free above{' '}
                  {formatINR(result.freeShippingThreshold ?? 699)}) · Express{' '}
                  {formatINR(result.expressRate)} ·{' '}
                  <strong className="text-[#0B0A0F]">
                    {result.codAvailable ? 'COD Available' : 'Prepaid Only'}
                  </strong>
                </span>
              </p>
            </>
          ) : (
            <p className="flex items-start gap-1.5 text-[#6C42B8]">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Standard glass-jar courier is currently unavailable for {result.city} (
                {result.pincode}). Please contact our Jaipur dispatch desk on WhatsApp for custom
                tin-packed air shipping.
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};
