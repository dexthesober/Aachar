import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  deltaPct?: number;
  icon?: React.ReactNode;
  tone?: 'default' | 'accent' | 'warning' | 'danger' | 'success';
  onClick?: () => void;
}

const TONE_MAP = {
  default: 'border-[#D8C7FA] bg-white',
  accent: 'border-[#D8C7FA] bg-white',
  warning: 'border-amber-200 bg-amber-50/40',
  danger: 'border-rose-200 bg-rose-50/40',
  success: 'border-emerald-200 bg-emerald-50/40',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  sublabel,
  deltaPct,
  icon,
  tone = 'default',
  onClick,
}) => {
  const showDelta = typeof deltaPct === 'number' && !Number.isNaN(deltaPct);
  const positive = (deltaPct ?? 0) >= 0;

  return (
    <div
      onClick={onClick}
      className={`rounded-xl border p-4 transition-shadow ${TONE_MAP[tone]} ${
        onClick ? 'cursor-pointer hover:shadow-md' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6D6482]">
          {label}
        </span>
        {icon && <span className="text-[#6D6482]">{icon}</span>}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="font-mono text-xl font-bold tabular-nums text-[#0B0A0F] sm:text-2xl">
          {value}
        </p>
        {showDelta && (
          <span
            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
              positive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}
          >
            {positive ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {Math.abs(deltaPct!)}%
          </span>
        )}
      </div>
      {sublabel && <p className="mt-1 text-xs text-[#4A435C]">{sublabel}</p>}
    </div>
  );
};
