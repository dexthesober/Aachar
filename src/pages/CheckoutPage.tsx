import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Gift,
  Lock,
  ShieldCheck,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { evaluateCodEligibility } from '../lib/orders/cod-rules';
import { calculateCart, formatINR } from '../lib/pricing';
import { trackStoreEvent } from '../lib/analytics/events';
import { loadRazorpayCheckoutScript } from '../lib/razorpay-client';
import {
  gstinSchema,
  indianPhoneSchema,
  pincodeSchema,
} from '../lib/validations/checkout';
import { buildAuthHeaders, useStore } from '../store/useStore';
import { DeliveryPlaceAutocomplete } from '../components/StoreMap';
import { RazorpayGatewayModal } from '../components/checkout/RazorpayGatewayModal';

const checkoutFormSchema = z
  .object({
    customerName: z.string().trim().min(2, 'Full name is required'),
    customerEmail: z.string().trim().email('Valid email address required'),
    customerPhone: indianPhoneSchema,
    whatsappOptIn: z.boolean(),
    line1: z.string().trim().min(4, 'House / Flat / Street address required'),
    line2: z.string().optional(),
    city: z.string().trim().min(2, 'City is required'),
    state: z.string().trim().min(2, 'State is required'),
    pincode: pincodeSchema,
    saveAddress: z.boolean(),
    billingSameAsShipping: z.boolean(),
    billingFullName: z.string().optional(),
    billingPhone: z.string().optional(),
    billingLine1: z.string().optional(),
    billingCity: z.string().optional(),
    billingState: z.string().optional(),
    billingPincode: z.string().optional(),
    buyerGstin: gstinSchema.optional(),
    shippingMethod: z.enum(['standard', 'express']),
    paymentMethod: z.enum(['razorpay', 'cod']),
    giftMessage: z.string().max(240).optional(),
    hidePricesOnPackingSlip: z.boolean(),
    orderNotes: z.string().max(300).optional(),
    termsAccepted: z.boolean().refine((v) => v === true, {
      message: 'Please accept our Terms & Refund Policy to continue.',
    }),
  })
  .superRefine((vals, ctx) => {
    if (!vals.billingSameAsShipping) {
      if (!vals.billingFullName || vals.billingFullName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['billingFullName'],
          message: 'Billing name is required',
        });
      }
      if (!vals.billingLine1 || vals.billingLine1.trim().length < 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['billingLine1'],
          message: 'Billing street address is required',
        });
      }
      if (!vals.billingCity || vals.billingCity.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['billingCity'],
          message: 'Billing city is required',
        });
      }
      if (!vals.billingState || vals.billingState.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['billingState'],
          message: 'Billing state is required',
        });
      }
      if (!vals.billingPincode || !/^\d{6}$/.test(vals.billingPincode.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['billingPincode'],
          message: 'Valid 6-digit billing pincode required',
        });
      }
    }
  });

type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;

interface SavedAddress {
  id: number;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

interface CheckoutConfig {
  freeShippingThreshold: number;
  standardShippingFee: number;
  expressShippingFee: number;
  codFee: number;
  codMaxLimit: number;
  codConfirmationThreshold: number;
  blockedCodPincodes: string[];
  businessState: string;
  gstInclusive: boolean;
}

interface CheckoutPageProps {
  onNavigate: (path: string) => void;
}

const DRAFT_STORAGE_KEY = 'rana_checkout_draft_v1';

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `chk_${crypto.randomUUID()}`;
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ onNavigate }) => {
  const {
    cart,
    coupon,
    cartGiftWrap,
    cartGiftMessage,
    cartOrderNote,
    user,
    sessionToken,
    setCoupon,
    removeCouponCode,
    revalidateCartOnLoad,
    clearCart,
    pushToast,
  } = useStore();

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [checkoutCfg, setCheckoutCfg] = useState<CheckoutConfig>({
    freeShippingThreshold: 699,
    standardShippingFee: 60,
    expressShippingFee: 130,
    codFee: 40,
    codMaxLimit: 5000,
    codConfirmationThreshold: 2500,
    blockedCodPincodes: ['999001', '799001'],
    businessState: 'Rajasthan',
    gstInclusive: true,
  });
  const [pincodeStatus, setPincodeStatus] = useState<{
    checked: boolean;
    serviceable: boolean;
    standard: number;
    express: number;
    codAvailable: boolean;
    deliveryDays: number;
    regionName?: string;
    message?: string;
  }>({
    checked: false,
    serviceable: true,
    standard: 60,
    express: 130,
    codAvailable: true,
    deliveryDays: 4,
  });

  const [openStep, setOpenStep] = useState<number>(1);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [couponInputText, setCouponInputText] = useState(coupon?.code || '');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [submitErrorBanner, setSubmitErrorBanner] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { idempotencyKey?: string };
        if (parsed.idempotencyKey) return parsed.idempotencyKey;
      }
    } catch {
      // ignore
    }
    return makeIdempotencyKey();
  });

  const [razorpayModal, setRazorpayModal] = useState<{
    orderNumber: string;
    razorpayOrderId: string;
    amountPaise: number;
    keyId: string;
    guestToken: string;
  } | null>(null);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const cartSignatureRef = useRef(
    cart.map((c) => `${c.variantId}:${c.quantity}`).join('|')
  );

  // Restore saved draft safely
  const initialDraft = useMemo(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as Partial<CheckoutFormValues>;
      }
    } catch {
      // ignore
    }
    return {};
  }, []);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    defaultValues: {
      customerName: initialDraft.customerName || user?.name || '',
      customerEmail: initialDraft.customerEmail || user?.email || '',
      customerPhone: initialDraft.customerPhone || user?.phone || '',
      whatsappOptIn: initialDraft.whatsappOptIn ?? false,
      line1: initialDraft.line1 || '',
      line2: initialDraft.line2 || '',
      city: initialDraft.city || '',
      state: initialDraft.state || '',
      pincode: initialDraft.pincode || '',
      saveAddress: false,
      billingSameAsShipping: initialDraft.billingSameAsShipping ?? true,
      billingFullName: initialDraft.billingFullName || '',
      billingPhone: initialDraft.billingPhone || '',
      billingLine1: initialDraft.billingLine1 || '',
      billingCity: initialDraft.billingCity || '',
      billingState: initialDraft.billingState || '',
      billingPincode: initialDraft.billingPincode || '',
      buyerGstin: initialDraft.buyerGstin || '',
      shippingMethod: initialDraft.shippingMethod || 'standard',
      paymentMethod: initialDraft.paymentMethod || 'razorpay',
      giftMessage: initialDraft.giftMessage || cartGiftMessage || '',
      hidePricesOnPackingSlip: initialDraft.hidePricesOnPackingSlip ?? false,
      orderNotes:
        initialDraft.orderNotes ||
        cartOrderNote ||
        (cartGiftWrap ? 'Include traditional gift wrap' : ''),
      termsAccepted: initialDraft.termsAccepted ?? false,
    },
  });

  const watchedValues = watch();
  const watchedShipping = watchedValues.shippingMethod;
  const watchedPayment = watchedValues.paymentMethod;
  const watchedPincode = watchedValues.pincode;
  const watchedState = watchedValues.state;
  const watchedBillingSame = watchedValues.billingSameAsShipping;

  // Reset idempotencyKey whenever cart items/quantities change so edited bag creates a fresh order
  useEffect(() => {
    const sig = cart.map((c) => `${c.variantId}:${c.quantity}`).join('|');
    if (cartSignatureRef.current && sig !== cartSignatureRef.current) {
      setIdempotencyKey(makeIdempotencyKey());
    }
    cartSignatureRef.current = sig;
  }, [cart]);

  // Persist form draft to sessionStorage
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ ...watchedValues, idempotencyKey })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [watchedValues, idempotencyKey]);

  // Revalidate cart prices/stock & fetch store checkout config on mount
  const checkoutTrackedRef = useRef(false);
  useEffect(() => {
    void revalidateCartOnLoad();
    fetch('/api/checkout/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg) setCheckoutCfg(cfg);
      })
      .catch(() => {});
  }, [revalidateCartOnLoad]);

  useEffect(() => {
    if (checkoutTrackedRef.current || cart.length === 0) return;
    checkoutTrackedRef.current = true;
    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    trackStoreEvent(
      'begin_checkout',
      {
        currency: 'INR',
        value: subtotal,
        items: cart.map((c) => ({
          sku: c.sku,
          name: c.name,
          variant: c.weightLabel,
          price: c.price,
          quantity: c.quantity,
        })),
      },
      useStore.getState().cookieConsent
    );
  }, [cart]);

  // Populate user info once restored if fields are still empty
  useEffect(() => {
    if (!user) return;
    if (!watchedValues.customerName) setValue('customerName', user.name);
    if (!watchedValues.customerEmail) setValue('customerEmail', user.email);
    if (!watchedValues.customerPhone && user.phone) setValue('customerPhone', user.phone);
  }, [user, setValue, watchedValues.customerName, watchedValues.customerEmail, watchedValues.customerPhone]);

  // Load saved addresses if logged in
  useEffect(() => {
    if (!sessionToken) return;
    fetch('/api/account/dashboard', {
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.addresses) {
          setSavedAddresses(data.addresses);
          const def =
            (data.addresses as SavedAddress[]).find((a) => a.isDefault) ||
            data.addresses[0];
          if (def && !watchedValues.pincode && !watchedValues.line1) {
            setValue('customerName', def.fullName);
            setValue('customerPhone', def.phone);
            setValue('line1', def.line1);
            setValue('line2', def.line2 || '');
            setValue('city', def.city);
            setValue('state', def.state);
            setValue('pincode', def.pincode);
          }
        }
      })
      .catch(() => {});
  }, [sessionToken]);

  // Autofill & validate pincode serviceability
  useEffect(() => {
    const clean = (watchedPincode || '').replace(/\D/g, '');
    if (clean.length !== 6) {
      setPincodeStatus((prev) => ({ ...prev, checked: false, serviceable: true }));
      return;
    }
    fetch(`/api/pincode/${clean}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const isServiceable = data.serviceable !== false;
        if (isServiceable) {
          if (data.city) setValue('city', data.city);
          if (data.state) setValue('state', data.state);
        }
        setPincodeStatus({
          checked: true,
          serviceable: isServiceable,
          standard: Number(data.standardRate ?? checkoutCfg.standardShippingFee),
          express: Number(data.expressRate ?? checkoutCfg.expressShippingFee),
          codAvailable: Boolean(data.codAvailable ?? true),
          deliveryDays: Number(data.deliveryDays ?? 4),
          regionName: data.regionName,
          message: data.message,
        });
      })
      .catch(() => {});
  }, [watchedPincode, setValue, checkoutCfg.standardShippingFee, checkoutCfg.expressShippingFee]);

  const totals = calculateCart(
    cart.map((c) => ({
      productId: c.productId,
      variantId: c.variantId,
      categoryId: c.categoryId,
      unitPrice: c.price,
      mrp: c.mrp,
      quantity: c.quantity,
      gstRate: c.gstRate,
    })),
    coupon ? { ...coupon, active: coupon.active ?? true } : null,
    {
      pincode: watchedPincode,
      state: watchedState,
      standardRate: pincodeStatus.standard,
      expressRate: pincodeStatus.express,
      deliveryDays: pincodeStatus.deliveryDays,
      serviceable: pincodeStatus.serviceable,
      codAvailable: pincodeStatus.codAvailable,
    },
    watchedPayment,
    {
      shippingMethod: watchedShipping,
      settings: {
        freeShippingThreshold: checkoutCfg.freeShippingThreshold,
        standardShippingFee: checkoutCfg.standardShippingFee,
        expressShippingFee: checkoutCfg.expressShippingFee,
        codFee: checkoutCfg.codFee,
        codMaxLimit: checkoutCfg.codMaxLimit,
        businessState: checkoutCfg.businessState,
        gstInclusive: checkoutCfg.gstInclusive,
      },
    }
  );

  const codEligibility = evaluateCodEligibility({
    pincode: watchedPincode,
    netAmountRupees: Math.max(0, totals.subtotal - totals.couponDiscount),
    codMaxLimit: checkoutCfg.codMaxLimit,
    codConfirmationThreshold: checkoutCfg.codConfirmationThreshold,
    serviceable: pincodeStatus.serviceable,
    codAvailableByZone: pincodeStatus.codAvailable,
    blockedCodPincodes: checkoutCfg.blockedCodPincodes,
  });

  const codDisabled = !codEligibility.eligible;

  useEffect(() => {
    if (watchedPayment === 'cod' && codDisabled) {
      setValue('paymentMethod', 'razorpay');
    }
  }, [watchedPayment, codDisabled, setValue]);

  const standardEtaLabel = useMemo(() => {
    const d = new Date(Date.now() + pincodeStatus.deliveryDays * 86400000);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }, [pincodeStatus.deliveryDays]);

  const expressEtaLabel = useMemo(() => {
    const d = new Date(Date.now() + Math.max(1, pincodeStatus.deliveryDays - 1) * 86400000);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }, [pincodeStatus.deliveryDays]);

  if (cart.length === 0 && !razorpayModal) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-serif text-3xl font-bold text-[#0B0A0F]">Your Bag Is Empty</h1>
        <p className="mt-2 text-sm text-[#4A435C]">
          Add at least one jar of homemade pickle before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="mt-6 h-11 rounded-md bg-[#6C42B8] px-6 text-sm font-semibold text-[#FAF9F6]"
        >
          Shop Pickles
        </button>
      </div>
    );
  }

  const handleApplyCoupon = async () => {
    const code = couponInputText.trim().toUpperCase();
    if (!code) return;
    setCouponBusy(true);
    setCouponError('');
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          code,
          email: watchedValues.customerEmail || undefined,
          items: cart.map((c) => ({
            productId: c.productId,
            variantId: c.variantId,
            categoryId: c.categoryId,
            unitPrice: c.price,
            mrp: c.mrp,
            quantity: c.quantity,
            gstRate: c.gstRate,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setCouponError(data.reason || data.error || 'Coupon not applicable.');
        return;
      }
      setCoupon(data.coupon);
      await fetch('/api/cart/coupon', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ code: data.coupon.code }),
      }).catch(() => {});
      pushToast(`Coupon ${data.coupon.code} applied!`, 'success');
    } catch {
      setCouponError('Unable to validate coupon right now.');
    } finally {
      setCouponBusy(false);
    }
  };

  const verifyRazorpayPayment = async (
    orderNumber: string,
    razorpayOrderId: string,
    paymentId: string,
    signature: string,
    method: string,
    guestToken: string
  ) => {
    setVerifyingPayment(true);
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
      if (res.ok) {
        try {
          window.sessionStorage.setItem(`rana_guest_token_${orderNumber}`, guestToken);
          window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // ignore
        }
        await clearCart();
        setRazorpayModal(null);
        onNavigate(
          `/order/success/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(guestToken)}`
        );
      } else {
        pushToast(data.error || 'Payment verification failed.', 'error');
        onNavigate(
          `/order/failure?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(
            guestToken
          )}`
        );
      }
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleFailRazorpay = async (
    orderNumber: string,
    guestToken: string,
    reason: string
  ) => {
    await fetch('/api/orders/payment-failed', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        orderNumber,
        failureReason: reason,
        guestToken,
      }),
    }).catch(() => {});
    try {
      window.sessionStorage.setItem(`rana_guest_token_${orderNumber}`, guestToken);
    } catch {
      // ignore
    }
    setRazorpayModal(null);
    onNavigate(
      `/order/failure?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(
        guestToken
      )}`
    );
  };

  const onInvalidSubmit = (errs: FieldErrors<CheckoutFormValues>) => {
    const firstKey = Object.keys(errs)[0] as keyof CheckoutFormValues | undefined;
    if (!firstKey) return;
    if (['customerName', 'customerPhone', 'customerEmail'].includes(firstKey)) {
      setOpenStep(1);
    } else if (
      [
        'pincode',
        'city',
        'line1',
        'state',
        'buyerGstin',
        'billingFullName',
        'billingLine1',
        'billingCity',
        'billingState',
        'billingPincode',
      ].includes(firstKey)
    ) {
      setOpenStep(2);
    } else if (firstKey === 'shippingMethod') {
      setOpenStep(3);
    } else if (firstKey === 'paymentMethod') {
      setOpenStep(4);
    } else {
      setOpenStep(5);
    }
    const firstErrMsg = errs[firstKey]?.message;
    setSubmitErrorBanner(String(firstErrMsg || 'Please complete all highlighted fields.'));
    setTimeout(() => {
      setFocus(firstKey);
    }, 60);
  };

  const onSubmit = async (values: CheckoutFormValues) => {
    if (!pincodeStatus.serviceable) {
      setOpenStep(2);
      setSubmitErrorBanner(`Delivery is unavailable for pincode ${values.pincode}.`);
      setFocus('pincode');
      return;
    }

    setSubmitErrorBanner('');
    setSubmitting(true);
    try {
      // Revalidate live stock/price right before submitting
      await revalidateCartOnLoad();

      const res = await fetch('/api/orders/checkout', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          idempotencyKey,
          customerName: values.customerName,
          customerEmail: values.customerEmail,
          customerPhone: values.customerPhone,
          whatsappOptIn: values.whatsappOptIn,
          shippingAddress: {
            fullName: values.customerName,
            phone: values.customerPhone,
            line1: values.line1,
            line2: values.line2 || '',
            city: values.city,
            state: values.state,
            pincode: values.pincode,
            country: 'India',
          },
          billingSameAsShipping: values.billingSameAsShipping,
          billingAddress: values.billingSameAsShipping
            ? null
            : {
                fullName: values.billingFullName || values.customerName,
                phone: values.billingPhone || values.customerPhone,
                line1: values.billingLine1 || values.line1,
                line2: '',
                city: values.billingCity || values.city,
                state: values.billingState || values.state,
                pincode: values.billingPincode || values.pincode,
                country: 'India',
              },
          buyerGstin: values.buyerGstin || '',
          saveAddress: values.saveAddress,
          shippingMethod: values.shippingMethod,
          paymentMethod: values.paymentMethod,
          couponCode: coupon?.code || null,
          giftMessage: values.giftMessage || '',
          hidePricesOnPackingSlip: values.hidePricesOnPackingSlip,
          orderNotes: values.orderNotes || '',
          termsAccepted: true,
          items: useStore.getState().cart.map((c) => ({
            productId: c.productId,
            variantId: c.variantId,
            quantity: c.quantity,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitErrorBanner(data.error || 'Checkout failed. Please review your details.');
        pushToast(data.error || 'Checkout failed.', 'error');
        return;
      }

      const guestToken = String(data.guestToken || '');
      try {
        window.sessionStorage.setItem(`rana_guest_token_${data.order.orderNumber}`, guestToken);
      } catch {
        // ignore
      }

      if (values.paymentMethod === 'cod') {
        try {
          window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // ignore
        }
        await clearCart();
        onNavigate(
          `/order/success/${encodeURIComponent(data.order.orderNumber)}?token=${encodeURIComponent(
            guestToken
          )}`
        );
        return;
      }

      const rzp = data.razorpay;
      if (!rzp) {
        setSubmitErrorBanner('Missing Razorpay order details.');
        return;
      }

      if (!rzp.isTestMode) {
        const loaded = await loadRazorpayCheckoutScript();
        if (loaded && (window as unknown as { Razorpay?: unknown }).Razorpay) {
          const RazorpayCtor = (window as unknown as {
            Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
          }).Razorpay;
          const rzpInstance = new RazorpayCtor({
            key: rzp.keyId,
            amount: rzp.amountPaise,
            currency: 'INR',
            name: 'Rana Aachar Foods',
            description: `Order ${data.order.orderNumber}`,
            order_id: rzp.orderId,
            prefill: {
              name: values.customerName,
              email: values.customerEmail,
              contact: values.customerPhone,
            },
            theme: { color: '#6C42B8' },
            handler: async (resp: Record<string, string>) => {
              await verifyRazorpayPayment(
                data.order.orderNumber,
                rzp.orderId,
                resp.razorpay_payment_id,
                resp.razorpay_signature,
                'razorpay',
                guestToken
              );
            },
            modal: {
              ondismiss: () => {
                void handleFailRazorpay(
                  data.order.orderNumber,
                  guestToken,
                  'Customer dismissed payment window.'
                );
              },
            },
          });
          rzpInstance.open();
          return;
        }
      }

      // Test-mode modal fallback (when RAZORPAY_KEY_ID is not live or script offline)
      setRazorpayModal({
        orderNumber: data.order.orderNumber,
        razorpayOrderId: rzp.orderId,
        amountPaise: rzp.amountPaise,
        keyId: rzp.keyId,
        guestToken,
      });
    } catch {
      setSubmitErrorBanner('Network error while connecting to checkout. Please try again.');
      pushToast('Network error during checkout.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const stepsMeta = [
    { id: 1, label: 'Contact', summary: watchedValues.customerPhone ? `+91 ${watchedValues.customerPhone}` : 'Email & Phone' },
    { id: 2, label: 'Address', summary: watchedValues.city ? `${watchedValues.city} ${watchedValues.pincode}` : 'Delivery & GSTIN' },
    { id: 3, label: 'Shipping', summary: watchedShipping === 'express' ? 'Express Air' : 'Standard' },
    { id: 4, label: 'Payment', summary: watchedPayment === 'cod' ? 'Cash on Delivery' : 'Razorpay UPI/Card' },
    { id: 5, label: 'Review', summary: 'Gift & Confirm' },
  ];

  const totalJars = cart.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-6 sm:py-10 lg:px-8 lg:pb-12 overflow-x-clip">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-serif text-2xl font-bold text-[#0B0A0F] sm:text-3xl">
          Secure Pantry Checkout
        </h1>
        <p className="font-mono text-xs text-[#6C42B8]">
          {totalJars} {totalJars === 1 ? 'jar' : 'jars'} · GST Invoice Included
        </p>
      </div>

      {/* Progress Indicator */}
      <nav aria-label="Checkout progress" className="mb-6">
        <ol className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {stepsMeta.map((step) => {
            const active = openStep === step.id;
            const completed = openStep > step.id;
            return (
              <li key={step.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => setOpenStep(step.id)}
                  className={`flex w-full min-w-0 overflow-hidden flex-col items-start rounded-lg border px-1.5 py-2 sm:px-2.5 text-left transition ${
                    active
                      ? 'border-[#6C42B8] bg-white shadow-xs'
                      : completed
                      ? 'border-[#6C42B8]/35 bg-[#6C42B8]/5'
                      : 'border-[#D8C7FA] bg-[#FAF9F6]'
                  }`}
                >
                  <span className="flex w-full min-w-0 items-center gap-1 sm:gap-1.5 font-mono text-[9px] sm:text-[10px] font-bold uppercase text-[#4A435C]">
                    <span
                      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] sm:text-[10px] ${
                        active
                          ? 'bg-[#6C42B8] text-white'
                          : completed
                          ? 'bg-[#6C42B8] text-white'
                          : 'bg-[#D8C7FA] text-[#0B0A0F]'
                      }`}
                    >
                      {completed ? <Check className="h-2.5 w-2.5" /> : step.id}
                    </span>
                    <span className="min-w-0 truncate">{step.label}</span>
                  </span>
                  <span className="mt-0.5 hidden truncate text-[11px] text-[#4A435C] sm:block w-full">
                    {step.summary}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Mobile Collapsible Order Summary Accordion */}
      <div className="mb-5 rounded-xl border border-[#D8C7FA] bg-white lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSummaryOpen((o) => !o)}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-[#0B0A0F]">
            <span>
              {mobileSummaryOpen ? 'Hide' : 'Show'} Order Summary ({totalJars}{' '}
              {totalJars === 1 ? 'jar' : 'jars'})
            </span>
            {mobileSummaryOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
          <span className="font-mono text-base font-bold text-[#0B0A0F] tabular-nums">
            {formatINR(totals.totalAmount)}
          </span>
        </button>
        {mobileSummaryOpen && (
          <div className="border-t border-[#D8C7FA] px-4 py-3 text-xs space-y-2">
            {cart.map((item) => (
              <div key={item.variantId} className="flex justify-between gap-2">
                <span className="truncate text-[#0B0A0F]">
                  {item.name} ({item.weightLabel}) × {item.quantity}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(item.price * item.quantity)}
                </span>
              </div>
            ))}
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-[#6C42B8]">
                <span>Coupon ({coupon?.code})</span>
                <span className="font-mono">-{formatINR(totals.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#4A435C]">
              <span>Shipping</span>
              <span className="font-mono">
                {totals.shippingFee === 0 ? 'FREE' : formatINR(totals.shippingFee)}
              </span>
            </div>
            {totals.codFee > 0 && (
              <div className="flex justify-between text-[#4A435C]">
                <span>COD Fee</span>
                <span className="font-mono">{formatINR(totals.codFee)}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {submitErrorBanner && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-lg border border-[#6C42B8]/40 bg-[#6C42B8]/10 p-3.5 text-xs font-medium text-[#4C2889]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#6C42B8]" />
          <span>{submitErrorBanner}</span>
        </div>
      )}

      <form
        id="rana-checkout-form"
        onSubmit={handleSubmit(onSubmit, onInvalidSubmit)}
        className="grid gap-8 lg:grid-cols-12"
      >
        <div className="lg:col-span-7 min-w-0 space-y-4">
          {!user && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D8C7FA] bg-[#F4F1EB]/70 px-4 py-3 text-xs">
              <span className="text-[#4A435C]">
                Already have a Rana Aachar pantry account?
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/login?callbackUrl=%2Fcheckout')}
                className="font-semibold text-[#6C42B8] underline"
              >
                Sign in for saved addresses
              </button>
            </div>
          )}

          {/* STEP 1: Contact */}
          <section className="rounded-xl border border-[#D8C7FA] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenStep(1)}
              className="flex w-full items-center justify-between px-5 py-4 text-left"
            >
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                  1. Contact Details
                </h2>
                {openStep !== 1 && watchedValues.customerEmail && (
                  <p className="text-xs text-[#4A435C]">
                    {watchedValues.customerName} · +91 {watchedValues.customerPhone} ·{' '}
                    {watchedValues.customerEmail}
                  </p>
                )}
              </div>
              <span className="text-xs font-semibold text-[#6C42B8]">
                {openStep === 1 ? 'Editing' : 'Edit'}
              </span>
            </button>

            <div className={openStep === 1 ? 'border-t border-[#F4F1EB] px-5 pb-5 pt-4 space-y-4' : 'hidden'}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="chk-name" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    Full Name *
                  </label>
                  <input
                    id="chk-name"
                    autoComplete="name"
                    aria-invalid={Boolean(errors.customerName)}
                    {...register('customerName')}
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                  {errors.customerName && (
                    <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                      {errors.customerName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-phone" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    10-Digit Mobile Number *
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="9829044112"
                    aria-invalid={Boolean(errors.customerPhone)}
                    {...register('customerPhone')}
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm"
                  />
                  {errors.customerPhone && (
                    <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                      {errors.customerPhone.message}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="chk-email" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    Email Address (Tax Invoice & Tracking) *
                  </label>
                  <input
                    id="chk-email"
                    type="email"
                    autoComplete="email"
                    aria-invalid={Boolean(errors.customerEmail)}
                    {...register('customerEmail')}
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                  {errors.customerEmail && (
                    <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                      {errors.customerEmail.message}
                    </p>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#252130] cursor-pointer">
                <input
                  type="checkbox"
                  {...register('whatsappOptIn')}
                  className="h-4 w-4 rounded accent-[#6C42B8]"
                />
                <span>Send dispatch & courier tracking updates on WhatsApp</span>
              </label>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setOpenStep(2)}
                  className="h-10 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
                >
                  Continue to Address
                </button>
              </div>
            </div>
          </section>

          {/* STEP 2: Delivery & Billing Address */}
          <section className="rounded-xl border border-[#D8C7FA] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenStep(2)}
              className="flex w-full items-center justify-between px-5 py-4 text-left"
            >
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                  2. Delivery & Billing Address
                </h2>
                {openStep !== 2 && watchedValues.line1 && (
                  <p className="text-xs text-[#4A435C] truncate max-w-md">
                    {watchedValues.line1}, {watchedValues.city}, {watchedValues.state} —{' '}
                    {watchedValues.pincode}
                  </p>
                )}
              </div>
              <span className="text-xs font-semibold text-[#6C42B8]">
                {openStep === 2 ? 'Editing' : 'Edit'}
              </span>
            </button>

            <div className={openStep === 2 ? 'border-t border-[#F4F1EB] px-5 pb-5 pt-4 space-y-4' : 'hidden'}>
              {savedAddresses.length > 0 && (
                <div className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3">
                  <p className="text-xs font-semibold text-[#0B0A0F] mb-2">
                    Pick a Saved Address
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setValue('customerName', addr.fullName);
                          setValue('customerPhone', addr.phone);
                          setValue('line1', addr.line1);
                          setValue('line2', addr.line2 || '');
                          setValue('city', addr.city);
                          setValue('state', addr.state);
                          setValue('pincode', addr.pincode);
                        }}
                        className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2 text-left text-xs hover:border-[#6C42B8]"
                      >
                        <span className="font-semibold text-[#0B0A0F]">{addr.label}</span> ·{' '}
                        <span className="text-[#4A435C]">
                          {addr.city} ({addr.pincode})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mapsApiKey && (
                <div className="space-y-1">
                  <p className="text-xs text-[#4A435C]">Quick Fill With Google Places</p>
                  <DeliveryPlaceAutocomplete
                    onSelectAddress={(formatted) => {
                      setValue('line1', formatted);
                    }}
                  />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="chk-pincode" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    6-Digit Pincode (Auto-fills City & State) *
                  </label>
                  <input
                    id="chk-pincode"
                    maxLength={6}
                    inputMode="numeric"
                    placeholder="302001"
                    aria-invalid={Boolean(errors.pincode) || !pincodeStatus.serviceable}
                    {...register('pincode')}
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm"
                  />
                  {errors.pincode && (
                    <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                      {errors.pincode.message}
                    </p>
                  )}
                  {pincodeStatus.checked && !pincodeStatus.serviceable && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-[#6C42B8]">
                      Delivery is unavailable for pincode {watchedPincode}. Try another address.
                    </p>
                  )}
                  {pincodeStatus.checked && pincodeStatus.serviceable && pincodeStatus.regionName && (
                    <p className="mt-1 text-[11px] font-medium text-[#6C42B8]">
                      Serviceable: {pincodeStatus.regionName} (Est. {pincodeStatus.deliveryDays} days)
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-city" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    City *
                  </label>
                  <input
                    id="chk-city"
                    aria-invalid={Boolean(errors.city)}
                    {...register('city')}
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                  {errors.city && (
                    <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                      {errors.city.message}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="chk-line1" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    Flat / House No., Building, Street *
                  </label>
                  <input
                    id="chk-line1"
                    aria-invalid={Boolean(errors.line1)}
                    {...register('line1')}
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                  {errors.line1 && (
                    <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                      {errors.line1.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-line2" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    Landmark / Locality (optional)
                  </label>
                  <input
                    id="chk-line2"
                    {...register('line2')}
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="chk-state" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    State *
                  </label>
                  <input
                    id="chk-state"
                    aria-invalid={Boolean(errors.state)}
                    {...register('state')}
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                  {errors.state && (
                    <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                      {errors.state.message}
                    </p>
                  )}
                </div>
              </div>

              {user && (
                <label className="flex items-center gap-2 text-xs text-[#252130] cursor-pointer">
                  <input
                    type="checkbox"
                    {...register('saveAddress')}
                    className="h-4 w-4 rounded accent-[#6C42B8]"
                  />
                  <span>Save this delivery address to my address book</span>
                </label>
              )}

              {/* Billing Address Toggle & Buyer GSTIN */}
              <div className="border-t border-[#F4F1EB] pt-3 space-y-3">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#0B0A0F] cursor-pointer">
                  <input
                    type="checkbox"
                    {...register('billingSameAsShipping')}
                    className="h-4 w-4 rounded accent-[#6C42B8]"
                  />
                  <span>Billing address is same as delivery address</span>
                </label>

                {!watchedBillingSame && (
                  <div className="grid gap-3 rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="chk-bill-name" className="block text-xs font-semibold mb-1">
                        Billing Name / Company *
                      </label>
                      <input
                        id="chk-bill-name"
                        {...register('billingFullName')}
                        className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-xs"
                      />
                      {errors.billingFullName && (
                        <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                          {errors.billingFullName.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="chk-bill-pin" className="block text-xs font-semibold mb-1">
                        Billing Pincode *
                      </label>
                      <input
                        id="chk-bill-pin"
                        maxLength={6}
                        inputMode="numeric"
                        {...register('billingPincode')}
                        className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 font-mono text-xs"
                      />
                      {errors.billingPincode && (
                        <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                          {errors.billingPincode.message}
                        </p>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="chk-bill-line1" className="block text-xs font-semibold mb-1">
                        Billing Address Line *
                      </label>
                      <input
                        id="chk-bill-line1"
                        {...register('billingLine1')}
                        className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-xs"
                      />
                      {errors.billingLine1 && (
                        <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                          {errors.billingLine1.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="chk-bill-city" className="block text-xs font-semibold mb-1">
                        Billing City *
                      </label>
                      <input
                        id="chk-bill-city"
                        {...register('billingCity')}
                        className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-xs"
                      />
                      {errors.billingCity && (
                        <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                          {errors.billingCity.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="chk-bill-state" className="block text-xs font-semibold mb-1">
                        Billing State *
                      </label>
                      <input
                        id="chk-bill-state"
                        {...register('billingState')}
                        className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-xs"
                      />
                      {errors.billingState && (
                        <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                          {errors.billingState.message}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="chk-gstin" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    Buyer GSTIN for B2B Tax Credit Invoice (optional)
                  </label>
                  <input
                    id="chk-gstin"
                    maxLength={15}
                    placeholder="08AABCR4921M1Z5"
                    {...register('buyerGstin')}
                    className="h-10 w-full max-w-xs rounded-md border border-[#D8C7FA] px-3 font-mono text-xs uppercase"
                  />
                  {errors.buyerGstin && (
                    <p role="alert" className="mt-1 text-xs text-[#6C42B8]">
                      {errors.buyerGstin.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setOpenStep(3)}
                  className="h-10 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
                >
                  Continue to Shipping
                </button>
              </div>
            </div>
          </section>

          {/* STEP 3: Shipping Method */}
          <section className="rounded-xl border border-[#D8C7FA] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenStep(3)}
              className="flex w-full items-center justify-between px-5 py-4 text-left"
            >
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                  3. Shipping Method
                </h2>
                {openStep !== 3 && (
                  <p className="text-xs text-[#4A435C]">
                    {watchedShipping === 'express'
                      ? `BlueDart Air Express · Est. ${expressEtaLabel}`
                      : `Standard Surface · Est. ${standardEtaLabel}`}
                  </p>
                )}
              </div>
              <span className="text-xs font-semibold text-[#6C42B8]">
                {openStep === 3 ? 'Editing' : 'Edit'}
              </span>
            </button>

            <div className={openStep === 3 ? 'border-t border-[#F4F1EB] px-5 pb-5 pt-4 space-y-4' : 'hidden'}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#D8C7FA] p-4 hover:bg-[#FAF9F6]">
                  <input
                    type="radio"
                    value="standard"
                    {...register('shippingMethod')}
                    className="mt-1 accent-[#6C42B8]"
                  />
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-[#0B0A0F]">
                      Standard Surface (Shiprocket)
                    </p>
                    <p className="text-[#4A435C]">Est. delivery by {standardEtaLabel}</p>
                    <p className="font-mono font-semibold text-[#6C42B8]">
                      {totals.freeShippingUnlocked
                        ? 'FREE (Unlocked)'
                        : formatINR(pincodeStatus.standard)}
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#D8C7FA] p-4 hover:bg-[#FAF9F6]">
                  <input
                    type="radio"
                    value="express"
                    {...register('shippingMethod')}
                    className="mt-1 accent-[#6C42B8]"
                  />
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-[#0B0A0F]">
                      BlueDart Air Express
                    </p>
                    <p className="text-[#4A435C]">Priority dispatch · Est. {expressEtaLabel}</p>
                    <p className="font-mono font-semibold text-[#0B0A0F]">
                      {formatINR(pincodeStatus.express)}
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setOpenStep(4)}
                  className="h-10 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
                >
                  Continue to Payment
                </button>
              </div>
            </div>
          </section>

          {/* STEP 4: Payment Method */}
          <section className="rounded-xl border border-[#D8C7FA] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenStep(4)}
              className="flex w-full items-center justify-between px-5 py-4 text-left"
            >
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                  4. Payment Method
                </h2>
                {openStep !== 4 && (
                  <p className="text-xs text-[#4A435C]">
                    {watchedPayment === 'cod'
                      ? `Cash on Delivery (+₹${checkoutCfg.codFee})`
                      : 'Razorpay (UPI, Cards, NetBanking, Wallets)'}
                  </p>
                )}
              </div>
              <span className="text-xs font-semibold text-[#6C42B8]">
                {openStep === 4 ? 'Editing' : 'Edit'}
              </span>
            </button>

            <div className={openStep === 4 ? 'border-t border-[#F4F1EB] px-5 pb-5 pt-4 space-y-4' : 'hidden'}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#D8C7FA] p-4 hover:bg-[#FAF9F6]">
                  <input
                    type="radio"
                    value="razorpay"
                    {...register('paymentMethod')}
                    className="mt-1 accent-[#6C42B8]"
                  />
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-[#0B0A0F] flex items-center gap-1.5">
                      <CreditCard className="h-3.5 w-3.5 text-[#6C42B8]" />
                      <span>UPI / Cards / NetBanking</span>
                    </p>
                    <p className="text-[#4A435C]">GPay, PhonePe, Paytm, Visa/RuPay · Zero extra fee</p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 rounded-lg border border-[#D8C7FA] p-4 ${
                    !codDisabled ? 'cursor-pointer hover:bg-[#FAF9F6]' : 'cursor-not-allowed opacity-60'
                  }`}
                >
                  <input
                    type="radio"
                    value="cod"
                    disabled={codDisabled}
                    {...register('paymentMethod')}
                    className="mt-1 accent-[#6C42B8]"
                  />
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-[#0B0A0F] flex items-center gap-1.5">
                      <Truck className="h-3.5 w-3.5 text-[#B896FA]" />
                      <span>Cash on Delivery (COD)</span>
                    </p>
                    <p className="text-[#4A435C]">
                      +₹{checkoutCfg.codFee} COD collection charge (Max {formatINR(checkoutCfg.codMaxLimit)})
                    </p>
                  </div>
                </label>
              </div>

              {codDisabled && codEligibility.reason && (
                <p role="note" className="flex items-start gap-1.5 text-xs font-medium text-[#6C42B8]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{codEligibility.reason}</span>
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setOpenStep(5)}
                  className="h-10 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
                >
                  Continue to Gift & Review
                </button>
              </div>
            </div>
          </section>

          {/* STEP 5: Gift Options, Notes & Terms Review */}
          <section className="rounded-xl border border-[#D8C7FA] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenStep(5)}
              className="flex w-full items-center justify-between px-5 py-4 text-left"
            >
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                  5. Gift Options, Notes & Final Review
                </h2>
              </div>
              <span className="text-xs font-semibold text-[#6C42B8]">
                {openStep === 5 ? 'Editing' : 'Edit'}
              </span>
            </button>

            <div className={openStep === 5 ? 'border-t border-[#F4F1EB] px-5 pb-5 pt-4 space-y-4' : 'hidden'}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="chk-gift" className="flex items-center gap-1.5 text-xs font-semibold text-[#0B0A0F] mb-1">
                    <Gift className="h-3.5 w-3.5 text-[#6C42B8]" />
                    <span>Handwritten Gift Note (optional)</span>
                  </label>
                  <input
                    id="chk-gift"
                    {...register('giftMessage')}
                    placeholder="Warm wishes from Jaipur..."
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="chk-notes" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                    Delivery / Packing Instructions
                  </label>
                  <input
                    id="chk-notes"
                    {...register('orderNotes')}
                    placeholder="e.g. Flight travel seal preferred"
                    className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#252130] cursor-pointer">
                <input
                  type="checkbox"
                  {...register('hidePricesOnPackingSlip')}
                  className="h-4 w-4 rounded accent-[#6C42B8]"
                />
                <span>Sending as a gift? Hide item prices on the box packing slip</span>
              </label>

              <div className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3.5">
                <label className="flex items-start gap-2.5 text-xs text-[#0B0A0F] cursor-pointer">
                  <input
                    id="chk-terms"
                    type="checkbox"
                    aria-invalid={Boolean(errors.termsAccepted)}
                    {...register('termsAccepted')}
                    className="mt-0.5 h-4 w-4 rounded accent-[#6C42B8]"
                  />
                  <span>
                    I confirm my delivery details and accept the Rana Aachar{' '}
                    <a
                      href="/policies/terms"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('/policies/terms');
                      }}
                      className="font-semibold text-[#6C42B8] underline"
                    >
                      Terms of Sale
                    </a>{' '}
                    &amp;{' '}
                    <a
                      href="/policies/returns"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('/policies/returns');
                      }}
                      className="font-semibold text-[#6C42B8] underline"
                    >
                      Damage / Refund Policy
                    </a>
                    .
                  </span>
                </label>
                {errors.termsAccepted && (
                  <p role="alert" className="mt-1.5 text-xs font-semibold text-[#6C42B8]">
                    {errors.termsAccepted.message}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Desktop Sticky Order Summary Sidebar */}
        <div className="lg:col-span-5 min-w-0">
          <div className="sticky top-24 rounded-xl border border-[#D8C7FA] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">
                Order Summary ({totalJars} {totalJars === 1 ? 'jar' : 'jars'})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/cart')}
                className="text-xs font-semibold text-[#6C42B8] underline"
              >
                Edit Bag
              </button>
            </div>

            <ul className="divide-y divide-[#F4F1EB] text-sm max-h-60 overflow-y-auto pr-1">
              {cart.map((item) => (
                <li key={item.variantId} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-serif font-semibold text-[#0B0A0F] truncate">{item.name}</p>
                    <p className="text-xs text-[#4A435C]">
                      {item.weightLabel} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-[#0B0A0F] tabular-nums shrink-0">
                    {formatINR(item.price * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            {/* Inline Coupon Field */}
            <div className="border-t border-[#F4F1EB] pt-3 space-y-2">
              {coupon ? (
                <div className="flex items-center justify-between rounded-lg border border-[#6C42B8]/30 bg-[#6C42B8]/10 px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#3B1F73]">
                    <Tag className="h-3.5 w-3.5" />
                    <span className="font-mono">{coupon.code}</span> applied
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void removeCouponCode();
                      setCouponInputText('');
                    }}
                    aria-label="Remove coupon"
                    className="inline-flex items-center gap-1 text-[#6C42B8] font-semibold"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={couponInputText}
                    onChange={(e) => setCouponInputText(e.target.value.toUpperCase())}
                    placeholder="Coupon code (e.g. RANA10)"
                    aria-label="Coupon code"
                    className="h-10 min-w-0 flex-1 rounded-md border border-[#D8C7FA] px-3 font-mono text-xs uppercase"
                  />
                  <button
                    type="button"
                    disabled={couponBusy}
                    onClick={() => void handleApplyCoupon()}
                    className="h-10 shrink-0 rounded-md border border-[#0B0A0F] px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-50"
                  >
                    {couponBusy ? '...' : 'Apply'}
                  </button>
                </div>
              )}
              {couponError && (
                <p role="alert" className="text-xs text-[#6C42B8]">
                  {couponError}
                </p>
              )}
            </div>

            <div className="space-y-2 border-t border-[#D8C7FA] pt-4 text-sm text-[#4A435C] tabular-nums">
              {totals.productDiscount > 0 && (
                <div className="flex justify-between text-[#6C42B8]">
                  <span>MRP Total</span>
                  <span className="font-mono line-through">{formatINR(totals.mrpTotal)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono text-[#0B0A0F]">{formatINR(totals.subtotal)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-[#6C42B8]">
                  <span>Coupon ({coupon?.code})</span>
                  <span className="font-mono">-{formatINR(totals.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs">
                <span>Taxable Value</span>
                <span className="font-mono">{formatINR(totals.taxableValue)}</span>
              </div>
              {totals.isIntraState === true ? (
                <>
                  <div className="flex justify-between text-xs">
                    <span>Includes CGST ({checkoutCfg.businessState})</span>
                    <span className="font-mono">{formatINR(totals.cgstAmount)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span>Includes SGST ({checkoutCfg.businessState})</span>
                    <span className="font-mono">{formatINR(totals.sgstAmount)}</span>
                  </div>
                </>
              ) : totals.isIntraState === false ? (
                <div className="flex justify-between text-xs">
                  <span>Includes IGST ({watchedState})</span>
                  <span className="font-mono">{formatINR(totals.igstAmount)}</span>
                </div>
              ) : (
                <div className="flex justify-between text-xs">
                  <span>Includes GST (CGST + SGST / IGST)</span>
                  <span className="font-mono">{formatINR(totals.gstAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Shipping ({watchedShipping === 'express' ? 'Express' : 'Standard'})</span>
                <span className="font-mono">
                  {totals.shippingFee === 0 ? 'FREE' : formatINR(totals.shippingFee)}
                </span>
              </div>
              {totals.codFee > 0 && (
                <div className="flex justify-between">
                  <span>COD Handling Fee</span>
                  <span className="font-mono">{formatINR(totals.codFee)}</span>
                </div>
              )}
              {totals.totalSavings > 0 && (
                <div className="flex justify-between rounded bg-[#6C42B8]/10 px-2.5 py-1.5 text-xs font-semibold text-[#6C42B8]">
                  <span>Total Savings</span>
                  <span className="font-mono">{formatINR(totals.totalSavings)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#D8C7FA] pt-3 text-lg font-bold text-[#0B0A0F]">
                <span>Grand Total</span>
                <span className="font-mono">{formatINR(totals.totalAmount)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !pincodeStatus.serviceable}
              className="hidden lg:inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Placing Order...'
                  : watchedPayment === 'cod'
                  ? `Place COD Order (${formatINR(totals.totalAmount)})`
                  : `Pay ${formatINR(totals.totalAmount)} Securely`}
              </span>
            </button>

            <p className="flex items-center justify-center gap-1.5 text-xs text-[#4A435C]">
              <ShieldCheck className="h-4 w-4 text-[#6C42B8]" />
              <span>FSSAI 12224027000814 · Double-Sealed Glass Jars</span>
            </p>
          </div>
        </div>
      </form>

      {/* Compact Sticky Mobile Checkout Bar (<= 15% viewport height) */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#D8C7FA] bg-[#FAF9F6]/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-[#4A435C]">Total Payable</p>
            <p className="font-mono text-base font-bold text-[#0B0A0F] tabular-nums">
              {formatINR(totals.totalAmount)}
            </p>
          </div>
          <button
            type="submit"
            form="rana-checkout-form"
            disabled={submitting || !pincodeStatus.serviceable}
            className="inline-flex h-11 flex-1 max-w-[230px] items-center justify-center gap-1.5 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>
              {submitting
                ? 'Processing...'
                : watchedPayment === 'cod'
                ? 'Place COD Order'
                : `Pay ${formatINR(totals.totalAmount)}`}
            </span>
          </button>
        </div>
      </div>

      {razorpayModal && (
        <RazorpayGatewayModal
          open={Boolean(razorpayModal)}
          orderNumber={razorpayModal.orderNumber}
          razorpayOrderId={razorpayModal.razorpayOrderId}
          amountPaise={razorpayModal.amountPaise}
          verifying={verifyingPayment}
          onSuccess={({ paymentId, signature, method }) =>
            verifyRazorpayPayment(
              razorpayModal.orderNumber,
              razorpayModal.razorpayOrderId,
              paymentId,
              signature,
              method,
              razorpayModal.guestToken
            )
          }
          onFail={(reason) =>
            handleFailRazorpay(
              razorpayModal.orderNumber,
              razorpayModal.guestToken,
              reason
            )
          }
          onDismiss={() =>
            void handleFailRazorpay(
              razorpayModal.orderNumber,
              razorpayModal.guestToken,
              'Customer dismissed payment window.'
            )
          }
        />
      )}
    </div>
  );
};
