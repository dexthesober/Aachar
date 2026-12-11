import React from 'react';
import { Globe } from 'lucide-react';
import { t } from '../../lib/i18n';
import { useStore } from '../../store/useStore';

interface LanguageSwitcherProps {
  showLabel?: boolean;
  compact?: boolean;
  tone?: 'light' | 'dark';
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  showLabel = true,
  compact = false,
  tone = 'light',
  className = '',
}) => {
  const { lang, setLang } = useStore();

  const labelColor = tone === 'dark' ? 'text-[#D8C7FA]' : 'text-[#4A435C]';
  const groupClasses =
    tone === 'dark'
      ? 'border-white/20 bg-white/10 backdrop-blur-md'
      : 'border-white/85 bg-white/75 shadow-[0_2px_10px_rgba(11,10,15,0.06)] backdrop-blur-md ring-1 ring-[#D8C7FA]/80';
  const activeClasses =
    tone === 'dark'
      ? 'bg-[#D4BFFF] text-[#0B0A0F] font-bold shadow-xs'
      : 'bg-[#D4BFFF] text-[#0B0A0F] font-bold ring-1 ring-[#0B0A0F]/15 shadow-xs';
  const inactiveClasses =
    tone === 'dark'
      ? 'text-[#EFECE6] hover:bg-white/10 hover:text-white'
      : 'text-[#4A435C] hover:bg-[#F4F1EB]/60 hover:text-[#0B0A0F]';

  return (
    <div className={`inline-flex items-center gap-1.5 sm:gap-2 ${className}`}>
      {showLabel && (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold tracking-tight whitespace-nowrap ${labelColor}`}
        >
          <Globe className="h-3 w-3 shrink-0 opacity-80" aria-hidden="true" />
          <span className={compact ? 'hidden sm:inline' : 'inline'}>
            {t(lang, 'chooseLanguage')}
          </span>
        </span>
      )}
      <div
        role="group"
        aria-label={t(lang, 'chooseLanguage')}
        className={`inline-flex items-center rounded-lg border p-0.5 ${groupClasses}`}
      >
        <button
          type="button"
          onClick={() => setLang('en')}
          aria-pressed={lang === 'en'}
          aria-label="Choose English language"
          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
            lang === 'en' ? activeClasses : inactiveClasses
          }`}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => setLang('hi')}
          aria-pressed={lang === 'hi'}
          aria-label="Choose Hindi language"
          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
            lang === 'hi' ? activeClasses : inactiveClasses
          }`}
        >
          हिन्दी
        </button>
      </div>
    </div>
  );
};
