/**
 * Shiprocket Courier Service Interface + Deterministic Dev/Test Adapter
 *
 * Production switch: set SHIPROCKET_EMAIL + SHIPROCKET_PASSWORD in server environment
 * and implement `LiveShiprocketService` calling `https://apiv2.shiprocket.in/v1/external/*`.
 */

export interface CreateShipmentInput {
  orderNumber: string;
  pickupLocation?: string;
  weightGrams: number;
  shippingMethod: 'standard' | 'express';
  paymentMethod: 'razorpay' | 'cod';
  totalAmountRupees: number;
  destinationPincode: string;
  destinationCity: string;
  destinationState: string;
}

export interface CreateShipmentResult {
  provider: 'mock' | 'shiprocket';
  shiprocketOrderId: string;
  shipmentId: string;
  courierName: string;
  awbNumber: string;
  trackingUrl: string;
  estimatedDays: number;
  pickupScheduledAt: string;
}

export interface TrackingCheckpoint {
  status: string;
  location: string;
  timestamp: string;
  activity: string;
}

export interface TrackShipmentResult {
  awbNumber: string;
  courierName: string;
  currentStatus: string;
  trackingUrl: string;
  checkpoints: TrackingCheckpoint[];
}

export interface ShiprocketService {
  createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult>;
  generateAWB(shipmentId: string, courierHint?: string): Promise<{ awbNumber: string; courierName: string }>;
  schedulePickup(shipmentId: string): Promise<{ scheduled: boolean; pickupToken: string; pickupDate: string }>;
  track(awbNumber: string): Promise<TrackShipmentResult>;
}

function deterministicHash(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

export class MockShiprocketService implements ShiprocketService {
  async createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult> {
    const suffix = deterministicHash(`${input.orderNumber}-${input.destinationPincode}`);
    const courierName =
      input.shippingMethod === 'express' ? 'BlueDart Air Express' : 'Delhivery Surface';
    const awbNumber = `SR${input.shippingMethod === 'express' ? 'AIR' : 'SFC'}${suffix}`;
    const estimatedDays = input.shippingMethod === 'express' ? 2 : 4;
    const pickupScheduledAt = new Date(Date.now() + 4 * 3600_000).toISOString();

    return {
      provider: 'mock',
      shiprocketOrderId: `SR-ORD-${suffix}`,
      shipmentId: `SHP-${suffix}`,
      courierName,
      awbNumber,
      trackingUrl: `/track-order?orderNumber=${encodeURIComponent(input.orderNumber)}`,
      estimatedDays,
      pickupScheduledAt,
    };
  }

  async generateAWB(
    shipmentId: string,
    courierHint = 'Delhivery Surface'
  ): Promise<{ awbNumber: string; courierName: string }> {
    const suffix = deterministicHash(shipmentId);
    return {
      awbNumber: `SRAWB${suffix}`,
      courierName: courierHint,
    };
  }

  async schedulePickup(
    shipmentId: string
  ): Promise<{ scheduled: boolean; pickupToken: string; pickupDate: string }> {
    const suffix = deterministicHash(`pickup-${shipmentId}`);
    return {
      scheduled: true,
      pickupToken: `PKP-${suffix}`,
      pickupDate: new Date(Date.now() + 18 * 3600_000).toISOString(),
    };
  }

  async track(awbNumber: string): Promise<TrackShipmentResult> {
    const now = Date.now();
    return {
      awbNumber,
      courierName: awbNumber.includes('AIR') ? 'BlueDart Air Express' : 'Delhivery Surface',
      currentStatus: 'In Transit',
      trackingUrl: `/track-order`,
      checkpoints: [
        {
          status: 'Pickup Scheduled',
          location: 'Jaipur C-Scheme Hub, Rajasthan',
          timestamp: new Date(now - 36 * 3600_000).toISOString(),
          activity: 'Parcel induction-sealed & picked up from Rana Aachar Courtyard',
        },
        {
          status: 'In Transit',
          location: 'Jaipur Sanganer Sortation Center',
          timestamp: new Date(now - 18 * 3600_000).toISOString(),
          activity: 'Bagged for destination line-haul transit',
        },
      ],
    };
  }
}

export const shiprocketService: ShiprocketService = new MockShiprocketService();
