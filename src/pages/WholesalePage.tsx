import React, { useEffect } from 'react';
import { Building2, Gift, PackageCheck, ShieldCheck } from 'lucide-react';
import { siteConfig } from '../config/site';
import { applyDocumentSeo } from '../lib/seo';
import { buildBreadcrumbJsonLd } from '../lib/seo/jsonld';
import { EnquiryForm } from '../components/content/EnquiryForm';
import { PageHero } from '../components/content/PageHero';

interface WholesalePageProps {
  onNavigate?: (path: string) => void;
}

export const WholesalePage: React.FC<WholesalePageProps> = ({ onNavigate }) => {
  useEffect(() => {
    return applyDocumentSeo(
      {
        title: 'Wholesale, Corporate Gifting & HoReCa Bulk Supply | Rana Aachar',
        description:
          'Partner with Rana Aachar for gourmet retail shelves, hotel thali kitchens, wedding favours, and custom Diwali corporate hampers with B2B GST invoices.',
        canonicalUrl: `${siteConfig.url}/wholesale`,
        ogImage: `${siteConfig.url}/api/og/page/wholesale.svg`,
        hreflangPath: '/wholesale',
      },
      [
        {
          id: 'rana-wholesale-breadcrumb',
          data: buildBreadcrumbJsonLd([
            { name: 'Home', url: siteConfig.url },
            { name: 'Wholesale & Bulk', url: `${siteConfig.url}/wholesale` },
          ]),
        },
      ]
    );
  }, []);

  return (
    <div className="bg-[#FAF9F6]">
      <PageHero
        eyebrow="Corporate Gifting · HoReCa · Gourmet Retail"
        title="Wholesale, Wedding Favours & Bulk Jar Supply"
        subtitle="Bring authentic sun-cured Rajasthani and Banarasi pickles to boutique shelves, restaurant kitchens, Diwali client boxes, and family wedding hampers."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Wholesale & Bulk' }]}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="space-y-4">
              {[
                {
                  icon: Gift,
                  title: 'Diwali & Wedding Gift Hampers (MOQ 20 Boxes)',
                  desc: 'Custom brass-spoon keepsake boxes with foil-printed ribbons, couple monograms, or company branding.',
                },
                {
                  icon: Building2,
                  title: 'HoReCa & Cloud Kitchen Tubs (5 kg / 10 kg)',
                  desc: 'Uniform seasonal heat & masala profiles tailored for paratha outlets, luxury heritage hotels, and thali chains.',
                },
                {
                  icon: PackageCheck,
                  title: 'Retail Shelf & Export-Ready Seals',
                  desc: 'Barcoded 250g/500g glass jars with inner foil induction seals, nutritional panels, and 12–18 month shelf stability.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Full GST Credit & FSSAI Traceability',
                  desc: 'Every B2B dispatch includes HSN-itemized GST invoices and batch FSSAI Lab Certificates.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="flex gap-3.5 rounded-xl border border-[#D8C7FA] bg-white p-5"
                >
                  <item.icon className="mt-0.5 h-5 w-5 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                  <div>
                    <h2 className="font-serif text-base font-bold text-[#0B0A0F]">{item.title}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#4A435C]">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#D8C7FA] bg-[#F4F1EB]/70 p-5 text-xs space-y-2">
              <p className="font-mono font-semibold uppercase tracking-wider text-[#6C42B8]">
                Indicative Trade Tiers
              </p>
              <p className="text-[#252130]">
                &middot; <strong>10–25 kg Trial Lot:</strong> 18% off MRP + GST Invoice
              </p>
              <p className="text-[#252130]">
                &middot; <strong>25–100 kg Retail / Gifting:</strong> 26% off MRP + Custom Tags
              </p>
              <p className="text-[#252130]">
                &middot; <strong>100+ kg HoReCa / Regional Distributor:</strong> Custom Contract Rates
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <EnquiryForm />
          </div>
        </div>
      </div>
    </div>
  );
};
