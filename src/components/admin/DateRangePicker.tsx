import React from 'react';
import { Calendar } from 'lucide-react';

export type DatePreset = 'today' | '7d' | '30d' | 'month' | '90d' | 'custom';

interface DateRangePickerProps {
  preset: DatePreset;
  from: string;
  to: string;
  onChange: (next: { preset: DatePreset; from: string; to: string }) => void;
}

const PRESETS: Array<{ key: DatePreset; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: 'month', label: 'This Month' },
  { key: '90d', label: '90D' },
  { key: 'custom', label: 'Custom' },
];

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  preset,
  from,
  to,
  onChange,
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="glass-tablist flex flex-wrap gap-1 rounded-xl border border-[#D8C7FA]/70 p-1">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => onChange({ preset: p.key, from, to })}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              preset === p.key
                ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {preset === 'custom' && (
        <div className="flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-2.5 py-1 text-xs">
          <Calendar className="h-3.5 w-3.5 text-[#6D6482]" />
          <input
            type="date"
            aria-label="From date"
            value={from}
            onChange={(e) => onChange({ preset: 'custom', from: e.target.value, to })}
            className="bg-transparent text-xs focus:outline-none"
          />
          <span className="text-[#6D6482]">to</span>
          <input
            type="date"
            aria-label="To date"
            value={to}
            onChange={(e) => onChange({ preset: 'custom', from, to: e.target.value })}
            className="bg-transparent text-xs focus:outline-none"
          />
        </div>
      )}
    </div>
  );
};
