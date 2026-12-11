import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Smartphone } from 'lucide-react';
import { validateCallbackUrl } from '../lib/auth/redirect';
import { useStore } from '../store/useStore';
import { AuthCard } from '../components/auth/AuthCard';
import { OTPInput } from '../components/auth/OTPInput';

interface VerifyPhonePageProps {
  callbackUrl?: string | null;
  onNavigate: (path: string) => void;
}

export const VerifyPhonePage: React.FC<VerifyPhonePageProps> = ({
  callbackUrl,
  onNavigate,
}) => {
  const { user, sessionToken, setAuth, mergeGuestSessionOnLogin, pushToast } = useStore();
  const [phone, setPhone] = useState(user?.phone || '');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devPreviewOtp, setDevPreviewOtp] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const safeRedirect = validateCallbackUrl(callbackUrl, '/account');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/phone/send-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken && sessionToken !== 'cookie-session'
            ? { Authorization: `Bearer ${sessionToken}` }
            : {}),
        },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.retryAfterSeconds) setCooldown(data.retryAfterSeconds);
        setErrorMsg(data.error || 'Could not send OTP.');
        return;
      }
      setStep('otp');
      setCooldown(data.cooldownSeconds ?? 30);
      if (data.devPreviewOtp) {
        setDevPreviewOtp(data.devPreviewOtp);
      }
      pushToast(`6-digit OTP dispatched to +91 ${data.phone}.`, 'info');
    } catch {
      setErrorMsg('Network error while requesting OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!/^\d{6}$/.test(otp)) {
      setErrorMsg('Please enter all 6 digits of your OTP.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/phone/verify-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken && sessionToken !== 'cookie-session'
            ? { Authorization: `Bearer ${sessionToken}` }
            : {}),
        },
        body: JSON.stringify({ phone, otp }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'OTP verification failed.');
        return;
      }
      setAuth(data.user, data.token);
      await mergeGuestSessionOnLogin(data.token, data.user.id);
      pushToast('Mobile number verified!', 'success');
      onNavigate(safeRedirect);
    } catch {
      setErrorMsg('Network error verifying OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      eyebrow="Phone OTP Verification"
      title={user ? 'Verify Your Mobile Number' : 'Sign In via Mobile OTP'}
      subtitle="Enter your 10-digit Indian mobile number for instant WhatsApp & SMS order updates."
      errorSummary={errorMsg}
    >
      {step === 'phone' ? (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <div>
            <label htmlFor="otp-phone" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
              Indian Mobile Number (+91)
            </label>
            <div className="flex">
              <span className="inline-flex h-11 items-center rounded-l-md border border-r-0 border-[#D8C7FA] bg-[#F4F1EB] px-3 font-mono text-xs font-semibold text-[#4A435C]">
                +91
              </span>
              <input
                id="otp-phone"
                type="tel"
                inputMode="numeric"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9829055441"
                className="h-11 w-full rounded-r-md border border-[#D8C7FA] px-3.5 font-mono text-sm focus:border-[#6C42B8] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? 'Sending OTP...' : 'Send 6-Digit OTP'}</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-5">
          <div className="flex items-center justify-between text-xs text-[#4A435C]">
            <span>
              Sent to <strong className="font-mono text-[#0B0A0F]">+91 {phone}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setStep('phone');
                setOtp('');
              }}
              className="font-semibold text-[#6C42B8] underline"
            >
              Change number
            </button>
          </div>

          {devPreviewOtp && (
            <div className="rounded-lg border border-[#B896FA]/40 bg-[#B896FA]/10 px-3.5 py-2.5 text-xs text-[#4C2889]">
              Dev SMS Stub Code: <strong className="font-mono text-sm">{devPreviewOtp}</strong>
            </div>
          )}

          <OTPInput value={otp} onChange={setOtp} disabled={loading} />

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-white hover:bg-[#55309A] disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? 'Verifying...' : 'Verify & Continue'}</span>
          </button>

          <div className="flex items-center justify-between text-xs text-[#4A435C]">
            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={() => void handleSendOtp()}
              className="font-semibold text-[#6C42B8] disabled:text-[#6D6482]"
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="inline-flex items-center gap-1 font-semibold text-[#0B0A0F] hover:underline"
            >
              <span>Use email login</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </form>
      )}
    </AuthCard>
  );
};
