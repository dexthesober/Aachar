import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, KeyRound } from 'lucide-react';
import type { z } from 'zod';
import { forgotPasswordSchema } from '../lib/validations/auth';
import { AuthCard } from '../components/auth/AuthCard';

type ForgotValues = z.infer<typeof forgotPasswordSchema>;

interface ForgotPasswordPageProps {
  onNavigate: (path: string) => void;
}

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ onNavigate }) => {
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || 'Unable to send reset email.');
        return;
      }
      setSubmittedMsg(
        data.message ||
          'If an account exists with that email, a one-time password reset link has been sent.'
      );
    } catch {
      setServerError('Network error while requesting password reset.');
    }
  };

  return (
    <AuthCard
      eyebrow="Account Recovery"
      title="Forgot Your Password?"
      subtitle="Enter your registered email and we will send a secure, one-time reset link."
      errorSummary={serverError}
    >
      {submittedMsg ? (
        <div className="rounded-xl border border-[#6C42B8]/35 bg-[#6C42B8]/10 p-5 space-y-3 text-sm text-[#0B0A0F]">
          <div className="flex items-center gap-2 font-semibold text-[#3B1F73]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <span>Check Your Inbox</span>
          </div>
          <p className="text-xs leading-relaxed text-[#252130]">{submittedMsg}</p>
          <p className="text-[11px] text-[#4A435C]">
            Links expire after 30 minutes and sign out all active devices once updated.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="h-10 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
          >
            Back to Sign In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
              Registered Email Address
            </label>
            <input
              id="forgot-email"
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

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Sending Link...' : 'Send Reset Link'}</span>
          </button>

          <p className="text-center text-xs text-[#4A435C]">
            Remembered your password?{' '}
            <a
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/login');
              }}
              className="font-semibold text-[#6C42B8] hover:underline"
            >
              Sign in
            </a>
          </p>
        </form>
      )}
    </AuthCard>
  );
};
