import { formatINR } from '../pricing/engine.ts';

export interface CodEligibilityInput {
  pincode: string;
  netAmountRupees: number;
  codMaxLimit: number;
  codConfirmationThreshold?: number;
  serviceable: boolean;
  codAvailableByZone: boolean;
  blockedCodPincodes?: string[];
  failedCodCountForPhone?: number;
}

export interface CodEligibilityResult {
  eligible: boolean;
  reason?: string;
  requiresConfirmation: boolean;
  confirmationThreshold: number;
}

export function evaluateCodEligibility(input: CodEligibilityInput): CodEligibilityResult {
  const threshold = input.codConfirmationThreshold ?? 2500;
  const cleanPin = (input.pincode || '').trim();
  const blockedSet = new Set((input.blockedCodPincodes ?? []).map((p) => p.trim()));

  if (!input.serviceable) {
    return {
      eligible: false,
      reason: 'Cash on Delivery is unavailable because this pincode is currently unserviceable.',
      requiresConfirmation: false,
      confirmationThreshold: threshold,
    };
  }

  if (cleanPin && blockedSet.has(cleanPin)) {
    return {
      eligible: false,
      reason: `Cash on Delivery is disabled for pincode ${cleanPin} due to courier restrictions. Please pay via UPI or Card.`,
      requiresConfirmation: false,
      confirmationThreshold: threshold,
    };
  }

  if (!input.codAvailableByZone) {
    return {
      eligible: false,
      reason: `Cash on Delivery is not supported by our courier partners for pincode ${cleanPin || 'entered'}.`,
      requiresConfirmation: false,
      confirmationThreshold: threshold,
    };
  }

  if (input.netAmountRupees > input.codMaxLimit) {
    return {
      eligible: false,
      reason: `Cash on Delivery is available only for orders up to ${formatINR(
        input.codMaxLimit
      )}. Please choose UPI, Card, or NetBanking.`,
      requiresConfirmation: false,
      confirmationThreshold: threshold,
    };
  }

  if ((input.failedCodCountForPhone ?? 0) >= 2) {
    return {
      eligible: false,
      reason:
        'Cash on Delivery is temporarily disabled for this phone number due to prior failed COD deliveries. Please use UPI or Card.',
      requiresConfirmation: false,
      confirmationThreshold: threshold,
    };
  }

  return {
    eligible: true,
    requiresConfirmation: input.netAmountRupees >= threshold,
    confirmationThreshold: threshold,
  };
}

/**
 * Provider interface for high-value COD confirmation via WhatsApp / SMS OTP.
 * Stubbed in dev mode; ready for MSG91 / Twilio / Interakt integration.
 */
export interface CodConfirmationProvider {
  readonly name: string;
  sendConfirmationChallenge(params: {
    orderNumber: string;
    phone: string;
    amountRupees: number;
  }): Promise<{ challengeId: string; devCode?: string }>;
  verifyConfirmationCode(params: {
    challengeId: string;
    code: string;
  }): Promise<boolean>;
}

export class StubCodConfirmationProvider implements CodConfirmationProvider {
  readonly name = 'stub-cod-otp';

  async sendConfirmationChallenge(params: {
    orderNumber: string;
    phone: string;
    amountRupees: number;
  }): Promise<{ challengeId: string; devCode?: string }> {
    const devCode = '4821';
    if (process.env.NODE_ENV !== 'production') {
      console.info(
        `[COD Confirmation Stub] Order ${params.orderNumber} (${params.phone}, ₹${params.amountRupees}) -> OTP: ${devCode}`
      );
    }
    return {
      challengeId: `cod_chk_${params.orderNumber}`,
      devCode: process.env.NODE_ENV === 'production' ? undefined : devCode,
    };
  }

  async verifyConfirmationCode(params: { challengeId: string; code: string }): Promise<boolean> {
    return params.code.trim() === '4821';
  }
}
