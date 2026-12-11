import React from 'react';
import { Briefcase, CheckCircle2, Home, MapPin, Pencil, Trash2 } from 'lucide-react';

export interface AccountAddressDTO {
  id: number;
  label: string;
  addressType: 'home' | 'work' | 'other' | string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
}

interface AddressCardProps {
  address: AccountAddressDTO;
  onEdit: (addr: AccountAddressDTO) => void;
  onSetDefault: (id: number) => void;
  onDelete: (addr: AccountAddressDTO) => void;
}

export const AddressCard: React.FC<AddressCardProps> = ({
  address,
  onEdit,
  onSetDefault,
  onDelete,
}) => {
  const Icon =
    address.addressType === 'work'
      ? Briefcase
      : address.addressType === 'home'
      ? Home
      : MapPin;

  return (
    <article
      className={`rounded-xl border p-5 transition-colors ${
        address.isDefault
          ? 'border-[#6C42B8] bg-[#FAF9F6]'
          : 'border-[#D8C7FA] bg-white'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#F4F1EB] text-[#0B0A0F]">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-serif text-base font-bold text-[#0B0A0F]">
              {address.label}
            </h3>
            <span className="font-mono text-[11px] uppercase text-[#4A435C]">
              {address.addressType}
            </span>
          </div>
        </div>

        {address.isDefault && (
          <span className="inline-flex items-center gap-1 rounded border border-[#6C42B8]/35 bg-[#6C42B8]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#3B1F73]">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Default
          </span>
        )}
      </div>

      <div className="mt-3 space-y-0.5 text-sm text-[#252130]">
        <p className="font-semibold text-[#0B0A0F]">{address.fullName}</p>
        <p>{address.line1}</p>
        {address.line2 && <p>{address.line2}</p>}
        {address.landmark && (
          <p className="text-xs text-[#4A435C]">Landmark: {address.landmark}</p>
        )}
        <p>
          {address.city}, {address.state} —{' '}
          <span className="font-mono font-semibold">{address.pincode}</span>
        </p>
        <p className="pt-1 font-mono text-xs text-[#4A435C]">+91 {address.phone}</p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#D8C7FA]/70 pt-3">
        <button
          type="button"
          onClick={() => onEdit(address)}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Edit</span>
        </button>

        {!address.isDefault && (
          <button
            type="button"
            onClick={() => onSetDefault(address.id)}
            className="inline-flex h-9 items-center rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#6C42B8] hover:bg-[#F4F1EB]"
          >
            Set as Default
          </button>
        )}

        <button
          type="button"
          onClick={() => onDelete(address)}
          aria-label={`Delete ${address.label} address`}
          className="ml-auto inline-flex h-9 items-center gap-1 rounded-md px-3 text-xs font-semibold text-[#6C42B8] hover:bg-[#6C42B8]/10"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Delete</span>
        </button>
      </div>
    </article>
  );
};
