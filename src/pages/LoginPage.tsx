import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, Mail, Smartphone } from 'lucide-react';
import type { z } from 'zod';
import { auth, googleAuthProvider } from '../lib/firebase';
import { validateCallbackUrl } from '../lib/auth/redirect';
import { loginSchema } from '../lib/validations/auth';
import { useStore } from '../store/useStore';
import { AuthCard } from '../components/auth/AuthCard';
import { PasswordInput } from '../components/auth/PasswordInput';

type LoginInputValues = z.input<typeof loginSchema>;
type LoginParsedValues = z.output<typeof loginSchema>;

interface LoginPageProps {
  callbackUrl?: string | null;
  onNavigate: (path: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ callbackUrl, onNavigate }) => {
  const { setAuth, mergeGuestSessionOnLogin, pushToast } = useStore();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const safeRedirect = validateCallbackUrl(callbackUrl, '/account');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInputValues, unknown, LoginParsedValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: false,
    },
  });

  const handleAfterLogin = async (userObj: { id: number; name: string; role: string }, token: string) => {
    setAuth(userObj as any, token);
    await mergeGuestSessionOnLogin(token, userObj.id);
    pushToast(`Namaste ${userObj.name}! Welcome back.`, 'success');
    if (
      !callbackUrl &&
      (userObj.role === 'super_admin' || userObj.role === 'staff')
    ) {
      onNavigate('/admin');
    } else {
      onNavigate(safeRedirect);
    }
  };

  const onSubmit = async (values: LoginParsedValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || 'Invalid email or password.');
        return;
      }
      await handleAfterLogin(data.user, data.token);
    } catch {
      setServerError('Network error while signing in. Please try again.');
    }
  };

  const handleGoogleSignIn = async () => {
    setServerError(null);
    setGoogleLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setServerError(data.error || 'Google Sign-In could not be verified.');
        return;
      }
      await handleAfterLogin(data.user, data.token);
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or blocked.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthCard
      eyebrow="Sign In"
      title="Welcome Back to Your Pantry"
      subtitle="Access past pickle orders, GST invoices, saved family addresses, and wishlist drops."
      errorSummary={serverError}
    >
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || isSubmitting}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-[#0B0A0F] bg-[#FAF9F6] text-sm font-semibold text-[#0B0A0F] transition-colors hover:bg-[#F4F1EB] disabled:opacity-60"
        >
          <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigate(
              callbackUrl
                ? `/verify-phone?callbackUrl=${encodeURIComponent(safeRedirect)}`
                : '/verify-phone'
            )
          }
          className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-[#D8C7FA] bg-white text-xs font-semibold text-[#0B0A0F] transition-colors hover:bg-[#FAF9F6]"
        >
          <Smartphone className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
          <span>Sign in with Mobile OTP</span>
        </button>
      </div>

      <div className="relative flex items-center justify-center text-xs text-[#6D6482]">
        <span className="w-full border-t border-[#D8C7FA]" />
        <span className="bg-white px-3 whitespace-nowrap">or use email &amp; password</span>
        <span className="w-full border-t border-[#D8C7FA]" />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register('email')}
            placeholder="priya.verma@ranaaachar.in"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3.5 text-sm focus:border-[#6C42B8] focus:outline-none focus:ring-2 focus:ring-[#6C42B8]/20"
          />
          {errors.email && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.email.message}
            </p>
          )}
        </div>

        <PasswordInput
          id="login-password"
          label="Password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-2 font-medium text-[#252130]">
            <input
              type="checkbox"
              {...register('rememberMe')}
              className="h-4 w-4 rounded border-[#D8C7FA] accent-[#6C42B8]"
            />
            <span>Remember me for 30 days</span>
          </label>

          <a
            href="/forgot-password"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/forgot-password');
            }}
            className="font-semibold text-[#6C42B8] hover:underline"
          >
            Forgot password?
          </a>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || googleLoading}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] transition-colors hover:bg-[#55309A] disabled:opacity-60"
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
          <span>{isSubmitting ? 'Signing In...' : 'Sign In'}</span>
        </button>
      </form>

      <div className="border-t border-[#D8C7FA] pt-4 text-center text-xs text-[#4A435C]">
        New to Rana Aachar?{' '}
        <a
          href="/register"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(
              callbackUrl
                ? `/register?callbackUrl=${encodeURIComponent(safeRedirect)}`
                : '/register'
            );
          }}
          className="inline-flex items-center gap-1 font-semibold text-[#6C42B8] hover:underline"
        >
          <span>Create an account</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </AuthCard>
  );
};
