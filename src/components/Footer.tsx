import React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Instagram,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  Youtube,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  FOOTER_CUSTOMER_CARE_LINKS,
  FOOTER_QUICK_LINKS,
  MEGA_MENU_CATEGORIES,
} from '../config/navigation';
import { siteConfig } from '../config/site';
import { useStore } from '../store/useStore';
import { PWAInstallButton } from './PWAInstallButton';

interface FooterProps {
  onNavigate: (path: string) => void;
}

const footerNewsletterSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

type FooterNewsletterValues = z.infer<typeof footerNewsletterSchema>;

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { lang, setLang, dismissNewsletter, pushToast } = useStore();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FooterNewsletterValues>({
    resolver: zodResolver(footerNewsletterSchema),
  });

  const onNewsletterSubmit = async (values: FooterNewsletterValues) => {
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: values.email,
          source: 'footer',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed');
      reset();
      dismissNewsletter();
      if (data.devConfirmPath) {
        pushToast('Confirmation link generated! Opening verification preview...', 'success');
        onNavigate(data.devConfirmPath);
      } else {
        pushToast(
          data.message || 'Check your inbox to confirm your seasonal batch subscription.',
          'success'
        );
      }
    } catch {
      pushToast('Unable to subscribe right now. Please try again.', 'error');
    }
  };

  const nav = (path: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="border-t border-white/15 bg-[#0B0A0F] text-white pb-[calc(var(--mobile-bottom-nav-h,0px)+1rem)] md:pb-0">
      {/* Trust Markers Strip */}
      <div className="border-b border-white/10 bg-[#121017]">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-4 lg:px-8">
          {siteConfig.trustMarkers.map((marker) => (
            <div key={marker.label} className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-white" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-white">{marker.label}</p>
                <p className="text-[11px] text-white/75">{marker.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Column 1: Brand Blurb, Compliance & Socials */}
          <div className="space-y-4 lg:col-span-4">
            <h2 className="font-serif text-2xl font-bold text-white">
              {siteConfig.brandName}
            </h2>
            <p className="text-sm leading-relaxed text-white/85">
              Hand-jarred in Jaipur since 1984. Sun-cured heirloom pickles, cold-pressed mustard
              oil, zero synthetic preservatives, and real ghar jaisa swaad.
            </p>
            <div className="space-y-1 font-mono text-xs text-white/75 tabular-nums">
              <p>FSSAI Lic. No: {siteConfig.fssaiNumber}</p>
              <p>GSTIN: {siteConfig.gstin}</p>
              <p>{siteConfig.kitchenAddress}</p>
            </div>

            <div className="space-y-1.5 pt-1 text-xs text-white/90">
              <a
                href={`tel:${siteConfig.phone.replace(/\s+/g, '')}`}
                className="flex items-center gap-2 hover:text-white"
              >
                <Phone className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                <span>{siteConfig.phone}</span>
              </a>
              <a
                href={`mailto:${siteConfig.supportEmail}`}
                className="flex items-center gap-2 hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                <span>{siteConfig.supportEmail}</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <a
                href={siteConfig.socialLinks.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Rana Aachar on Instagram"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-white/10 text-white hover:border-white/50 hover:bg-white/20"
              >
                <Instagram className="h-4 w-4" />
              </a>
              <a
                href={siteConfig.socialLinks.youtube}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Rana Aachar on YouTube"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-white/10 text-white hover:border-white/50 hover:bg-white/20"
              >
                <Youtube className="h-4 w-4" />
              </a>
              <a
                href={siteConfig.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Rana Aachar on WhatsApp"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-white/10 text-white hover:border-[#3E5C3A] hover:bg-[#3E5C3A] hover:text-white"
              >
                <MessageCircle className="h-4 w-4" />
              </a>

              <div className="inline-flex items-center rounded-md bg-white/10 p-1">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                    lang === 'en' ? 'bg-white text-[#0B0A0F]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('hi')}
                  className={`rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                    lang === 'hi' ? 'bg-white text-[#0B0A0F]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  हिन्दी
                </button>
              </div>
              <PWAInstallButton />
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="lg:col-span-2">
            <h3 className="mb-4 font-sans text-sm font-semibold text-white">Quick Links</h3>
            <ul className="space-y-2.5 text-sm text-white/85">
              {FOOTER_QUICK_LINKS.map((link) => (
                <li key={link.path}>
                  <a href={link.path} onClick={nav(link.path)} className="hover:text-white hover:underline">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Shop Categories */}
          <div className="lg:col-span-2">
            <h3 className="mb-4 font-sans text-sm font-semibold text-white">
              Shop Categories
            </h3>
            <ul className="space-y-2.5 text-sm text-white/85">
              {MEGA_MENU_CATEGORIES.map((cat) => (
                <li key={cat.slug}>
                  <a href={cat.path} onClick={nav(cat.path)} className="hover:text-white hover:underline">
                    {lang === 'hi' ? cat.nameHi : cat.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Customer Care */}
          <div className="lg:col-span-2">
            <h3 className="mb-4 font-sans text-sm font-semibold text-white">Customer Care</h3>
            <ul className="space-y-2.5 text-sm text-white/85">
              {FOOTER_CUSTOMER_CARE_LINKS.map((link) => (
                <li key={link.path}>
                  <a href={link.path} onClick={nav(link.path)} className="hover:text-white hover:underline">
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="/wholesale"
                  onClick={nav('/wholesale')}
                  className="font-medium text-white hover:underline"
                >
                  Wholesale &amp; Bulk Enquiries
                </a>
              </li>
            </ul>
          </div>

          {/* Column 5: Newsletter Signup (React Hook Form + Zod) */}
          <div className="space-y-4 lg:col-span-2">
            <h3 className="font-sans text-sm font-semibold text-white">
              Seasonal Batch Alerts
            </h3>
            <p className="text-xs leading-relaxed text-white/85">
              Get notified when summer Ramkela Kairi &amp; winter Banarasi Lal Mirch batches open.
            </p>
            <form onSubmit={handleSubmit(onNewsletterSubmit)} className="space-y-2" noValidate>
              <label htmlFor="footer-newsletter" className="sr-only">
                Email address for seasonal batch alerts
              </label>
              <input
                id="footer-newsletter"
                type="email"
                {...register('email')}
                placeholder="you@example.com"
                className="h-10 w-full rounded-md border border-white/25 bg-white/10 px-3 text-xs text-white placeholder:text-white/60"
              />
              {errors.email && (
                <p className="text-[11px] font-medium text-white" role="alert">
                  {errors.email.message}
                </p>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-10 w-full rounded-md bg-white px-4 text-xs font-semibold text-[#0B0A0F] transition-colors hover:bg-white/90 disabled:opacity-60"
              >
                {isSubmitting ? 'Subscribing...' : 'Notify Me'}
              </button>
            </form>

            <div className="border-t border-white/15 pt-3">
              <p className="mb-2 text-[10px] font-mono uppercase tracking-wider text-white/75">
                Accepted Payments
              </p>
              <div className="flex flex-wrap gap-1.5">
                {siteConfig.paymentMethods.map((method) => (
                  <span
                    key={method}
                    className="inline-flex items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white"
                  >
                    <CheckCircle2 className="h-2.5 w-2.5 text-white" aria-hidden="true" />
                    {method}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Legal & India Craft Bar */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/15 pt-6 text-xs text-white/80 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-4">
            <p>© {new Date().getFullYear()} {siteConfig.legalName}</p>
            <a href="/policies/privacy" onClick={nav('/policies/privacy')} className="hover:text-white">
              Privacy Policy
            </a>
            <a href="/policies/terms" onClick={nav('/policies/terms')} className="hover:text-white">
              Terms of Service
            </a>
            <a href="/policies/cookies" onClick={nav('/policies/cookies')} className="hover:text-white">
              Cookie Policy
            </a>
            <a href="/accessibility" onClick={nav('/accessibility')} className="hover:text-white">
              Accessibility
            </a>
            <a href="/blog/feed.xml" target="_blank" rel="noopener noreferrer" className="hover:text-white">
              RSS Feed
            </a>
            <a href="/admin" onClick={nav('/admin')} className="hover:text-white underline underline-offset-4">
              Admin Console
            </a>
          </div>
          <p className="font-medium text-white">Made with ❤ in India</p>
        </div>
      </div>
    </footer>
  );
};
