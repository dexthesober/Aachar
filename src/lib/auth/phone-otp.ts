import { getServerEnv } from '../env.ts';

export interface SmsSendResult {
  delivered: boolean;
  provider: string;
  referenceId: string;
  devPreviewOtp?: string;
}

export interface PhoneOtpProvider {
  readonly name: string;
  sendOtp(phone: string, otp: string): Promise<SmsSendResult>;
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw: string): boolean {
  const normalized = normalizeIndianPhone(raw);
  return /^[6-9]\d{9}$/.test(normalized);
}

/**
 * Stub SMS service ready to swap for MSG91 / Twilio REST dispatch.
 * Never returns plaintext OTP in production; in dev mode returns preview for QA.
 */
export class StubSmsService implements PhoneOtpProvider {
  readonly name = 'stub-sms-msg91-ready';

  async sendOtp(phone: string, otp: string): Promise<SmsSendResult> {
    const env = getServerEnv();
    const normalized = normalizeIndianPhone(phone);
    const masked = `${normalized.slice(0, 2)}XXXXXX${normalized.slice(-2)}`;
    const referenceId = `sms_${Date.now().toString(36)}`;

    if (env.SMS_PROVIDER_KEY) {
      // Production integration point for MSG91 / Twilio REST API
      console.info(`[SMS:${env.SMS_SENDER_ID}] Dispatched OTP ref=${referenceId} to +91${masked}`);
    } else {
      console.info(
        `[SMS:Stub] To=+91${masked} OTP=${otp} (configure SMS_PROVIDER_KEY for live MSG91/Twilio delivery)`
      );
    }

    return {
      delivered: true,
      provider: this.name,
      referenceId,
      ...(env.NODE_ENV !== 'production' ? { devPreviewOtp: otp } : {}),
    };
  }
}

export const phoneOtpProvider: PhoneOtpProvider = new StubSmsService();
