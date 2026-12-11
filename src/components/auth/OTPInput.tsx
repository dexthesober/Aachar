import React, { useRef } from 'react';

interface OTPInputProps {
  length?: number;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  error?: string;
}

export const OTPInput: React.FC<OTPInputProps> = ({
  length = 6,
  value,
  onChange,
  disabled = false,
  error,
}) => {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] || '');

  const updateAt = (index: number, char: string) => {
    const arr = digits.slice();
    arr[index] = char;
    onChange(arr.join('').slice(0, length));
  };

  const handleChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) {
      updateAt(index, '');
      return;
    }
    if (raw.length > 1) {
      // Handle autofill or paste across boxes
      const nextVal = (value.slice(0, index) + raw).slice(0, length);
      onChange(nextVal);
      const focusIdx = Math.min(length - 1, index + raw.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }
    updateAt(index, raw);
    if (index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      e.preventDefault();
      updateAt(index - 1, '');
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(length - 1, pasted.length - 1);
    inputRefs.current[focusIdx]?.focus();
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2" role="group" aria-label="6-digit OTP">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={length}
            disabled={disabled}
            aria-label={`OTP digit ${idx + 1} of ${length}`}
            value={digit}
            onChange={(e) => handleChange(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            className={`h-12 w-full max-w-[52px] rounded-md border bg-white text-center font-mono text-lg font-bold text-[#0B0A0F] focus:outline-none focus:ring-2 ${
              error
                ? 'border-[#6C42B8] focus:ring-[#6C42B8]/25'
                : 'border-[#D8C7FA] focus:border-[#6C42B8] focus:ring-[#6C42B8]/20'
            }`}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-[#6C42B8]">
          {error}
        </p>
      )}
    </div>
  );
};
