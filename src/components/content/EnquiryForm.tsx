import React, { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, CheckCircle2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useStore } from '../../store/useStore';

const wholesaleEnquirySchema = z.object({
  name: z.string().trim().min(2, 'Contact name is required.'),
  company: z.string().trim().min(2, 'Business or hotel name is required.'),
  email: z.string().trim().email('Valid business email required.'),
  phone: z
    .string()
    .trim()
    .refine(
      (val) => /^(\+91[\s-]?)?[6-9]\d{9}$/.test(val.replace(/\s+/g, '')),
      'Valid 10-digit Indian mobile number required.'
    ),
  city: z.string().trim().min(2, 'Delivery city is required.'),
  gstin: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i.test(val),
      'Enter a valid 15-character GSTIN (e.g. 08AABCR4921M1Z5).'
    ),
  quantityKg: z.string().trim().min(2, 'Estimated quantity is required.'),
  message: z.string().trim().min(8, 'Please mention preferred varieties or packaging.'),
  website: z.string().optional(), // Honeypot
});

type WholesaleFormValues = z.infer<typeof wholesaleEnquirySchema>;

export const EnquiryForm: React.FC = () => {
  const { pushToast } = useStore();
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<WholesaleFormValues>({
    resolver: zodResolver(wholesaleEnquirySchema),
    defaultValues: {
      name: '',
      company: '',
      email: '',
      phone: '',
      city: '',
      gstin: '',
      quantityKg: '25 kg – 50 kg / month',
      message: '',
      website: '',
    },
  });

  const onSubmit = async (values: WholesaleFormValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'wholesale',
          subject: 'Wholesale & B2B Trade Quote',
          ...values,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServerError(data.error || 'Could not submit wholesale enquiry.');
        return;
      }
      setSubmittedId(data.enquiry?.id ?? 1);
      reset();
      pushToast('Wholesale quote request submitted! Expect our rate card shortly.', 'success');
    } catch {
      setServerError('Network error while sending wholesale enquiry.');
    }
  };

  if (submittedId !== null) {
    return (
      <div className="rounded-xl border border-[#6C42B8]/30 bg-white p-6 text-center sm:p-8">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[#6C42B8]" aria-hidden="true" />
        <h3 className="mt-3 font-serif text-xl font-bold text-[#0B0A0F]">
          B2B Enquiry Received (#ENQ-{submittedId})
        </h3>
        <p className="mt-2 text-sm text-[#4A435C]">
          Our Jaipur Wholesale &amp; Gifting Desk has emailed your confirmation and will share tiered
          FSSAI/GST trade pricing within 1 business day.
        </p>
        <button
          type="button"
          onClick={() => setSubmittedId(null)}
          className="mt-5 min-h-11 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-5 text-xs font-semibold text-[#0B0A0F] hover:border-[#6C42B8]"
        >
          Submit Another Quote Request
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
        <h2 className="font-serif text-2xl font-bold text-[#0B0A0F]">
          Request Wholesale &amp; Corporate Pricing
        </h2>
        <p className="mt-1 text-sm text-[#4A435C]">
          Supplying gourmet stores, thali restaurants, wedding planners, and corporate Diwali gifting.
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
          <label htmlFor="ws-name" className="block text-xs font-semibold text-[#0B0A0F]">
            Your Name *
          </label>
          <input
            id="ws-name"
            type="text"
            {...register('name')}
            placeholder="Siddharth Jain"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm text-[#0B0A0F]"
          />
          {errors.name && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.name.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ws-company" className="block text-xs font-semibold text-[#0B0A0F]">
            Business / Hotel / Organisation *
          </label>
          <input
            id="ws-company"
            type="text"
            {...register('company')}
            placeholder="Saffron Courtyard Kitchens LLP"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm text-[#0B0A0F]"
          />
          {errors.company && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.company.message}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ws-email" className="block text-xs font-semibold text-[#0B0A0F]">
            Business Email *
          </label>
          <input
            id="ws-email"
            type="email"
            {...register('email')}
            placeholder="procurement@company.in"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm text-[#0B0A0F]"
          />
          {errors.email && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ws-phone" className="block text-xs font-semibold text-[#0B0A0F]">
            Mobile / WhatsApp Number *
          </label>
          <input
            id="ws-phone"
            type="tel"
            {...register('phone')}
            placeholder="9810455120"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm text-[#0B0A0F]"
          />
          {errors.phone && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.phone.message}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="ws-city" className="block text-xs font-semibold text-[#0B0A0F]">
            Delivery City *
          </label>
          <input
            id="ws-city"
            type="text"
            {...register('city')}
            placeholder="Jaipur / Mumbai"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm text-[#0B0A0F]"
          />
          {errors.city && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.city.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ws-gstin" className="block text-xs font-semibold text-[#0B0A0F]">
            GSTIN (Optional)
          </label>
          <input
            id="ws-gstin"
            type="text"
            {...register('gstin')}
            placeholder="08AABCR4921M1Z5"
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-xs uppercase text-[#0B0A0F]"
          />
          {errors.gstin && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#6C42B8]">
              {errors.gstin.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ws-qty" className="block text-xs font-semibold text-[#0B0A0F]">
            Est. Order Volume *
          </label>
          <select
            id="ws-qty"
            {...register('quantityKg')}
            className="mt-1 h-11 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-sm text-[#0B0A0F]"
          >
            <option value="10 kg – 25 kg (Trial / Event)">10 kg – 25 kg (Trial / Event)</option>
            <option value="25 kg – 50 kg / month">25 kg – 50 kg / month</option>
            <option value="50 kg – 200 kg / month">50 kg – 200 kg / month</option>
            <option value="200+ kg (HoReCa / Export)">200+ kg (HoReCa / Export)</option>
            <option value="20 – 100+ Custom Gift Boxes">20 – 100+ Custom Gift Boxes</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="ws-msg" className="block text-xs font-semibold text-[#0B0A0F]">
          Pickle Varieties, Jar Sizes &amp; Timeline *
        </label>
        <textarea
          id="ws-msg"
          rows={4}
          {...register('message')}
          placeholder="Specify 250g/500g retail jars vs 5kg kitchen tubs, custom wedding ribbons, or target delivery date..."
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
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#0B0A0F] px-6 text-sm font-semibold text-[#FAF9F6] transition-colors hover:bg-[#6C42B8] disabled:opacity-60 sm:w-auto"
      >
        <Building2 className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? 'Submitting Request...' : 'Request Trade Rate Card'}</span>
      </button>
    </form>
  );
};
