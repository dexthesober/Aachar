import React from 'react';
import { Award, Flame, PackageCheck, Sprout, Sun } from 'lucide-react';
import { ScrollReveal } from '../shared/MotionPrimitives';
import { PageContainer, SectionHeading } from '../ui/index';

const STEPS = [
  {
    step: '01',
    icon: Sprout,
    title: 'Single-Origin Mandis',
    desc: 'Seasonal Ramkela mangoes, Pratapgarh amlas, and Mathania chillies sourced directly from partner orchards.',
  },
  {
    step: '02',
    icon: Sun,
    title: 'Cotton Sun-Drying',
    desc: 'Hand-sliced produce rests on breathable cotton sheets to shed excess moisture naturally without blanching.',
  },
  {
    step: '03',
    icon: Flame,
    title: 'Silbatta Spices',
    desc: 'Yellow rai, fennel, fenugreek, and Kabuli hing are slow-roasted and stone-crushed to preserve volatile oils.',
  },
  {
    step: '04',
    icon: PackageCheck,
    title: 'Ceramic Barni Jarring',
    desc: 'Steeped in cold-pressed kacchi ghani mustard oil or Kolhapuri jaggery inside breathable stoneware vessels.',
  },
  {
    step: '05',
    icon: Award,
    title: '21-Day Quality Check',
    desc: 'Tasted batch-by-batch for crunch and balanced tang before double induction sealing in sterile glass jars.',
  },
];

export const HowItsMade: React.FC = () => (
  <section aria-labelledby="how-its-made-heading" className="bg-white py-14 border-b border-[#D8C7FA]">
    <PageContainer>
      <SectionHeading
        kicker="No Shortcuts · Zero Vinegar"
        title="How Every Barni Batch Is Crafted"
        subtitle="Five unhurried courtyard steps between orchard harvest and your dining table."
        align="center"
      />

      {/* Mobile Vertical Timeline */}
      <ol className="mt-8 space-y-5 md:hidden">
        {STEPS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <li key={item.step} className="relative flex gap-4 pl-1">
              {idx < STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute left-5 top-10 h-[calc(100%-10px)] w-px bg-[#D8C7FA]"
                />
              )}
              <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#D8C7FA] bg-[#FAF9F6] text-[#6C42B8]">
                <Icon className="h-4 w-4" />
              </div>
              <div className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6]/60 p-4 flex-1">
                <p className="font-mono text-xs font-semibold text-[#B896FA]">Step {item.step}</p>
                <h3 className="mt-1 font-serif text-base font-semibold text-[#0B0A0F]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#4A435C]">{item.desc}</p>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Desktop Connected 5-Step Horizontal Grid */}
      <div className="relative mt-10 hidden md:block">
        <div
          aria-hidden="true"
          className="absolute left-10 right-10 top-6 h-px bg-[#D8C7FA]"
        />
        <ol className="grid grid-cols-5 gap-5">
          {STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <li key={item.step} className="relative">
                <ScrollReveal delay={idx * 0.05} className="h-full">
                  <div className="flex flex-col h-full rounded-lg border border-[#D8C7FA] bg-[#FAF9F6]/60 p-4 pt-5">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#D8C7FA] bg-white text-[#6C42B8] shadow-2xs">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#B896FA] tabular-nums">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="font-serif text-base font-semibold text-[#0B0A0F]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4A435C]">{item.desc}</p>
                  </div>
                </ScrollReveal>
              </li>
            );
          })}
        </ol>
      </div>
    </PageContainer>
  </section>
);
