import React, { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, ShoppingBag, Truck } from 'lucide-react';
import { loadRazorpayCheckoutScript } from '../lib/razorpay-client';
import { buildAuthHeaders, useStore } from '../store/useStore';
import { RazorpayGatewayModal } from '../components/checkout/RazorpayGatewayModal';

interface OrderFailurePageProps {
  orderNumber: string;
  initialToken?: string;
  onNavigate: (path: string) => void;
}

export const OrderFailurePage: React.FC<OrderFailurePageProps> = ({
  orderNumber,
  initialToken = '',
  onNavigate,
}) => {
  const { sessionToken, clearCart, pushToast } = useStore();
  const [guestToken, setGuestToken] = useState<string>(() => {
    if (initialToken) return initialToken;
    try {
      return window.sessionStorage.getItem(`rana_guest_token_${orderNumber}`) || '';
    } catch {
      return '';
    }
  });
  const [retrying, setRetrying] = useState(false);
  const [switchingCod, setSwitchingCod] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [razorpayModal, setRazorpayModal] = useState<{
    orderNumber: string;
    razorpayOrderId: string;
    amountPaise: number;
  } | null>(null);

  useEffect(() => {
    if (initialToken) setGuestToken(initialToken);
  }, [initialToken]);

  const verifyRetryPayment = async (
    razorpayOrderId: string,
    paymentId: string,
    signature: string,
    method: string
  ) => {
    setVerifying(true);
    try {
      const res = await fetch('/api/orders/verify-payment', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          orderNumber,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
          method,
          guestToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Payment verification failed. You can retry or switch to COD.');
        return;
      }
      await clearCart();
      setRazorpayModal(null);
      onNavigate(
        `/order/success/${encodeURIComponent(orderNumber)}${
          guestToken ? `?token=${encodeURIComponent(guestToken)}` : ''
        }`
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!orderNumber) {
      onNavigate('/checkout');
      return;
    }
    setRetrying(true);
    setErrorMsg('');
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderNumber)}/retry-payment`,
        {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ guestToken }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not initiate payment retry.');
        return;
      }

      const rzp = data.razorpay;
      if (!rzp.isTestMode) {
        const loaded = await loadRazorpayCheckoutScript();
        if (loaded && (window as unknown as { Razorpay?: unknown }).Razorpay) {
          const RazorpayCtor = (window as unknown as {
            Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
          }).Razorpay;
          const instance = new RazorpayCtor({
            key: rzp.keyId,
            amount: rzp.amountPaise,
            currency: 'INR',
            name: 'Rana Aachar Foods',
            description: `Retry Order ${orderNumber}`,
            order_id: rzp.orderId,
            theme: { color: '#6C42B8' },
            handler: async (resp: Record<string, string>) => {
              await verifyRetryPayment(
                rzp.orderId,
                resp.razorpay_payment_id,
                resp.razorpay_signature,
                'razorpay'
              );
            },
          });
          instance.open();
          return;
        }
      }

      setRazorpayModal({
        orderNumber,
        razorpayOrderId: rzp.orderId,
        amountPaise: rzp.amountPaise,
      });
    } catch {
      setErrorMsg('Network error starting payment retry.');
    } finally {
      setRetrying(false);
    }
  };

  const handleSwitchToCod = async () => {
    if (!orderNumber) return;
    setSwitchingCod(true);
    setErrorMsg('');
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderNumber)}/switch-to-cod`,
        {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ guestToken }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Cash on Delivery is unavailable for this order.');
        pushToast(data.error || 'COD unavailable.', 'error');
        return;
      }
      await clearCart();
      pushToast('Order confirmed via Cash on Delivery!', 'success');
      onNavigate(
        `/order/success/${encodeURIComponent(orderNumber)}${
          guestToken ? `?token=${encodeURIComponent(guestToken)}` : ''
        }`
      );
    } catch {
      setErrorMsg('Unable to switch order to COD right now.');
    } finally {
      setSwitchingCod(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-14 text-center">
      <div className="rounded-xl border border-[#D8C7FA] bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#6C42B8]/10 text-[#6C42B8]">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#0B0A0F]">
            Payment Did Not Complete
          </h1>
          <p className="mt-2 text-sm text-[#4A435C]">
            {orderNumber ? (
              <>
                No amount was captured for order{' '}
                <strong className="font-mono text-[#0B0A0F]">{orderNumber}</strong> (any pending
                bank hold auto-refunds within 5–7 business days). Your pickle jars remain reserved so
                you can retry right away.
              </>
            ) : (
              'Your checkout payment was interrupted. You can return to checkout to complete your order.'
            )}
          </p>
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-lg border border-[#6C42B8]/30 bg-[#6C42B8]/10 p-3 text-xs font-medium text-[#6C42B8]">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap justify-center gap-3 pt-1">
          {orderNumber ? (
            <>
              <button
                type="button"
                disabled={retrying}
                onClick={() => void handleRetryPayment()}
                className="inline-flex h-11 items-center gap-2 rounded-md bg-[#6C42B8] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{retrying ? 'Preparing...' : 'Retry UPI / Card Payment'}</span>
              </button>
              <button
                type="button"
                disabled={switchingCod}
                onClick={() => void handleSwitchToCod()}
                className="inline-flex h-11 items-center gap-2 rounded-md border border-[#0B0A0F] px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-60"
              >
                <Truck className="h-4 w-4" />
                <span>{switchingCod ? 'Switching...' : 'Switch to Cash on Delivery'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/checkout')}
              className="inline-flex h-11 items-center gap-2 rounded-md bg-[#6C42B8] px-5 text-sm font-semibold text-[#FAF9F6]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Return to Checkout</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('/shop')}
            className="inline-flex h-11 items-center gap-2 rounded-md border border-[#D8C7FA] px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Back to Shop</span>
          </button>
        </div>
      </div>

      {razorpayModal && (
        <RazorpayGatewayModal
          open={Boolean(razorpayModal)}
          orderNumber={razorpayModal.orderNumber}
          razorpayOrderId={razorpayModal.razorpayOrderId}
          amountPaise={razorpayModal.amountPaise}
          verifying={verifying}
          onSuccess={({ paymentId, signature, method }) =>
            verifyRetryPayment(
              razorpayModal.razorpayOrderId,
              paymentId,
              signature,
              method
            )
          }
          onFail={async (reason) => {
            setRazorpayModal(null);
            setErrorMsg(reason);
          }}
          onDismiss={() => setRazorpayModal(null)}
        />
      )}
    </div>
  );
};
