import React, { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { CheckCircle2, Mail } from 'lucide-react';
import { z } from 'zod';
import { useStore } from '../../store/useStore';
import { Button, PageContainer } from '../ui/index';

const newsletterSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  website: z.string().optional(), // Hidden honeypot anti-bot field
});

type NewsletterFormValues = z.infer<typeof newsletterSchema>;

export const NewsletterSection: React.FC = () => {
  const { pushToast } = useStore();
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NewsletterFormValues>({
    resolver: zodResolver(newsletterSchema),
    defaultValues: { email: '', website: '' },
  });

  const onSubmit = async (values: NewsletterFormValues) => {
    setServerError(null);
    // Honeypot triggered silently on client before dispatching network traffic
    if (values.website && values.website.trim().length > 0) {
      setSubmittedEmail(values.email);
      reset();
      return;
    }

    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'newsletter',
          name: 'Homepage Subscriber',
          email: values.email.trim(),
          message: 'Seasonal batch & 10% welcome discount signup.',
          website: values.website || '',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not complete your signup.');
      }
      setSubmittedEmail(values.email.trim());
      reset();
      pushToast('Welcome! Use RANA10 at checkout for 10% off your first jar.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to join right now.';
      setServerError(msg);
      pushToast(msg, 'error');
    }
  };

  return (
    <section
      aria-labelledby="newsletter-heading"
      className="border-t border-[#D8C7FA] bg-[#F4F1EB] py-12"
    >
      <PageContainer>
        <div className="flex flex-col items-start justify-between gap-8 rounded-2xl border border-[#D8C7FA] bg-white p-6 sm:p-10 lg:flex-row lg:items-center">
          <div className="max-w-xl space-y-2">
            <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Seasonal Harvest Club</span>
            </p>
            <h2
              id="newsletter-heading"
              className="font-serif text-2xl font-bold text-[#0B0A0F] sm:text-3xl"
            >
              Get 10% Off Your First Jar &amp; Early Summer Mango Alerts
            </h2>
            <p className="text-sm leading-relaxed text-[#4A435C]">
              Join 12,000+ households receiving small-batch harvest dispatch dates plus code{' '}
              <strong className="font-mono text-[#0B0A0F]">RANA10</strong> for 10% off orders above
              ₹499.
            </p>
          </div>

          <div className="w-full max-w-md">
            {submittedEmail ? (
              <div
                role="status"
                className="flex items-start gap-3 rounded-lg border border-[#6C42B8]/30 bg-[#6C42B8]/10 p-4 text-sm text-[#0B0A0F]"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                <div>
                  <p className="font-semibold">You are in the Harvest Club!</p>
                  <p className="mt-0.5 text-xs text-[#4A435C]">
                    Welcome coupon <strong className="font-mono text-[#0B0A0F]">RANA10</strong> is
                    ready for {submittedEmail}.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-2">
                {/* Honeypot anti-bot input */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="newsletter-website-hp">Leave this field empty</label>
                  <input
                    id="newsletter-website-hp"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    {...register('website')}
                  />
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <label htmlFor="home-newsletter-email" className="sr-only">
                    Email address for 10% welcome coupon
                  </label>
                  <input
                    id="home-newsletter-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    aria-invalid={Boolean(errors.email)}
                    {...register('email')}
                    className="h-11 w-full min-w-0 flex-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3.5 text-sm text-[#0B0A0F] placeholder:text-[#6D6482]"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    loading={isSubmitting}
                    className="h-11"
                  >
                    Claim 10% Off
                  </Button>
                </div>

                {(errors.email || serverError) && (
                  <p role="alert" className="text-xs font-medium text-[#6C42B8]">
                    {errors.email?.message || serverError}
                  </p>
                )}

                <p className="text-[11px] text-[#6D6482]">
                  Zero spam—only fresh batch alerts. Unsubscribe anytime.
                </p>
              </form>
            )}
          </div>
        </div>
      </PageContainer>
    </section>
  );
};
