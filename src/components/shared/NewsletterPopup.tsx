import React, { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, Sparkles } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useHasHydrated } from '../../hooks/useHasHydrated';
import { useStore } from '../../store/useStore';
import { Modal } from '../ui';

const newsletterSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

type NewsletterValues = z.infer<typeof newsletterSchema>;

interface NewsletterPopupProps {
  currentPath: string;
}

export const NewsletterPopup: React.FC<NewsletterPopupProps> = ({ currentPath }) => {
  const hydrated = useHasHydrated();
  const { newsletterDismissed, dismissNewsletter, pushToast } = useStore();
  const [open, setOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NewsletterValues>({
    resolver: zodResolver(newsletterSchema),
  });

  useEffect(() => {
    if (!hydrated || newsletterDismissed) return;
    if (
      currentPath.startsWith('/checkout') ||
      currentPath.startsWith('/order') ||
      currentPath.startsWith('/track-order') ||
      currentPath.startsWith('/account') ||
      currentPath.startsWith('/auth') ||
      currentPath.startsWith('/login') ||
      currentPath.startsWith('/register') ||
      currentPath.startsWith('/forgot-password') ||
      currentPath.startsWith('/reset-password') ||
      currentPath.startsWith('/verify-email') ||
      currentPath.startsWith('/verify-phone') ||
      currentPath.startsWith('/admin') ||
      currentPath.startsWith('/cart')
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      const { cartOpen, searchOpen } = useStore.getState();
      if (!cartOpen && !searchOpen) {
        setOpen(true);
      }
    }, 15000);

    return () => window.clearTimeout(timer);
  }, [hydrated, newsletterDismissed, currentPath]);

  const handleClose = () => {
    setOpen(false);
    dismissNewsletter();
  };

  const onSubmit = async (values: NewsletterValues) => {
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: values.email,
          source: 'popup',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Request failed');
      reset();
      dismissNewsletter();
      setOpen(false);
      pushToast(
        data.message || 'Check your inbox to confirm seasonal alerts & unlock RANA10.',
        'success'
      );
    } catch {
      pushToast('Could not subscribe right now. Please try again.', 'error');
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Join Fresh Harvest Batch Alerts" maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#6C42B8]">
          <Sparkles className="h-4 w-4 text-[#B896FA]" />
          <span>Seasonal Harvest Dispatch</span>
        </div>
        <h3 className="font-serif text-xl font-bold text-[#0B0A0F]">
          First Access to Sun-Cured Summer Ramkela &amp; Winter Mirch Jars
        </h3>
        <p className="text-sm text-[#4A435C]">
          Receive early batch alerts when our Jaipur courtyard jars open—plus enjoy{' '}
          <strong className="font-mono text-[#0B0A0F]">RANA10</strong> for 10% off your pantry
          order.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
          <div>
            <label htmlFor="popup-newsletter-email" className="sr-only">
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6D6482]" />
              <input
                id="popup-newsletter-email"
                type="email"
                {...register('email')}
                placeholder="you@example.com"
                className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white pl-9 pr-3 text-sm text-[#0B0A0F]"
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs font-medium text-[#6C42B8]" role="alert">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 flex-1 rounded-md bg-[#6C42B8] px-4 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
            >
              {isSubmitting ? 'Joining...' : 'Get Harvest Alerts'}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="h-10 rounded-md border border-[#D8C7FA] bg-white px-3.5 text-xs font-medium text-[#4A435C] hover:text-[#0B0A0F]"
            >
              No Thanks
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
