import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { CheckCircle2, KeyRound, Mail, UserPlus } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { useStore } from '../store/useStore';

interface AuthPageProps {
  onNavigate: (path: string) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onNavigate }) => {
  const { setAuth, mergeGuestSessionOnLogin, pushToast } = useStore();
  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>('login');
  const [loading, setLoading] = useState(false);

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [verifyTokenPreview, setVerifyTokenPreview] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        pushToast('Google account sync failed.', 'error');
        return;
      }
      setAuth(data.user, idToken);
      await mergeGuestSessionOnLogin(idToken, data.user.id);
      pushToast(`Namaste ${data.user.name}! Signed in with Google.`, 'success');
      onNavigate(data.user.role === 'super_admin' || data.user.role === 'staff' ? '/admin' : '/account');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or blocked.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Invalid credentials.', 'error');
        return;
      }
      setAuth(data.user, data.token);
      await mergeGuestSessionOnLogin(data.token, data.user.id);
      pushToast(`Welcome back, ${data.user.name}`, 'success');
      onNavigate(data.user.role === 'super_admin' || data.user.role === 'staff' ? '/admin' : '/account');
    } catch {
      pushToast('Unable to sign in right now.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Registration failed.', 'error');
        return;
      }
      setAuth(data.user, data.token);
      await mergeGuestSessionOnLogin(data.token, data.user.id);
      if (data.verificationPreviewToken) {
        setVerifyTokenPreview(data.verificationPreviewToken);
      }
      pushToast('Account created! Click verify below to confirm your email.', 'success');
    } catch {
      pushToast('Unable to register right now.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async () => {
    if (!verifyTokenPreview) return;
    const res = await fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: verifyTokenPreview }),
    });
    if (res.ok) {
      const current = useStore.getState().user;
      if (current) {
        setAuth({ ...current, emailVerified: true }, useStore.getState().sessionToken);
      }
      setVerifyTokenPreview('');
      pushToast('Email verified! Redirecting to your account.', 'success');
      onNavigate('/account');
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (resetStage === 'request') {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        pushToast(data.message || 'Check your email for the reset code.', 'info');
        setResetStage('confirm');
      } else {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: resetToken, newPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          pushToast(data.error || 'Reset failed.', 'error');
          return;
        }
        pushToast('Password updated! Please sign in.', 'success');
        setResetStage('request');
        setTab('login');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-[#D8C7FA] bg-white p-6 shadow-sm sm:p-8 space-y-6">
        <div className="text-center">
          <p className="font-mono text-xs text-[#6C42B8] uppercase">Rana Aachar Pantry Account</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-[#0B0A0F]">
            {tab === 'login'
              ? 'Welcome Back'
              : tab === 'register'
              ? 'Create Your Account'
              : 'Reset Password'}
          </h1>
        </div>

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-[#0B0A0F] bg-[#FAF9F6] text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] transition-colors"
        >
          <span>Continue with Google</span>
        </button>

        <div className="relative flex items-center justify-center text-xs text-[#6D6482]">
          <span className="border-t border-[#D8C7FA] w-full" />
          <span className="bg-white px-3 whitespace-nowrap">or use email &amp; password</span>
          <span className="border-t border-[#D8C7FA] w-full" />
        </div>

        {/* Tabs */}
        <div className="glass-tablist grid grid-cols-3 gap-1 rounded-xl border border-[#D8C7FA]/70 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('login')}
            className={`rounded-lg py-2 transition-all cursor-pointer ${
              tab === 'login'
                ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setTab('register')}
            className={`rounded-lg py-2 transition-all cursor-pointer ${
              tab === 'register'
                ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => setTab('forgot')}
            className={`rounded-lg py-2 transition-all cursor-pointer ${
              tab === 'forgot'
                ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
            }`}
          >
            Forgot
          </button>
        </div>

        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="login-pass" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                Password
              </label>
              <input
                id="login-pass"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
            >
              <Mail className="h-4 w-4" />
              <span>{loading ? 'Signing In...' : 'Sign In'}</span>
            </button>
          </form>
        )}

        {tab === 'register' && (
          <div className="space-y-4">
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                  Mobile Number (optional)
                </label>
                <input
                  id="reg-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98290 44112"
                  className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="reg-pass" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                  Password (min 6 characters)
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
              >
                <UserPlus className="h-4 w-4" />
                <span>{loading ? 'Creating...' : 'Create Account'}</span>
              </button>
            </form>

            {verifyTokenPreview && (
              <div className="rounded-lg border border-[#6C42B8]/30 bg-[#6C42B8]/10 p-4 text-xs space-y-2">
                <p className="font-semibold text-[#0B0A0F]">Verify Your Email Address</p>
                <p className="text-[#4A435C]">
                  Confirmation token issued. Verify now to unlock verified buyer badges.
                </p>
                <button
                  type="button"
                  onClick={handleVerifyEmail}
                  className="inline-flex items-center gap-1.5 rounded bg-[#6C42B8] px-3 py-1.5 font-semibold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Verify Email Now</span>
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            {resetStage === 'request' ? (
              <>
                <div>
                  <label htmlFor="forgot-email" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    Registered Email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#0B0A0F] text-sm font-semibold text-[#FAF9F6]"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Send Reset Code</span>
                </button>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="reset-code" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    Reset Code
                  </label>
                  <input
                    id="reset-code"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reset-newpass" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    New Password
                  </label>
                  <input
                    id="reset-newpass"
                    type="password"
                    minLength={6}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="h-11 w-full rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6]"
                >
                  Update Password
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
