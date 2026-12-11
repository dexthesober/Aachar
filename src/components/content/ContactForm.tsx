import React, { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Send } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useStore } from '../../store/useStore';

const contactFormSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.'),
  email: z.string().trim().email('Please enter a valid email address.'),
  phone: z
    .string()
    .trim()
    .refine(
      (val) => !val || /^(\+91[\s-]?)?[6-9]\d{9}$/.test(val.replace(/\s+/g, '')),
      'Please enter a valid 10-digit Indian mobile number.'
    ),
  subject: z.string().trim().min(3, 'Please select or enter a subject.'),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.'),
  website: z.string().optional(), // Honeypot
});

type ContactFormValues = z.infer<typeof contactFormSchema>;

export const ContactForm: React.FC = () => {
  const { pushToast } = useStore();
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      subject: 'Order or Delivery Support',
      message: '',
      website: '',
    },
  });

  const onSubmit = async (values: ContactFormValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'contact',
          ...values,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServerError(data.error || 'Could not submit your message.');
        return;
      }
      setSubmittedId(data.enquiry?.id ?? 1);
      reset();
      pushToast('Message received! Check your inbox for confirmation.', 'success');
    } catch {
      setServerError('Network error while sending your message. Please try again.');
    }
  };

  if (submittedId !== null) {
    return (
      <div className="rounded-xl border border-[#6C42B8]/30 bg-white p-6 text-center sm:p-8">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[#6C42B8]" aria-hidden="true" />
        <h3 className="mt-3 font-serif text-xl font-bold text-[#0B0A0F]">
          Thank you for writing to Rana Aachar
        </h3>
        <p className="mt-2 text-sm text-[#4A435C]">
          Your ticket (#ENQ-{submittedId}) has been logged with our Jaipur team and an
          auto-acknowledgement email is on its way. We reply within 1 working day.
        </p>
        <button
          type="button"
          onClick={() => setSubmittedId(null)}
          className="mt-5 min-h-11 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-5 text-xs font-semibold text-[#0B0A0F] hover:border-[#6C42B8]"
        >
          Send Another Message
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-xl border border-[#D8C7FA] bg-white p-6 sm:p-8"
    >
      <div>
        <h2 className="font-serif text-2xl font-bold text-[#0B0A0F]">Write to Our Kitchen</h2>
        <p className="mt-1 text-sm text-[#4A435C]">
          Questions about custom hampers, NRI travel packing, or an existing order? Send us a note.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-md border border-[#6C42B8]/40 bg-[#6C42B8]/5 px-4 py-3 text-xs font-medium text-[#6C42B8]"
        >
          {serverError}
        </div>
      )}

      {/* Anti-bot honeypot */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
        {...register('website')}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="block text-xs font-semibold text-[#0B0A0F]">
            Full Name *
          </label>
          <input
            id="contact-name"
            type="text"
            autoComplete="name"
            {...register('name')}
            placeholder="Meera Rathore"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm text-[#0B0A0F]"
          />
          {errors.name && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.name.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="contact-email" className="block text-xs font-semibold text-[#0B0A0F]">
            Email Address *
          </label>
          <input
            id="contact-email"
            type="email"
            autoComplete="email"
            {...register('email')}
            placeholder="meera@example.in"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm text-[#0B0A0F]"
          />
          {errors.email && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.email.message}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-phone" className="block text-xs font-semibold text-[#0B0A0F]">
            Mobile Number (India)
          </label>
          <input
            id="contact-phone"
            type="tel"
            autoComplete="tel"
            {...register('phone')}
            placeholder="9829044112"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm text-[#0B0A0F]"
          />
          {errors.phone && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.phone.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="contact-subject" className="block text-xs font-semibold text-[#0B0A0F]">
            Subject *
          </label>
          <select
            id="contact-subject"
            {...register('subject')}
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-sm text-[#0B0A0F]"
          >
            <option value="Order or Delivery Support">Order or Delivery Support</option>
            <option value="NRI Travel Packing Query">NRI Travel Packing Query</option>
            <option value="Custom Wedding / Festive Gifting">Custom Wedding / Festive Gifting</option>
            <option value="Ingredients & Allergens">Ingredients &amp; Allergens</option>
            <option value="Feedback & Suggestions">Feedback &amp; Suggestions</option>
          </select>
          {errors.subject && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.subject.message}
            </p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="contact-message" className="block text-xs font-semibold text-[#0B0A0F]">
          Your Message *
        </label>
        <textarea
          id="contact-message"
          rows={4}
          {...register('message')}
          placeholder="Tell us your order number or what we can help pack for your pantry..."
          className="mt-1 w-full rounded-md border border-[#D8C7FA] p-3 text-sm text-[#0B0A0F]"
        />
        {errors.message && (
          <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
            {errors.message.message}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] px-6 text-sm font-semibold text-[#FAF9F6] transition-colors hover:bg-[#55309A] disabled:opacity-60 sm:w-auto"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? 'Sending Message...' : 'Send Message'}</span>
      </button>
    </form>
  );
};
