import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Leaf, ShieldCheck, Sun } from 'lucide-react';
import { siteConfig } from '../config/site';
import { applyDocumentSeo } from '../lib/seo';
import { buildBreadcrumbJsonLd } from '../lib/seo/jsonld';
import { PageHero } from '../components/content/PageHero';
import { ProseContent } from '../components/content/ProseContent';

interface AboutPageProps {
  onNavigate: (path: string) => void;
}

const TIMELINE = [
  {
    year: '1984',
    title: 'Terrace Stoneware Beginnings',
    desc: 'Savitri Devi Rana begins sun-curing small seasonal batches of Ramkela mango pickle in ceramic barnis on a C-Scheme rooftop in Jaipur.',
  },
  {
    year: '1998',
    title: 'Alwar Kolhu Oil & Spice Courtyard',
    desc: 'Established direct partnerships with wooden kolhu mustard mills in Alwar and Mathania chilli growers to stone-pound spices fresh weekly.',
  },
  {
    year: '2012',
    title: 'NRI Induction-Seal Packaging',
    desc: 'Pioneered double foil-lined glass jars tested for international checked baggage across US, UK, Canada, Singapore, and UAE.',
  },
  {
    year: '2026',
    title: 'Three Generations · Direct Pan-India Dispatch',
    desc: 'Serving over 48,000 Indian and diaspora households directly from our FSSAI-certified Heritage Spice Courtyard in Jaipur.',
  },
];

const SOURCING_REGIONS = [
  {
    region: 'Saharanpur & Sawai Madhopur',
    ingredient: 'Ramkela & Deshi Kairi',
    detail: 'Crisp fibrous green mangoes picked before full seed hardening so slices stay crunchy for 18 months.',
  },
  {
    region: 'Alwar, Rajasthan',
    ingredient: 'Cold-Pressed Kacchi Ghani Mustard Oil',
    detail: 'Single-press unrefined yellow and black sarson oil locking authentic sharpness without chemical refining.',
  },
  {
    region: 'Varanasi & Mathania',
    ingredient: 'Banarasi Red & Mathania Chillies',
    detail: 'Sun-dried whole red chillies hand-cleaned, de-stemmed, and coarsely ground per batch.',
  },
  {
    region: 'Pratapgarh, Uttar Pradesh',
    ingredient: 'Wild Chakaiya Amla & Kagzi Nimbu',
    detail: 'Mineral-rich winter gooseberries and thin-skinned lemons ideal for zero-oil curing and mishri murabbas.',
  },
];

const TEAM = [
  {
    name: 'Savitri Devi Rana',
    role: 'Founder & Master Recipe Keeper',
    note: 'Guardian of our 1984 whole-spice ratios and seasonal sun-curing schedule.',
  },
  {
    name: 'Rajendra Singh Rana',
    role: 'Second-Generation Custodian & Sourcing Lead',
    note: 'Personally inspects every Alwar oil pressing and mango harvest lot.',
  },
  {
    name: 'Meenakshi Rathore',
    role: 'Head of Hygiene, FSSAI & Quality Control',
    note: 'Leads batch moisture testing, glass jar sterilization, and induction-seal QA.',
  },
];

export const AboutPage: React.FC<AboutPageProps> = ({ onNavigate }) => {
  const [cmsTitle, setCmsTitle] = useState<string | null>(null);
  const [cmsSubtitle, setCmsSubtitle] = useState<string | null>(null);
  const [cmsHtml, setCmsHtml] = useState<string>('');
  const [seoTitle, setSeoTitle] = useState<string>('Our Family Legacy · Est. 1984 | Rana Aachar');
  const [seoDesc, setSeoDesc] = useState<string>(
    'Three generations of Rajasthani pickle-making in Jaipur — sun-cured in glazed ceramic barnis with cold-pressed mustard oil.'
  );

  useEffect(() => {
    let active = true;
    fetch('/api/pages/about')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.page) {
          setCmsTitle(json.page.title || null);
          setCmsSubtitle(json.page.subtitle || null);
          setCmsHtml(json.page.contentHtml || '');
          if (json.page.seoTitle) setSeoTitle(json.page.seoTitle);
          if (json.page.seoDescription) setSeoDesc(json.page.seoDescription);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return applyDocumentSeo(
      {
        title: seoTitle,
        description: seoDesc,
        canonicalUrl: `${siteConfig.url}/about`,
        ogImage: `${siteConfig.url}/api/og/page/about.svg`,
        hreflangPath: '/about',
      },
      [
        {
          id: 'rana-about-breadcrumb',
          data: buildBreadcrumbJsonLd([
            { name: 'Home', url: siteConfig.url },
            { name: 'Our Story', url: `${siteConfig.url}/about` },
          ]),
        },
      ]
    );
  }, [seoTitle, seoDesc]);

  return (
    <div className="bg-[#FAF9F6]">
      <PageHero
        eyebrow="Our Family Legacy · Est. 1984"
        title={cmsTitle || 'Preserving Real Dadi-Nani Swaad Without Shortcuts'}
        subtitle={
          cmsSubtitle ||
          'Handcrafted in small batches on our sunlit Jaipur courtyard using cold-pressed kacchi ghani mustard oil, glazed ceramic barnis, and zero chemical preservatives.'
        }
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Our Story' }]}
        onNavigate={onNavigate}
        imageUrl="/src/assets/images/hero_rana_aachar_1796205206534.jpg"
        imageAlt="Glazed ceramic stoneware barnis curing homemade pickles in Jaipur sunlight"
      >
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/shop')}
            className="min-h-11 rounded-md bg-[#6C42B8] px-6 text-sm font-semibold text-[#FAF9F6] transition-colors hover:bg-[#55309A]"
          >
            Shop Artisanal Jars
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/kitchen-world')}
            className="min-h-11 rounded-md border border-[#0B0A0F] bg-white px-5 text-sm font-semibold text-[#0B0A0F] transition-colors hover:bg-[#F4F1EB]"
          >
            Tour 3D Courtyard Kitchen
          </button>
        </div>
      </PageHero>

      {/* Core Craft Values */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Sun,
              title: '21-Day Natural Sun Cure',
              desc: 'Sunlight draws out moisture gently so whole spices infuse deeply without industrial acetic acid.',
            },
            {
              icon: Leaf,
              title: 'Alwar Kacchi Ghani Oil',
              desc: 'Wooden-pressed yellow and black mustard oil warmed cleanly to preserve natural botanical sharpness.',
            },
            {
              icon: ShieldCheck,
              title: 'Zero Chemical Preservatives',
              desc: 'No INS 211 sodium benzoate, no synthetic colours, and dedicated zero-oil Jain Sattvic prep zones.',
            },
            {
              icon: Award,
              title: 'NRI Travel-Grade Seal',
              desc: 'Induction-foiled lids and shockproof kraft sleeves built for domestic couriers and overseas luggage.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="space-y-2.5 rounded-xl border border-[#D8C7FA] bg-white p-6"
            >
              <item.icon className="h-6 w-6 text-[#6C42B8]" aria-hidden="true" />
              <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">{item.title}</h2>
              <p className="text-sm leading-relaxed text-[#4A435C]">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CMS Story Body + Kitchen Process Photography */}
      <section className="border-y border-[#D8C7FA] bg-white py-12">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            {cmsHtml ? (
              <ProseContent html={cmsHtml} />
            ) : (
              <div className="space-y-4 text-[15px] leading-relaxed text-[#252130]">
                <h2 className="font-serif text-2xl font-bold text-[#0B0A0F]">
                  From a C-Scheme Rooftop to 48,000+ Dining Tables
                </h2>
                <p>
                  Every jar of Rana Aachar follows Savitri Devi’s 1984 kitchen rhythm: seasonal
                  morning mandi selection, cotton-sheet sun-drying, coarsely pounded whole masala,
                  and unhurried weeks inside breathable ceramic barnis.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-4 lg:col-span-5">
            <figure className="overflow-hidden rounded-xl border border-[#D8C7FA] bg-[#FAF9F6]">
              <img
                src="/src/assets/images/story_sun_curing_1796205210420.jpg"
                alt="Traditional stoneware barnis wrapped in muslin cloth during Jaipur sun curing"
                loading="lazy"
                className="h-56 w-full object-cover"
              />
              <figcaption className="px-4 py-2.5 text-xs text-[#4A435C]">
                Breathable malmal cloth shields our ceramic barnis while Jaipur sun cures each seasonal batch.
              </figcaption>
            </figure>
            <figure className="overflow-hidden rounded-xl border border-[#D8C7FA] bg-[#FAF9F6]">
              <img
                src="/src/assets/images/product_garlic_chilli_1796205208067.jpg"
                alt="Whole fennel, mustard seeds, fenugreek, and Mathania chillies prepared for stone grinding"
                loading="lazy"
                className="h-56 w-full object-cover"
              />
              <figcaption className="px-4 py-2.5 text-xs text-[#4A435C]">
                Whole fennel, yellow rai dal, kalonji, and sundried chillies crushed coarse—never scorched in steel blenders.
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* Family Timeline & Regional Sourcing */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 space-y-14">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
            Four Decades of Craft
          </p>
          <h2 className="mt-1 font-serif text-3xl font-bold text-[#0B0A0F]">Our Journey</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {TIMELINE.map((step) => (
              <div
                key={step.year}
                className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-2"
              >
                <p className="font-mono text-lg font-bold text-[#6C42B8] tabular-nums">
                  {step.year}
                </p>
                <h3 className="font-serif text-base font-bold text-[#0B0A0F]">{step.title}</h3>
                <p className="text-xs leading-relaxed text-[#4A435C]">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
            Traceable Origin Ingredients
          </p>
          <h2 className="mt-1 font-serif text-3xl font-bold text-[#0B0A0F]">
            Where Every Jar Begins
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {SOURCING_REGIONS.map((src) => (
              <div
                key={src.region}
                className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-1.5"
              >
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#6C42B8]">
                  {src.region}
                </p>
                <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">{src.ingredient}</h3>
                <p className="text-sm text-[#4A435C]">{src.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Team & FSSAI Compliance */}
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-serif text-2xl font-bold text-[#0B0A0F]">
              The Hands Behind Every Batch
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {TEAM.map((member) => (
                <div
                  key={member.name}
                  className="rounded-xl border border-[#D8C7FA] bg-white p-4 space-y-1.5"
                >
                  <p className="font-serif text-base font-bold text-[#0B0A0F]">{member.name}</p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#6C42B8]">
                    {member.role}
                  </p>
                  <p className="text-xs leading-relaxed text-[#4A435C]">{member.note}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#D8C7FA] bg-[#F4F1EB]/70 p-6 space-y-3 lg:col-span-5">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
              Certified Kitchen Standards
            </p>
            <h3 className="font-serif text-xl font-bold text-[#0B0A0F]">
              FSSAI &amp; Batch Quality Assurance
            </h3>
            <ul className="space-y-2 text-xs text-[#252130]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                <span>
                  <strong>FSSAI State License:</strong> {siteConfig.fssaiNumber} (Regularly audited)
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                <span>
                  <strong>Registered GSTIN:</strong> {siteConfig.gstin} (HSN-compliant tax invoices)
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6C42B8]" aria-hidden="true" />
                <span>
                  <strong>Lot-Level Lab Checks:</strong> Acidity, moisture, and induction-seal torque verification per batch.
                </span>
              </li>
            </ul>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/shop')}
                className="min-h-11 w-full rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#6C42B8]"
              >
                Taste Our Latest Batches
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
