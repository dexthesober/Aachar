export type WebVitalName = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';

export interface WebVitalMetric {
  name: WebVitalName;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
}

function getRating(name: WebVitalName, value: number): WebVitalMetric['rating'] {
  switch (name) {
    case 'LCP':
      return value <= 2500 ? 'good' : value <= 4000 ? 'needs-improvement' : 'poor';
    case 'INP':
      return value <= 200 ? 'good' : value <= 500 ? 'needs-improvement' : 'poor';
    case 'CLS':
      return value <= 0.1 ? 'good' : value <= 0.25 ? 'needs-improvement' : 'poor';
    case 'FCP':
      return value <= 1800 ? 'good' : value <= 3000 ? 'needs-improvement' : 'poor';
    case 'TTFB':
      return value <= 800 ? 'good' : value <= 1800 ? 'needs-improvement' : 'poor';
  }
}

function hasAnalyticsConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem('rana-aachar-storage');
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { state?: { cookieConsent?: { analytics?: boolean } } };
    return Boolean(parsed?.state?.cookieConsent?.analytics);
  } catch {
    return false;
  }
}

function emitVital(name: WebVitalName, rawValue: number): void {
  const value = name === 'CLS' ? Number(rawValue.toFixed(4)) : Math.round(rawValue);
  const rating = getRating(name, value);
  if (!hasAnalyticsConsent()) return;
  const win = window as unknown as { gtag?: (...args: unknown[]) => void };
  if (typeof win.gtag === 'function') {
    win.gtag('event', 'web_vital', {
      metric_name: name,
      metric_value: value,
      metric_rating: rating,
      non_interaction: true,
    });
  }
}

let initialized = false;

/**
 * Lightweight zero-dependency Core Web Vitals reporter built on native PerformanceObserver.
 * Emits metrics to GA4 only when cookie analytics consent is granted (no PII).
 */
export function initWebVitals(): void {
  if (initialized || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    return;
  }
  initialized = true;

  try {
    const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (navEntries.length > 0 && navEntries[0].responseStart > 0) {
      emitVital('TTFB', navEntries[0].responseStart);
    }
  } catch {
    // Unsupported browser navigation timing
  }

  try {
    const paintObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === 'first-contentful-paint') {
          emitVital('FCP', entry.startTime);
          paintObs.disconnect();
        }
      }
    });
    paintObs.observe({ type: 'paint', buffered: true });
  } catch {
    // Unsupported paint observer
  }

  let latestLcp = 0;
  try {
    const lcpObs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) latestLcp = last.startTime;
    });
    lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {
    // Unsupported LCP observer
  }

  let clsTotal = 0;
  try {
    const clsObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<
        PerformanceEntry & { hadRecentInput?: boolean; value?: number }
      >) {
        if (!entry.hadRecentInput && typeof entry.value === 'number') {
          clsTotal += entry.value;
        }
      }
    });
    clsObs.observe({ type: 'layout-shift', buffered: true });
  } catch {
    // Unsupported CLS observer
  }

  let maxInp = 0;
  try {
    const inpObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<
        PerformanceEntry & { interactionId?: number }
      >) {
        if (entry.interactionId && entry.duration > maxInp) {
          maxInp = entry.duration;
        }
      }
    });
    inpObs.observe({ type: 'event', buffered: true });
  } catch {
    // Unsupported event timing observer
  }

  let flushed = false;
  const flush = () => {
    if (flushed) return;
    flushed = true;
    if (latestLcp > 0) emitVital('LCP', latestLcp);
    emitVital('CLS', clsTotal);
    if (maxInp > 0) emitVital('INP', maxInp);
  };

  window.addEventListener('pagehide', flush, { once: true });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'hidden') flush();
    },
    { once: true }
  );
}
