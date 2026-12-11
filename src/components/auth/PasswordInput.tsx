import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  label: string;
  error?: string;
  hint?: string;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ id, label, error, hint, className = '', ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const errorId = error ? `${id}-error` : undefined;
    const hintId = hint ? `${id}-hint` : undefined;

    return (
      <div className="space-y-1">
        <label htmlFor={id} className="block text-xs font-semibold text-[#0B0A0F]">
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            aria-invalid={Boolean(error)}
            aria-describedby={[errorId, hintId].filter(Boolean).join(' ') || undefined}
            className={`h-11 w-full rounded-md border bg-white pl-3.5 pr-11 text-sm text-[#0B0A0F] placeholder:text-[#6D6482] focus:outline-none focus:ring-2 ${
              error
                ? 'border-[#6C42B8] focus:ring-[#6C42B8]/25'
                : 'border-[#D8C7FA] focus:border-[#6C42B8] focus:ring-[#6C42B8]/20'
            } ${className}`}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? `Hide ${label}` : `Show ${label}`}
            className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded text-[#4A435C] hover:bg-[#F4F1EB] hover:text-[#0B0A0F]"
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {hint && !error && (
          <p id={hintId} className="text-[11px] text-[#4A435C]">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-xs font-medium text-[#6C42B8]">
            {error}
          </p>
        )}
      </div>
    );
  }
);

PasswordInput.displayName = 'PasswordInput';
