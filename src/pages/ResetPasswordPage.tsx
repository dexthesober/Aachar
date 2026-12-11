import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, KeyRound } from 'lucide-react';
import type { z } from 'zod';
import { resetPasswordSchema } from '../lib/validations/auth';
import { useStore } from '../store/useStore';
import { AuthCard } from '../components/auth/AuthCard';
import { PasswordInput } from '../components/auth/PasswordInput';
import { PasswordStrength } from '../components/auth/PasswordStrength';

type ResetInputValues = z.input<typeof resetPasswordSchema>;
type ResetParsedValues = z.output<typeof resetPasswordSchema>;

interface ResetPasswordPageProps {
  token: string;
  onNavigate: (path: string) => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({ token, onNavigate }) => {
  const { setAuth, pushToast } = useStore();
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetInputValues, unknown, ResetParsedValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token,
      newPassword: '',
      confirmPassword: '',
    },
  });

  const watchedPw = watch('newPassword');

  const onSubmit = async (values: ResetParsedValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || 'Reset link is invalid or expired.');
        return;
      }
      setAuth(null, null);
      setDone(true);
      pushToast('Password reset complete! Please sign in with your new password.', 'success');
    } catch {
      setServerError('Network error while updating password.');
    }
  };

  return (
    <AuthCard
      eyebrow="Choose New Password"
      title="Reset Your Password"
      subtitle="All previous sessions across devices will be signed out once updated."
      errorSummary={serverError}
    >
      {done ? (
        <div className="rounded-xl border border-[#6C42B8]/35 bg-[#6C42B8]/10 p-5 space-y-3 text-sm">
          <div className="flex items-center gap-2 font-semibold text-[#3B1F73]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <span>Password Updated</span>
          </div>
          <p className="text-xs text-[#252130]">
            Your password has been securely updated and all earlier sessions were invalidated.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="h-10 rounded-md bg-[#6C42B8] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
          >
            Sign In Now
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <input type="hidden" {...register('token')} />

          {!token && (
            <div>
              <label htmlFor="reset-token" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                Reset Token
              </label>
              <input
                id="reset-token"
                {...register('token')}
                placeholder="Paste reset token"
                className="h-11 w-full rounded-md border border-[#D8C7FA] px-3.5 font-mono text-sm"
              />
              {errors.token && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
                  {errors.token.message}
                </p>
              )}
            </div>
          )}

          <PasswordInput
            id="reset-new-password"
            label="New Password *"
            autoComplete="new-password"
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />

          <PasswordStrength password={watchedPw || ''} />

          <PasswordInput
            id="reset-confirm-password"
            label="Confirm New Password *"
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Updating...' : 'Update Password'}</span>
          </button>
        </form>
      )}
    </AuthCard>
  );
};
