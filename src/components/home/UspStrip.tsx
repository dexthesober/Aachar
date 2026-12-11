import React from 'react';
import { Leaf, Lock, ShieldCheck, Sun, Truck } from 'lucide-react';
import type { Language } from '../../lib/i18n';
import { t } from '../../lib/i18n';
import { formatINR } from '../../lib/pricing';
import { PageContainer } from '../ui/index';

interface UspStripProps {
  lang: Language;
  fssaiNumber?: string;
  freeShippingThreshold?: number;
}

export const UspStrip: React.FC<UspStripProps> = ({
  lang,
  fssaiNumber = '12224027000814',
  freeShippingThreshold = 699,
}) => {
  const items = [
    {
      icon: Sun,
      iconColor: 'text-[#B896FA]',
      title: t(lang, 'uspHomemade'),
      sub: 'Hand-cut seasonal harvests',
    },
    {
      icon: Leaf,
      iconColor: 'text-[#6C42B8]',
      title: t(lang, 'uspPreservatives'),
      sub: 'No acetic acid or benzoates',
    },
    {
      icon: ShieldCheck,
      iconColor: 'text-[#6C42B8]',
      title: t(lang, 'uspFssai'),
      sub: `Lic. ${fssaiNumber}`,
      monoSub: true,
    },
    {
      icon: Truck,
      iconColor: 'text-[#0B0A0F]',
      title: `Free Shipping Above ${formatINR(freeShippingThreshold)}`,
      sub: 'Leak-proof pan-India delivery',
    },
    {
      icon: Lock,
      iconColor: 'text-[#4A435C]',
      title: 'Secure UPI & COD',
      sub: '256-bit encrypted checkout',
    },
  ];

  return (
    <section
      aria-label="Rana Aachar quality guarantees"
      className="border-b border-[#D8C7FA] bg-white"
    >
      <PageContainer className="py-5">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 lg:gap-6">
          {items.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className={`flex items-start gap-3 ${
                  idx === items.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${item.iconColor}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-snug text-[#0B0A0F]">{item.title}</p>
                  <p
                    className={`mt-0.5 text-xs text-[#4A435C] ${
                      item.monoSub ? 'font-mono tabular-nums' : ''
                    }`}
                  >
                    {item.sub}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </PageContainer>
    </section>
  );
};
