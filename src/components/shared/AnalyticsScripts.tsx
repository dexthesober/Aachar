import React, { useEffect } from 'react';
import { siteConfig } from '../../config/site';
import { useHasHydrated } from '../../hooks/useHasHydrated';
import { useStore } from '../../store/useStore';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

/**
 * Loads GA4 & Meta Pixel scripts ONLY after explicit cookie consent has been given.
 * Safely skips external network script injection when env measurement IDs are empty.
 */
export const AnalyticsScripts: React.FC = () => {
  const hydrated = useHasHydrated();
  const { cookieConsent } = useStore();

  useEffect(() => {
    if (!hydrated) return;

    const gaId = siteConfig.analytics.gaMeasurementId;
    if (cookieConsent.analytics && gaId && !document.getElementById('rana-ga4-script')) {
      const script = document.createElement('script');
      script.id = 'rana-ga4-script';
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      document.head.appendChild(script);

      window.dataLayer = window.dataLayer || [];
      window.gtag = (...args: unknown[]) => {
        window.dataLayer?.push(args);
      };
      window.gtag('js', new Date());
      window.gtag('config', gaId, { anonymize_ip: true });
    }

    const pixelId = siteConfig.analytics.metaPixelId;
    if (cookieConsent.marketing && pixelId && !document.getElementById('rana-meta-pixel-script')) {
      const script = document.createElement('script');
      script.id = 'rana-meta-pixel-script';
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);

      if (!window.fbq) {
        const fbqFn = (...args: unknown[]) => {
          (fbqFn as unknown as { queue: unknown[][] }).queue.push(args);
        };
        (fbqFn as unknown as { queue: unknown[][] }).queue = [];
        window.fbq = fbqFn;
      }
      window.fbq('init', pixelId);
      window.fbq('track', 'PageView');
    }
  }, [hydrated, cookieConsent.analytics, cookieConsent.marketing]);

  return null;
};
