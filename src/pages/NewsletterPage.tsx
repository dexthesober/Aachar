import React, { useEffect, useState } from 'react';
import { CheckCircle2, MailCheck, Settings2, Sparkles, XCircle } from 'lucide-react';
import { siteConfig } from '../config/site';
import { applyDocumentSeo } from '../lib/seo';

interface NewsletterPageProps {
  mode: 'confirm' | 'preferences';
  token?: string;
  onNavigate: (path: string) => void;
}

interface SubscriberPrefs {
  seasonalBatches: boolean;
  recipes: boolean;
  offers: boolean;
}

export const NewsletterPage: React.FC<NewsletterPageProps> = ({
  mode,
  token = '',
  onNavigate,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'pending' | 'confirmed' | 'unsubscribed'>('pending');
  const [prefsPath, setPrefsPath] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [prefs, setPrefs] = useState<SubscriberPrefs>({
    seasonalBatches: true,
    recipes: true,
    offers: true,
  });

  useEffect(() => {
    return applyDocumentSeo({
      title:
        mode === 'confirm'
          ? 'Confirm Newsletter Subscription | Rana Aachar'
          : 'Newsletter Preferences | Rana Aachar',
      description: 'Manage your Rana Aachar seasonal pickle batch & recipe email preferences.',
      canonicalUrl: `${siteConfig.url}/newsletter/${mode}`,
      robots: 'noindex, nofollow',
    });
  }, [mode]);

  useEffect(() => {
    const resolvedToken =
      token || new URLSearchParams(window.location.search).get('token') || '';

    if (!resolvedToken) {
      setError(
        mode === 'confirm'
          ? 'Confirmation token is missing from your email link.'
          : 'Preference management token is missing from your link.'
      );
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError('');

    if (mode === 'confirm') {
      fetch('/api/newsletter/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resolvedToken }),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Could not confirm subscription.');
          return data;
        })
        .then((data) => {
          if (!active) return;
          setEmail(data.email || '');
          setStatus('confirmed');
          if (data.preferences) setPrefs(data.preferences);
          if (data.preferencesPath) setPrefsPath(data.preferencesPath);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(
            err instanceof Error ? err.message : 'Invalid or expired confirmation link.'
          );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      fetch(`/api/newsletter/preferences?token=${encodeURIComponent(resolvedToken)}`)
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Could not load preferences.');
          return data;
        })
        .then((data) => {
          if (!active) return;
          setEmail(data.email || '');
          setStatus(data.status || 'confirmed');
          if (data.preferences) setPrefs(data.preferences);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(
            err instanceof Error ? err.message : 'Invalid or expired preference link.'
          );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [mode, token]);

  const resolvedToken =
    token ||
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('token') || ''
      : '');

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedToken) return;
    setSaving(true);
    setSavedNotice('');
    setError('');
    try {
      const res = await fetch('/api/newsletter/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resolvedToken, preferences: prefs }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not update your preferences.');
        return;
      }
      setStatus(data.status || 'confirmed');
      setSavedNotice('Your kitchen dispatch preferences have been saved.');
    } catch {
      setError('Network error while saving preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnsubscribe = async () => {
    if (!resolvedToken) return;
    setSaving(true);
    setSavedNotice('');
    setError('');
    try {
      const res = await fetch('/api/newsletter/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resolvedToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not unsubscribe right now.');
        return;
      }
      setStatus('unsubscribed');
      setSavedNotice('You have been unsubscribed from all Rana Aachar promotional emails.');
    } catch {
      setError('Network error while updating subscription status.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-[#D8C7FA] bg-white p-6 shadow-xs sm:p-8">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
          Rana Aachar · Kitchen Dispatch
        </p>

        {loading ? (
          <div className="mt-4 space-y-3">
            <div className="h-7 w-2/3 animate-pulse rounded bg-[#F4F1EB]" />
            <div className="h-4 w-full animate-pulse rounded bg-[#F4F1EB]" />
            <div className="h-24 w-full animate-pulse rounded bg-[#F4F1EB]" />
          </div>
        ) : error ? (
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
              <div>
                <h1 className="font-serif text-lg font-bold text-rose-950">
                  Link Invalid or Already Used
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-rose-800">{error}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/blog')}
                className="inline-flex h-11 items-center justify-center rounded-md bg-[#6C42B8] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
              >
                Explore the Pickle Journal
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex h-11 items-center justify-center rounded-md border border-[#D8C7FA] bg-white px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                Return Home
              </button>
            </div>
          </div>
        ) : mode === 'confirm' ? (
          <div className="mt-3 space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#6C42B8]/10 text-[#6C42B8]">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-serif text-2xl font-bold text-[#0B0A0F] sm:text-3xl">
                  Subscription Confirmed
                </h1>
                <p className="mt-1 text-sm text-[#4A435C]">
                  Welcome to our Jaipur kitchen family{email ? `, ${email}` : ''}. You will hear
                  from us first when fresh Ramkela Mango &amp; winter Gajar-Gobhi batches seal in
                  our ceramic barnis.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-4 text-xs text-[#252130]">
              <p className="flex items-center gap-1.5 font-semibold text-[#0B0A0F]">
                <Sparkles className="h-4 w-4 text-[#B896FA]" aria-hidden="true" />
                <span>Subscriber Perks Active</span>
              </p>
              <p className="mt-1 leading-relaxed text-[#4A435C]">
                Zero spam — only fresh seasonal harvest alerts, heirloom recipes, and festival
                gifting invites. You can fine-tune topics or unsubscribe anytime.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {prefsPath && (
                <button
                  type="button"
                  onClick={() => onNavigate(prefsPath)}
                  className="inline-flex h-11 items-center gap-2 rounded-md border border-[#D8C7FA] bg-white px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                >
                  <Settings2 className="h-4 w-4" aria-hidden="true" />
                  <span>Manage Preferences</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('/shop')}
                className="inline-flex h-11 items-center justify-center rounded-md bg-[#6C42B8] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
              >
                Shop Seasonal Pickles
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-5">
            <div>
              <h1 className="font-serif text-2xl font-bold text-[#0B0A0F] sm:text-3xl">
                Email Dispatch Preferences
              </h1>
              <p className="mt-1 text-sm text-[#4A435C]">
                Managing subscription for{' '}
                <span className="font-mono font-semibold text-[#0B0A0F]">{email}</span> (
                <span className="capitalize font-semibold">{status}</span>)
              </p>
            </div>

            {savedNotice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{savedNotice}</span>
              </div>
            )}

            <form onSubmit={handleSavePrefs} className="space-y-3">
              <label className="flex items-start justify-between gap-4 rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-4 cursor-pointer">
                <div>
                  <span className="block text-sm font-semibold text-[#0B0A0F]">
                    Seasonal Batch Harvest Alerts
                  </span>
                  <span className="mt-0.5 block text-xs text-[#4A435C]">
                    First access when summer Ramkela Mango, fresh Haldi, or winter Gajar-Gobhi
                    batches are jarred.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.seasonalBatches}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, seasonalBatches: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 accent-[#6C42B8]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-4 cursor-pointer">
                <div>
                  <span className="block text-sm font-semibold text-[#0B0A0F]">
                    Kitchen Journal &amp; Heirloom Recipes
                  </span>
                  <span className="mt-0.5 block text-xs text-[#4A435C]">
                    Monthly notes on sun-curing ratios, dry-spoon storage, and regional pairings.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.recipes}
                  onChange={(e) => setPrefs((p) => ({ ...p, recipes: e.target.checked }))}
                  className="mt-1 h-4 w-4 accent-[#6C42B8]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-4 cursor-pointer">
                <div>
                  <span className="block text-sm font-semibold text-[#0B0A0F]">
                    Festival Gift Box &amp; Member Offers
                  </span>
                  <span className="mt-0.5 block text-xs text-[#4A435C]">
                    Diwali, Holi, and NRI travel-pack savings codes from Jaipur.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.offers}
                  onChange={(e) => setPrefs((p) => ({ ...p, offers: e.target.checked }))}
                  className="mt-1 h-4 w-4 accent-[#6C42B8]"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center justify-center rounded-md bg-[#0B0A0F] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Preferences'}
                </button>

                {status !== 'unsubscribed' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleUnsubscribe}
                    className="inline-flex h-11 items-center justify-center rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#6C42B8] hover:bg-rose-50 disabled:opacity-60"
                  >
                    Unsubscribe from All Emails
                  </button>
                )}
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default NewsletterPage;
