import React, { useState } from 'react';
import { CreditCard, Lock, ShieldCheck, Smartphone, Landmark, X } from 'lucide-react';
import { formatINR } from '../../lib/pricing';

interface RazorpayGatewayModalProps {
  open: boolean;
  orderNumber: string;
  razorpayOrderId: string;
  amountPaise: number;
  verifying?: boolean;
  onSuccess: (params: {
    paymentId: string;
    signature: string;
    method: 'upi' | 'card' | 'netbanking';
  }) => Promise<void>;
  onFail: (reason: string) => Promise<void>;
  onDismiss: () => void;
}

export const RazorpayGatewayModal: React.FC<RazorpayGatewayModalProps> = ({
  open,
  orderNumber,
  razorpayOrderId,
  amountPaise,
  verifying = false,
  onSuccess,
  onFail,
  onDismiss,
}) => {
  const [selectedTab, setSelectedTab] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiId, setUpiId] = useState('success@razorpay');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Razorpay test payment checkout"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#D8C7FA] bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#0B0A0F] px-5 py-4 text-[#FAF9F6]">
          <div>
            <p className="font-mono text-[10px] tracking-widest text-[#B896FA] uppercase">
              Razorpay Test Mode
            </p>
            <h3 className="font-serif text-lg font-bold">Rana Aachar Foods</h3>
            <p className="font-mono text-[11px] text-[#B5A4DE]">
              Order {orderNumber} · {razorpayOrderId}
            </p>
          </div>
          <div className="text-right">
            <span className="font-mono text-lg font-bold tabular-nums">
              {formatINR(amountPaise / 100)}
            </span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close payment window"
              className="ml-3 inline-flex h-8 w-8 items-center justify-center rounded-md text-[#B5A4DE] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#FAF9F6] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSelectedTab('upi')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 ${
                selectedTab === 'upi'
                  ? 'bg-white text-[#0B0A0F] shadow-xs'
                  : 'text-[#4A435C] hover:text-[#0B0A0F]'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>UPI / QR</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedTab('card')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 ${
                selectedTab === 'card'
                  ? 'bg-white text-[#0B0A0F] shadow-xs'
                  : 'text-[#4A435C] hover:text-[#0B0A0F]'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>Card</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedTab('netbanking')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 ${
                selectedTab === 'netbanking'
                  ? 'bg-white text-[#0B0A0F] shadow-xs'
                  : 'text-[#4A435C] hover:text-[#0B0A0F]'
              }`}
            >
              <Landmark className="h-3.5 w-3.5" />
              <span>NetBanking</span>
            </button>
          </div>

          {selectedTab === 'upi' && (
            <div className="space-y-2 rounded-lg border border-[#D8C7FA] bg-[#FAF9F6]/60 p-3.5">
              <label htmlFor="rzp-test-upi" className="block text-xs font-semibold text-[#0B0A0F]">
                Test UPI ID (GPay / PhonePe / Paytm)
              </label>
              <input
                id="rzp-test-upi"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 font-mono text-xs"
              />
              <p className="text-[11px] text-[#4A435C]">
                Simulated sandbox payment — no live bank debit occurs unless live Razorpay keys are
                configured in `.env`.
              </p>
            </div>
          )}

          {selectedTab === 'card' && (
            <div className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6]/60 p-3.5 text-xs text-[#4A435C] space-y-1">
              <p className="font-semibold text-[#0B0A0F]">Test Visa ·••• 1111</p>
              <p>Expiry 12/29 · Simulated 3DS OTP auto-verified</p>
            </div>
          )}

          {selectedTab === 'netbanking' && (
            <div className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6]/60 p-3.5 text-xs text-[#4A435C] space-y-1">
              <p className="font-semibold text-[#0B0A0F]">HDFC / ICICI / SBI Sandbox Bank</p>
              <p>Instant simulated authorization with signature callback</p>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={verifying}
              onClick={() =>
                void onSuccess({
                  paymentId: `pay_test_${Date.now()}`,
                  signature: 'test_sig_valid',
                  method: selectedTab,
                })
              }
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-white hover:bg-[#55309A] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              <span>
                {verifying
                  ? 'Verifying Payment...'
                  : `Pay ${formatINR(amountPaise / 100)} (${selectedTab.toUpperCase()})`}
              </span>
            </button>

            <button
              type="button"
              disabled={verifying}
              onClick={() => void onFail('Customer cancelled or simulated gateway failure.')}
              className="inline-flex h-10 w-full items-center justify-center rounded-md border border-[#D8C7FA] text-xs font-semibold text-[#6C42B8] hover:bg-[#FAF9F6] disabled:opacity-60"
            >
              Simulate Payment Failure
            </button>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#4A435C]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#6C42B8]" />
            <span>HMAC-SHA256 Verified · Inventory Reserved for 15 Mins</span>
          </p>
        </div>
      </div>
    </div>
  );
};
