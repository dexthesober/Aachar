import React, { useState } from 'react';
import { Cookie, SlidersHorizontal } from 'lucide-react';
import { useHasHydrated } from '../../hooks/useHasHydrated';
import { useStore } from '../../store/useStore';
import { Modal } from '../ui';

interface CookieConsentBannerProps {
  onNavigate: (path: string) => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({ onNavigate }) => {
  const hydrated = useHasHydrated();
  const { cookieAccepted, cookieConsent, acceptCookies, setCookieConsent } = useStore();
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(true);
  const [marketingEnabled, setMarketingEnabled] = useState(false);

  if (!hydrated) return null;

  const isUnset = cookieConsent.status === 'unset' && !cookieAccepted;
  if (!isUnset && !customizeOpen) return null;

  const handleEssentialOnly = () => {
    setCookieConsent({
      status: 'essential',
      analytics: false,
      marketing: false,
    });
    setCustomizeOpen(false);
  };

  const handleSaveCustom = () => {
    setCookieConsent({
      status: 'custom',
      analytics: analyticsEnabled,
      marketing: marketingEnabled,
    });
    setCustomizeOpen(false);
  };

  return (
    <>
      {isUnset && (
        <aside
          aria-label="Cookie preferences"
          style={{ bottom: 'calc(var(--mobile-bottom-nav-h, 0px) + 0.5rem)' }}
          className="fixed inset-x-3 z-40 rounded-xl border border-[#272335] bg-[#0B0A0F]/95 p-3 text-[#FAF9F6] shadow-2xl backdrop-blur-md sm:inset-x-auto sm:left-4 sm:bottom-4 sm:max-w-md sm:p-4"
        >
          <div className="flex flex-col gap-2.5">
            <div className="flex items-start gap-2 text-xs text-[#C9B9EE]">
              <Cookie className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B896FA]" aria-hidden="true" />
              <p className="leading-snug">
                We use essential storage for your pickle bag &amp; optional analytics.{' '}
                <a
                  href="/policies/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/policies/privacy');
                  }}
                  className="underline hover:text-white"
                >
                  Privacy
                </a>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setCustomizeOpen(true)}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#4A435C] px-2.5 text-[11px] font-medium text-[#C9B9EE] hover:border-[#C9B9EE] hover:text-white"
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>Customize</span>
              </button>
              <button
                type="button"
                onClick={handleEssentialOnly}
                className="inline-flex h-7 items-center rounded border border-[#4A435C] px-2.5 text-[11px] font-medium text-[#FAF9F6] hover:bg-[#201C2B]"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() => {
                  acceptCookies();
                  setCustomizeOpen(false);
                }}
                className="inline-flex h-7 items-center rounded bg-[#B896FA] px-3 text-[11px] font-semibold text-[#0B0A0F] hover:bg-[#A67DF7]"
              >
                Accept All
              </button>
            </div>
          </div>
        </aside>
      )}

      <Modal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Customize Cookie Preferences"
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-lg border border-[#D8C7FA] bg-white p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#0B0A0F]">Essential Pantry Storage</span>
              <span className="font-mono text-xs font-semibold text-[#6C42B8]">Always Active</span>
            </div>
            <p className="mt-1 text-xs text-[#4A435C]">
              Keeps your cart jars, wishlist, coupon code, and EN/हिन्दी preference intact.
            </p>
          </div>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-[#D8C7FA] bg-white p-3.5 cursor-pointer">
            <div>
              <span className="block font-semibold text-[#0B0A0F]">Storefront Analytics (GA4)</span>
              <span className="mt-1 block text-xs text-[#4A435C]">
                Helps us see which seasonal mango & winter recipes customers search most.
              </span>
            </div>
            <input
              type="checkbox"
              checked={analyticsEnabled}
              onChange={(e) => setAnalyticsEnabled(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#6C42B8]"
            />
          </label>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-[#D8C7FA] bg-white p-3.5 cursor-pointer">
            <div>
              <span className="block font-semibold text-[#0B0A0F]">Festival Offer Pixels</span>
              <span className="mt-1 block text-xs text-[#4A435C]">
                Measures Diwali gift hamper & fresh harvest announcements responsibly.
              </span>
            </div>
            <input
              type="checkbox"
              checked={marketingEnabled}
              onChange={(e) => setMarketingEnabled(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#6C42B8]"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleEssentialOnly}
              className="h-9 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={handleSaveCustom}
              className="h-9 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
            >
              Save Preferences
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
