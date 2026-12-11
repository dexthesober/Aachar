import React from 'react';
import { Check, X } from 'lucide-react';
import { evaluatePasswordStrength } from '../../lib/auth/password-policy';

interface PasswordStrengthProps {
  password: string;
}

export const PasswordStrength: React.FC<PasswordStrengthProps> = ({ password }) => {
  if (!password) return null;
  const result = evaluatePasswordStrength(password);

  const barColors: Record<number, string> = {
    0: 'bg-[#6C42B8]',
    1: 'bg-[#6C42B8]',
    2: 'bg-[#B896FA]',
    3: 'bg-[#8B5CF6]',
    4: 'bg-[#6C42B8]',
  };

  const requirements = [
    { ok: result.checks.minLength, label: 'At least 8 characters' },
    { ok: result.checks.hasUpper && result.checks.hasLower, label: 'Uppercase & lowercase letters' },
    { ok: result.checks.hasNumber, label: 'At least 1 number' },
    { ok: result.checks.notCommon, label: 'Not a common password' },
  ];

  return (
    <div className="space-y-2 rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#4A435C]">Password strength</span>
        <span className="font-mono font-semibold text-[#0B0A0F]">{result.label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="progressbar" aria-valuenow={result.score} aria-valuemin={0} aria-valuemax={4}>
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              result.score >= step ? barColors[result.score] : 'bg-[#D8C7FA]'
            }`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-1 pt-1 sm:grid-cols-2">
        {requirements.map((req) => (
          <li
            key={req.label}
            className={`flex items-center gap-1.5 text-[11px] ${
              req.ok ? 'text-[#6C42B8] font-medium' : 'text-[#4A435C]'
            }`}
          >
            {req.ok ? (
              <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <X className="h-3 w-3 shrink-0 text-[#6D6482]" aria-hidden="true" />
            )}
            <span>{req.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
