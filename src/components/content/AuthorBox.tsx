import React from 'react';
import { Award } from 'lucide-react';

interface AuthorBoxProps {
  author: string;
  category?: string;
}

const AUTHOR_BIOS: Record<string, string> = {
  'Savitri Devi Rana':
    'Founder & Head Recipe Keeper at Rana Aachar Jaipur since 1984. Oversees seasonal Ramkela curing, whole-spice roasting ratios, and stoneware barni aging.',
  'Chef Raghavendra Singh':
    'Culinary researcher and regional Rajasthani pantry archivist developing pairing guides and seasonal pickle methods.',
  'Rajendra Singh Rana':
    'Second-generation custodian leading farm sourcing across Alwar kolhus, Sawai Madhopur orchards, and quality testing.',
  'Ananya Rana':
    'Packaging & NRI Travel specialist ensuring foil-induction glass jar protection for domestic and overseas families.',
  'Dr. Madhuri Kulkarni':
    'Ayurvedic nutrition advisor focusing on sun-fermented probiotics, wild Pratapgarh amla, and oil-free digestive pickles.',
};

export const AuthorBox: React.FC<AuthorBoxProps> = ({ author, category }) => {
  const bio =
    AUTHOR_BIOS[author] ||
    'Contributing writer at Rana Aachar Kitchen Journal — documenting authentic sun-cured Indian pickle craft in Jaipur.';
  const initials = author
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[#D8C7FA] bg-[#F4F1EB]/60 p-5 sm:flex-row sm:items-center">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#D8C7FA] bg-[#0B0A0F] font-serif text-base font-bold text-[#FAF9F6]">
        {initials || 'RA'}
      </div>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-serif text-base font-bold text-[#0B0A0F]">{author}</p>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#6C42B8]">
            <Award className="h-3 w-3" aria-hidden="true" />
            Jaipur Kitchen Desk {category ? `· ${category}` : ''}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-[#4A435C]">{bio}</p>
      </div>
    </div>
  );
};
