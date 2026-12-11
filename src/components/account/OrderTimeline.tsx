import React from 'react';
import { CheckCircle2, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';

export interface TimelineStepItem {
  status: string;
  title: string;
  description: string;
  timestamp: string;
}

interface OrderTimelineProps {
  orderStatus: string;
  timeline?: TimelineStepItem[];
  courierName?: string | null;
  trackingNumber?: string | null;
}

const STANDARD_STAGES = [
  { key: 'placed', label: 'Placed', icon: Clock },
  { key: 'packed', label: 'Packed', icon: PackageCheck },
  { key: 'shipped', label: 'Shipped', icon: Truck },
  { key: 'out_for_delivery', label: 'Out for Delivery', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: CheckCircle2 },
] as const;

const STAGE_ORDER: Record<string, number> = {
  placed: 0,
  packed: 1,
  shipped: 2,
  out_for_delivery: 3,
  delivered: 4,
};

export const OrderTimeline: React.FC<OrderTimelineProps> = ({
  orderStatus,
  timeline = [],
  courierName,
  trackingNumber,
}) => {
  const isTerminalIssue = orderStatus === 'cancelled' || orderStatus === 'returned';
  const currentStageIndex = STAGE_ORDER[orderStatus] ?? 0;

  return (
    <div className="space-y-5">
      {/* Horizontal Progress Bar (hidden for cancelled/returned) */}
      {!isTerminalIssue ? (
        <div className="min-w-0 rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-3 sm:p-5">
          <div className="grid grid-cols-5 gap-1 sm:gap-2">
            {STANDARD_STAGES.map((stage, idx) => {
              const reached = idx <= currentStageIndex;
              const Icon = stage.icon;
              return (
                <div key={stage.key} className="flex min-w-0 flex-col items-center text-center">
                  <div
                    className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                      reached
                        ? 'border-[#6C42B8] bg-[#6C42B8] text-[#FAF9F6]'
                        : 'border-[#D8C7FA] bg-white text-[#6D6482]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  </div>
                  <span
                    className={`mt-1.5 w-full break-words text-[10px] sm:text-[11px] leading-tight ${
                      reached ? 'font-semibold text-[#0B0A0F]' : 'text-[#6D6482]'
                    }`}
                  >
                    {stage.label}
                  </span>
                </div>
              );
            })}
          </div>
          {(courierName || trackingNumber) && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#D8C7FA] pt-3 text-xs text-[#4A435C]">
              <span>
                Courier: <strong className="text-[#0B0A0F]">{courierName || 'Shiprocket Surface'}</strong>
              </span>
              {trackingNumber && (
                <span className="font-mono font-semibold text-[#0B0A0F]">
                  AWB: {trackingNumber}
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-[#6C42B8]/30 bg-[#6C42B8]/10 p-4 text-xs text-[#4C2889]">
          <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold uppercase">Order {orderStatus}</p>
            <p className="mt-0.5 text-[#4A435C]">
              {orderStatus === 'cancelled'
                ? 'This order was cancelled and inventory was released.'
                : 'Return request has been recorded for this order.'}
            </p>
          </div>
        </div>
      )}

      {/* Detailed Milestone Events */}
      {timeline.length > 0 && (
        <ol className="space-y-3 border-l-2 border-[#D8C7FA] pl-4">
          {timeline.map((step, i) => (
            <li key={`${step.status}-${i}`} className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#6C42B8]"
              />
              <p className="font-serif text-sm font-semibold text-[#0B0A0F]">{step.title}</p>
              <p className="text-xs text-[#4A435C]">{step.description}</p>
              <p className="mt-0.5 font-mono text-[11px] text-[#6D6482]">
                {new Date(step.timestamp).toLocaleString('en-IN')}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
