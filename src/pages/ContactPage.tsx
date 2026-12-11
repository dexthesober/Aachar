import React, { useEffect } from 'react';
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { siteConfig } from '../config/site';
import { applyDocumentSeo } from '../lib/seo';
import { buildBreadcrumbJsonLd, buildLocalBusinessJsonLd } from '../lib/seo/jsonld';
import { StoreMap } from '../components/StoreMap';
import { ContactForm } from '../components/content/ContactForm';
import { PageHero } from '../components/content/PageHero';

interface ContactPageProps {
  onNavigate?: (path: string) => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ onNavigate }) => {
  useEffect(() => {
    return applyDocumentSeo(
      {
        title: 'Contact Our Jaipur Kitchen & Tasting Room | Rana Aachar',
        description:
          'Visit our Jaipur C-Scheme tasting room, chat on WhatsApp, or write to Rana Aachar customer support for orders, NRI travel packing, and custom hampers.',
        canonicalUrl: `${siteConfig.url}/contact`,
        ogImage: `${siteConfig.url}/api/og/page/contact.svg`,
        hreflangPath: '/contact',
      },
      [
        {
          id: 'rana-contact-breadcrumb',
          data: buildBreadcrumbJsonLd([
            { name: 'Home', url: siteConfig.url },
            { name: 'Contact', url: `${siteConfig.url}/contact` },
          ]),
        },
        {
          id: 'rana-local-business-jsonld',
          data: buildLocalBusinessJsonLd(),
        },
      ]
    );
  }, []);

  return (
    <div className="bg-[#FAF9F6]">
      <PageHero
        eyebrow="Visit & Write To Us"
        title="Jaipur Tasting Room & Customer Support"
        subtitle="Drop by our C-Scheme courtyard kitchen for seasonal jar tastings, or reach our family support desk for order help and NRI flight packaging."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Contact' }]}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Contact Details + WhatsApp CTA */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-xl border border-[#D8C7FA] bg-white p-6 space-y-5 text-sm">
              <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">
                Kitchen &amp; Dispatch Details
              </h2>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-[#0B0A0F]">Jaipur Flagship Courtyard</p>
                  <p className="text-[#4A435C]">{siteConfig.kitchenAddress}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-[#0B0A0F]">Phone &amp; Order Desk</p>
                  <a
                    href={`tel:${siteConfig.phone.replace(/\s+/g, '')}`}
                    className="font-mono text-[#4A435C] hover:text-[#6C42B8]"
                  >
                    {siteConfig.phone}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-[#0B0A0F]">Support Email</p>
                  <a
                    href={`mailto:${siteConfig.supportEmail}`}
                    className="text-[#4A435C] hover:text-[#6C42B8]"
                  >
                    {siteConfig.supportEmail}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-[#0B0A0F]">Business Hours</p>
                  <p className="text-[#4A435C]">Mon–Sat · 9:30 AM – 7:00 PM IST</p>
                </div>
              </div>

              <a
                href={siteConfig.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#3E5C3A] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#314A2E]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Chat Directly on WhatsApp</span>
              </a>
            </div>
          </div>

          {/* React Hook Form + Zod Contact Form */}
          <div className="lg:col-span-7">
            <ContactForm />
          </div>
        </div>

        {/* Privacy-Friendly Lazy Map */}
        <section className="space-y-3">
          <h2 className="font-serif text-2xl font-bold text-[#0B0A0F]">
            Kitchen &amp; Tasting Counter Locations
          </h2>
          <StoreMap />
        </section>
      </div>
    </div>
  );
};
