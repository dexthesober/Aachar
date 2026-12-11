import { getServerEnv } from '../env.ts';

export interface WhatsAppMessageInput {
  phone: string;
  template: 'order_confirmed' | 'order_shipped' | 'order_delivered' | 'cod_confirm';
  orderNumber: string;
  variables: Record<string, string>;
}

/**
 * Provider-agnostic interface for WhatsApp Business notifications (Interakt / Wati / Gupshup).
 */
export interface WhatsAppNotificationProvider {
  readonly name: string;
  sendOrderAlert(input: WhatsAppMessageInput): Promise<{ sent: boolean; messageId?: string }>;
}

export class StubWhatsAppProvider implements WhatsAppNotificationProvider {
  readonly name = 'whatsapp-stub';

  async sendOrderAlert(
    input: WhatsAppMessageInput
  ): Promise<{ sent: boolean; messageId?: string }> {
    const env = getServerEnv();
    if (!env.WHATSAPP_API_KEY) {
      console.info(
        `[WhatsApp Stub] -> +91${input.phone} | template=${input.template} | order=${input.orderNumber}`
      );
      return { sent: true, messageId: `wa_stub_${Date.now()}` };
    }

    // TODO: Wire live Interakt / Wati / Gupshup REST API endpoint here when WHATSAPP_API_KEY is provisioned.
    console.info(
      `[WhatsApp Configured] -> +91${input.phone} | template=${input.template} | order=${input.orderNumber}`
    );
    return { sent: true, messageId: `wa_${Date.now()}` };
  }
}

export const whatsappNotifier: WhatsAppNotificationProvider = new StubWhatsAppProvider();
