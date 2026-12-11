import React, { useEffect } from 'react';
import { Accessibility, CheckCircle2, Eye, Keyboard, Mail, Phone, Volume2 } from 'lucide-react';
import { siteConfig } from '../config/site';
import { applyDocumentSeo } from '../lib/seo';
import { buildCanonicalUrl } from '../lib/seo/canonical';

interface AccessibilityPageProps {
  onNavigate: (path: string) => void;
}

const SHORTCUTS = [
  { keys: 'Tab / Shift + Tab', action: 'Move forward or backward across interactive buttons, links, and form fields' },
  { keys: 'Cmd + K / Ctrl + K', action: 'Open the catalog Search modal from any storefront page' },
  { keys: 'Arrow Up / Arrow Down', action: 'Step through live pickle search suggestions inside the Search modal' },
  { keys: 'Escape', action: 'Close open drawers, dialogs, or mobile navigation menus and return focus' },
  { keys: 'Enter / Space', action: 'Activate focused controls, accordions, pack selectors, and stepper buttons' },
];

const MEASURES = [
  {
    icon: Eye,
    title: 'Color Contrast & Legibility',
    body: 'Body text, price tables, badges, and footer placeholders are audited against WCAG 2.1 AA contrast ratios (>= 4.5:1 for normal text and >= 3:1 for large headings and UI controls) across light cream (#FAF9F6) and dark espresso (#0B0A0F) surfaces.',
  },
  {
    icon: Keyboard,
    title: 'Full Keyboard & Focus Management',
    body: 'A Skip to main content link appears on first Tab press. Modal dialogs and the Shopping Bag drawer trap keyboard focus while open and restore focus to the triggering button when closed.',
  },
  {
    icon: Volume2,
    title: 'Screen Reader Semantics & Live Regions',
    body: 'Pages use semantic header, nav, main, and footer landmarks, single h1 hierarchy, explicit form labels, role="alert" validation messages, and aria-live announcements for cart updates and coupon feedback.',
  },
  {
    icon: Accessibility,
    title: 'Reduced Motion & Bilingual Clarity',
    body: 'Animations honor prefers-reduced-motion system preferences. Storefront copy supports clean English and Hindi (Devanagari) switching via the lang attribute.',
  },
];

export const AccessibilityPage: React.FC<AccessibilityPageProps> = ({ onNavigate }) => {
  useEffect(() => {
    return applyDocumentSeo({
      title: 'Accessibility Statement | Rana Aachar',
      description:
        'Rana Aachar WCAG 2.1 AA accessibility commitment, keyboard shortcuts, assistive technology support, and feedback channels.',
      canonicalUrl: buildCanonicalUrl('/accessibility'),
      hreflangPath: '/accessibility',
    });
  }, []);

  return (
    <div className="bg-[#FAF9F6] py-12 sm:py-16">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <header className="border-b border-[#D8C7FA] pb-8">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#6C42B8]">
            WCAG 2.1 Level AA Commitment
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold text-[#0B0A0F] sm:text-4xl">
            Accessibility Statement
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#4A435C]">
            {siteConfig.brandName} is committed to making our traditional pickle storefront
            accessible to everyone, including customers using screen readers, keyboard navigation,
            high-contrast modes, or reduced-motion settings.
          </p>
          <p className="mt-2 font-mono text-xs text-[#4A435C]">
            Target Standard: W3C Web Content Accessibility Guidelines (WCAG) 2.1 Level AA · Last reviewed: December 2026
          </p>
        </header>

        <section aria-labelledby="a11y-measures-heading" className="mt-10">
          <h2
            id="a11y-measures-heading"
            className="font-serif text-2xl font-bold text-[#0B0A0F]"
          >
            Measures We Maintain
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {MEASURES.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="rounded-xl border border-[#D8C7FA] bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center gap-2.5 text-[#6C42B8]">
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <h3 className="font-serif text-lg font-semibold text-[#0B0A0F]">
                      {item.title}
                    </h3>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4A435C]">{item.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="a11y-shortcuts-heading" className="mt-12">
          <h2
            id="a11y-shortcuts-heading"
            className="font-serif text-2xl font-bold text-[#0B0A0F]"
          >
            Keyboard Navigation Shortcuts
          </h2>
          <div className="mt-4 overflow-hidden rounded-xl border border-[#D8C7FA] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#D8C7FA] bg-[#F4F1EB] text-xs font-semibold uppercase tracking-wider text-[#0B0A0F]">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Key Combination
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EB]">
                {SHORTCUTS.map((row) => (
                  <tr key={row.keys}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-[#6C42B8]">
                      {row.keys}
                    </td>
                    <td className="px-4 py-3 text-[#4A435C]">{row.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="a11y-compat-heading" className="mt-12">
          <h2
            id="a11y-compat-heading"
            className="font-serif text-2xl font-bold text-[#0B0A0F]"
          >
            Compatibility &amp; Known Limitations
          </h2>
          <div className="mt-4 space-y-3 rounded-xl border border-[#D8C7FA] bg-white p-6 text-sm leading-relaxed text-[#4A435C]">
            <p className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6C42B8]" aria-hidden="true" />
              <span>
                Tested with modern Chromium, Firefox, and Safari browsers alongside macOS VoiceOver
                and keyboard-only navigation on desktop (1440px) and mobile (390px) viewports.
              </span>
            </p>
            <p>
              <strong>Interactive 3D Kitchen Courtyard (/kitchen-world):</strong> Our WebGL courtyard
              experience includes accessible text descriptions and direct links to shop every
              pickle jar in standard accessible HTML views if you prefer non-3D browsing.
            </p>
          </div>
        </section>

        <section
          aria-labelledby="a11y-feedback-heading"
          className="mt-12 rounded-xl border border-[#D8C7FA] bg-[#F4F1EB] p-6 sm:p-8"
        >
          <h2
            id="a11y-feedback-heading"
            className="font-serif text-2xl font-bold text-[#0B0A0F]"
          >
            Accessibility Feedback &amp; Assistance
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#4A435C]">
            If you encounter an accessibility barrier on any page, product jar listing, or checkout
            step, please reach out so our Jaipur team can assist with your order and resolve the
            issue promptly.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-4 text-sm font-medium text-[#0B0A0F]">
            <a
              href={`mailto:${siteConfig.supportEmail}?subject=${encodeURIComponent('Accessibility Feedback')}`}
              className="inline-flex items-center gap-2 rounded-md border border-[#D8C7FA] bg-white px-4 py-2.5 hover:border-[#6C42B8]"
            >
              <Mail className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
              <span>{siteConfig.supportEmail}</span>
            </a>
            <a
              href={`tel:${siteConfig.phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-2 rounded-md border border-[#D8C7FA] bg-white px-4 py-2.5 hover:border-[#6C42B8]"
            >
              <Phone className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
              <span>{siteConfig.phone}</span>
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/contact');
              }}
              className="inline-flex items-center rounded-md bg-[#6C42B8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#55309A]"
            >
              Open Contact Form
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
