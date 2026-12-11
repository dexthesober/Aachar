import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MailCheck, RefreshCw, XCircle } from 'lucide-react';
import { validateCallbackUrl } from '../lib/auth/redirect';
import { useStore } from '../store/useStore';
import { AuthCard } from '../components/auth/AuthCard';

interface VerifyEmailPageProps {
  token?: string;
  previewToken?: string;
  callbackUrl?: string | null;
  onNavigate: (path: string) => void;
}

export const VerifyEmailPage: React.FC<VerifyEmailPageProps> = ({
  token = '',
  previewToken,
  callbackUrl,
  onNavigate,
}) => {
  const { user, sessionToken, setAuth, pushToast } = useStore();
  const [status, setStatus] = useState<'idle' | 'verifying' | 'verified' | 'error'>(
    token ? 'verifying' : user?.emailVerified ? 'verified' : 'idle'
  );
  const [message, setMessage] = useState('');
  const [resendEmail, setResendEmail] = useState(user?.email || '');
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const safeRedirect = validateCallbackUrl(callbackUrl, '/account');

  useEffect(() => {
    if (!token) return;
    let active = true;
    setStatus('verifying');

    fetch('/api/auth/verify-email', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setStatus('error');
          setMessage(data.error || 'Verification link is invalid or expired.');
          return;
        }
        setStatus('verified');
        setMessage(
          data.type === 'email_change'
            ? 'Your new email address has been confirmed and updated.'
            : 'Your email address is verified!'
        );
        if (data.user && user) {
          setAuth(data.user, sessionToken || 'cookie-session');
        }
        pushToast('Email verified successfully!', 'success');
      })
      .catch(() => {
        if (!active) return;
        setStatus('error');
        setMessage('Could not verify your email right now.');
      });

    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldown > 0) return;
    setResending(true);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken && sessionToken !== 'cookie-session'
            ? { Authorization: `Bearer ${sessionToken}` }
            : {}),
        },
        body: JSON.stringify({ email: resendEmail || user?.email }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.retryAfterSeconds) setCooldown(data.retryAfterSeconds);
        pushToast(data.error || 'Unable to resend verification link.', 'error');
        return;
      }
      setCooldown(data.cooldownSeconds ?? 60);
      pushToast(data.message || 'Verification link sent!', 'success');
    } catch {
      pushToast('Network error while resending email.', 'error');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthCard
      eyebrow="Email Verification"
      title={
        status === 'verified'
          ? 'Email Verified'
          : status === 'error'
          ? 'Verification Link Expired'
          : 'Verify Your Email Address'
      }
      subtitle="Verified accounts receive GST tax invoices, courier tracking, and verified buyer review badges."
    >
      {status === 'verifying' && (
        <div className="flex items-center gap-3 rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-5 text-sm text-[#0B0A0F]">
          <Loader2 className="h-5 w-5 animate-spin text-[#6C42B8]" />
          <span>Validating your verification link...</span>
        </div>
      )}

      {status === 'verified' && (
        <div className="rounded-xl border border-[#6C42B8]/35 bg-[#6C42B8]/10 p-5 space-y-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#3B1F73]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <span>{message || 'Your email address is verified.'}</span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate(user ? safeRedirect : '/login')}
              className="h-10 rounded-md bg-[#6C42B8] px-5 text-xs font-semibold text-white hover:bg-[#55309A]"
            >
              {user ? 'Continue to Account' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="h-10 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F]"
            >
              Browse Pickles
            </button>
          </div>
        </div>
      )}

      {(status === 'error' || status === 'idle') && (
        <div className="space-y-4">
          {status === 'idle' && previewToken && (
            <div className="rounded-xl border border-[#6C42B8]/35 bg-[#6C42B8]/10 p-5 space-y-3 text-sm text-[#0B0A0F]">
              <div className="flex items-center gap-2 font-semibold text-[#3B1F73]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span>Your Rana Aachar account is ready!</span>
              </div>
              <p className="text-xs leading-relaxed text-[#252130]">
                Confirm your email address now so you receive GST tax invoices and batch alerts.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      `/verify-email/${encodeURIComponent(
                        previewToken
                      )}?callbackUrl=${encodeURIComponent(safeRedirect)}`
                    )
                  }
                  className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-white hover:bg-[#55309A]"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Verify Email Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(safeRedirect)}
                  className="h-10 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                >
                  Continue to Account
                </button>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#6C42B8]/35 bg-[#6C42B8]/10 p-4 text-xs text-[#4C2889]">
              <XCircle className="h-4.5 w-4.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{message}</span>
            </div>
          )}

          <form onSubmit={handleResend} className="space-y-3 rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B0A0F]">
              <MailCheck className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
              <span>Resend Verification Email</span>
            </div>
            {!user && (
              <input
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="Enter your registered email"
                className="h-11 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-sm"
              />
            )}
            <button
              type="submit"
              disabled={resending || cooldown > 0}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              <span>
                {cooldown > 0
                  ? `Resend available in ${cooldown}s`
                  : resending
                  ? 'Sending...'
                  : 'Send Fresh Verification Link'}
              </span>
            </button>
          </form>
        </div>
      )}
    </AuthCard>
  );
};
