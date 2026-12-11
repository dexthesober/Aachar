import React from 'react';
import type { HomeTrustStats } from '../../lib/home-config';
import { DEFAULT_HOME_STATS } from '../../lib/home-config';
import { CountUp } from '../shared/CountUp';
import { PageContainer } from '../ui/index';

interface TrustStatsSectionProps {
  stats?: HomeTrustStats;
}

export const TrustStatsSection: React.FC<TrustStatsSectionProps> = ({
  stats = DEFAULT_HOME_STATS,
}) => {
  const yearsOld = Math.max(40, new Date().getFullYear() - stats.foundedYear);

  const items = [
    {
      target: stats.households,
      suffix: '+',
      label: 'Happy Households',
      sub: 'Repeat pantry orders across India & abroad',
    },
    {
      target: stats.jarsShipped,
      suffix: '+',
      label: 'Glass Jars Shipped',
      sub: 'Induction-sealed & leak-proof packed',
    },
    {
      target: stats.citiesServed,
      suffix: '+',
      label: 'Cities & Towns Reached',
      sub: 'Jaipur courtyard straight to your doorstep',
    },
    {
      target: yearsOld,
      suffix: ' Yrs',
      label: `Heritage Since ${stats.foundedYear}`,
      sub: 'Three generations of family recipes',
    },
  ];

  return (
    <section
      aria-label="Rana Aachar customer milestones"
      className="border-y border-[#272335] bg-[#0B0A0F] py-12 text-white"
    >
      <PageContainer>
        <div className="grid grid-cols-2 gap-6 lg:grid-cols-4 lg:gap-8">
          {items.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-white/15 bg-[#17151F] p-5"
            >
              <p className="font-mono text-3xl font-bold text-[#D4BFFF] sm:text-4xl">
                <CountUp target={item.target} suffix={item.suffix} />
              </p>
              <p className="mt-2 font-serif text-base font-semibold text-white">
                {item.label}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-white/75">{item.sub}</p>
            </div>
          ))}
        </div>
      </PageContainer>
    </section>
  );
};
