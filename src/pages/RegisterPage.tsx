import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import type { z } from 'zod';
import { validateCallbackUrl } from '../lib/auth/redirect';
import { trackStoreEvent } from '../lib/analytics/events';
import { registerSchema } from '../lib/validations/auth';
import { useStore } from '../store/useStore';
import { AuthCard } from '../components/auth/AuthCard';
import { PasswordInput } from '../components/auth/PasswordInput';
import { PasswordStrength } from '../components/auth/PasswordStrength';

type RegisterInputValues = z.input<typeof registerSchema>;
type RegisterParsedValues = z.output<typeof registerSchema>;

interface RegisterPageProps {
  callbackUrl?: string | null;
  onNavigate: (path: string) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ callbackUrl, onNavigate }) => {
  const { setAuth, mergeGuestSessionOnLogin, pushToast } = useStore();
  const [serverError, setServerError] = useState<string | null>(null);

  const safeRedirect = validateCallbackUrl(callbackUrl, '/account');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInputValues, unknown, RegisterParsedValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  });

  const watchedPassword = watch('password');

  const onSubmit = async (values: RegisterParsedValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || 'Could not create your account.');
        return;
      }

      setAuth(data.user, data.token);
      trackStoreEvent(
        'sign_up',
        { method: 'email' },
        useStore.getState().cookieConsent
      );
      await mergeGuestSessionOnLogin(data.token, data.user.id);

      if (data.devVerificationToken) {
        pushToast('Account created! Please verify your email.', 'success');
        onNavigate(
          `/verify-email?preview=${encodeURIComponent(
            data.devVerificationToken
          )}&callbackUrl=${encodeURIComponent(safeRedirect)}`
        );
      } else {
        pushToast('Account created! Check your inbox for the verification link.', 'success');
        onNavigate(`/verify-email?callbackUrl=${encodeURIComponent(safeRedirect)}`);
      }
    } catch {
      setServerError('Network error while creating your account.');
    }
  };

  return (
    <AuthCard
      eyebrow="Create Account"
      title="Join the Rana Aachar Family"
      subtitle="Save delivery addresses, track pickle jars live, and earn verified buyer badges."
      errorSummary={serverError}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Full Name *
          </label>
          <input
            id="reg-name"
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            {...register('name')}
            placeholder="Ananya Sharma"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3.5 text-sm focus:border-[#6C42B8] focus:outline-none focus:ring-2 focus:ring-[#6C42B8]/20"
          />
          {errors.name && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.name.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Email Address *
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register('email')}
            placeholder="ananya@example.in"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3.5 text-sm focus:border-[#6C42B8] focus:outline-none focus:ring-2 focus:ring-[#6C42B8]/20"
          />
          {errors.email && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Mobile Number (Optional)
          </label>
          <input
            id="reg-phone"
            type="tel"
            autoComplete="tel"
            aria-invalid={Boolean(errors.phone)}
            {...register('phone')}
            placeholder="9829044112"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3.5 font-mono text-sm focus:border-[#6C42B8] focus:outline-none focus:ring-2 focus:ring-[#6C42B8]/20"
          />
          {errors.phone && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.phone.message}
            </p>
          )}
        </div>

        <PasswordInput
          id="reg-password"
          label="Password *"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />

        <PasswordStrength password={watchedPassword || ''} />

        <PasswordInput
          id="reg-confirm-password"
          label="Confirm Password *"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <div>
          <label className="flex items-start gap-2.5 text-xs text-[#252130]">
            <input
              type="checkbox"
              {...register('acceptTerms')}
              className="mt-0.5 h-4 w-4 rounded border-[#D8C7FA] accent-[#6C42B8]"
            />
            <span>
              I agree to the{' '}
              <a
                href="/policies/terms"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/policies/terms');
                }}
                className="font-semibold text-[#6C42B8] underline"
              >
                Terms of Use
              </a>{' '}
              and{' '}
              <a
                href="/policies/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/policies/privacy');
                }}
                className="font-semibold text-[#6C42B8] underline"
              >
                Privacy Policy
              </a>
              .
            </span>
          </label>
          {errors.acceptTerms && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] transition-colors hover:bg-[#55309A] disabled:opacity-60"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>{isSubmitting ? 'Creating Account...' : 'Create Account'}</span>
        </button>
      </form>

      <div className="border-t border-[#D8C7FA] pt-4 text-center text-xs text-[#4A435C]">
        Already have an account?{' '}
        <a
          href="/login"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(
              callbackUrl
                ? `/login?callbackUrl=${encodeURIComponent(safeRedirect)}`
                : '/login'
            );
          }}
          className="font-semibold text-[#6C42B8] hover:underline"
        >
          Sign in instead
        </a>
      </div>
    </AuthCard>
  );
};
