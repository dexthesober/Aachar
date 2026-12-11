import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, MapPin, Save, X } from 'lucide-react';
import type { z } from 'zod';
import { indianAddressSchema } from '../../lib/validations/auth';
import type { AccountAddressDTO } from './AddressCard';

type AddressFormValues = z.input<typeof indianAddressSchema>;
type AddressParsedValues = z.output<typeof indianAddressSchema>;

interface AddressFormProps {
  initialAddress?: AccountAddressDTO | null;
  defaultName?: string;
  defaultPhone?: string;
  submitting?: boolean;
  onSubmit: (values: AddressParsedValues) => Promise<void>;
  onCancel?: () => void;
}

export const AddressForm: React.FC<AddressFormProps> = ({
  initialAddress,
  defaultName = '',
  defaultPhone = '',
  submitting = false,
  onSubmit,
  onCancel,
}) => {
  const [pincodeHint, setPincodeHint] = useState<string>('');
  const [lookingUpPin, setLookingUpPin] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<AddressFormValues, unknown, AddressParsedValues>({
    resolver: zodResolver(indianAddressSchema),
    defaultValues: initialAddress
      ? {
          label: initialAddress.label,
          addressType: (initialAddress.addressType as 'home' | 'work' | 'other') || 'home',
          fullName: initialAddress.fullName,
          phone: initialAddress.phone,
          line1: initialAddress.line1,
          line2: initialAddress.line2 || '',
          landmark: initialAddress.landmark || '',
          pincode: initialAddress.pincode,
          city: initialAddress.city,
          state: initialAddress.state,
          country: initialAddress.country || 'India',
          isDefault: initialAddress.isDefault,
        }
      : {
          label: 'Home',
          addressType: 'home',
          fullName: defaultName,
          phone: defaultPhone,
          line1: '',
          line2: '',
          landmark: '',
          pincode: '',
          city: '',
          state: '',
          country: 'India',
          isDefault: false,
        },
  });

  useEffect(() => {
    if (initialAddress) {
      reset({
        label: initialAddress.label,
        addressType: (initialAddress.addressType as 'home' | 'work' | 'other') || 'home',
        fullName: initialAddress.fullName,
        phone: initialAddress.phone,
        line1: initialAddress.line1,
        line2: initialAddress.line2 || '',
        landmark: initialAddress.landmark || '',
        pincode: initialAddress.pincode,
        city: initialAddress.city,
        state: initialAddress.state,
        country: initialAddress.country || 'India',
        isDefault: initialAddress.isDefault,
      });
    }
  }, [initialAddress, reset]);

  const watchedPin = watch('pincode');
  const watchedType = watch('addressType');

  useEffect(() => {
    const cleanPin = String(watchedPin || '').replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setPincodeHint('');
      return;
    }

    let active = true;
    setLookingUpPin(true);
    fetch(`/api/pincode/${cleanPin}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.city && data.city !== 'India') {
          setValue('city', data.city, { shouldValidate: true });
        }
        if (data.state && data.state !== 'India') {
          setValue('state', data.state, { shouldValidate: true });
        }
        setPincodeHint(
          data.serviceable
            ? `Serviceable · Est. ${data.deliveryDays || 4} days${data.codAvailable ? ' · COD available' : ' · Prepaid only'}`
            : 'Currently non-serviceable for direct courier delivery.'
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLookingUpPin(false);
      });

    return () => {
      active = false;
    };
  }, [watchedPin, setValue]);

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="rounded-xl border border-[#D8C7FA] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-center justify-between border-b border-[#F4F1EB] pb-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-4.5 w-4.5 text-[#6C42B8]" aria-hidden="true" />
          <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
            {initialAddress ? 'Edit Delivery Address' : 'Add Delivery Address'}
          </h2>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel address editing"
            className="rounded p-1.5 text-[#4A435C] hover:bg-[#F4F1EB]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Address Type Selector */}
      <div>
        <span className="block text-xs font-semibold text-[#0B0A0F] mb-1.5">Address Type</span>
        <div className="grid grid-cols-3 gap-2">
          {(['home', 'work', 'other'] as const).map((typeOpt) => (
            <button
              key={typeOpt}
              type="button"
              onClick={() => {
                setValue('addressType', typeOpt);
                if (!initialAddress) {
                  setValue(
                    'label',
                    typeOpt === 'home' ? 'Home' : typeOpt === 'work' ? 'Office' : 'Family'
                  );
                }
              }}
              className={`h-10 rounded-md border text-xs font-semibold capitalize transition-colors ${
                watchedType === typeOpt
                  ? 'border-[#0B0A0F] bg-[#0B0A0F] text-[#FAF9F6]'
                  : 'border-[#D8C7FA] bg-[#FAF9F6] text-[#4A435C] hover:text-[#0B0A0F]'
              }`}
            >
              {typeOpt}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="addr-label" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Address Label *
          </label>
          <input
            id="addr-label"
            {...register('label')}
            placeholder="Home, Parents, Studio"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
          />
          {errors.label && (
            <p className="mt-1 text-xs text-[#6C42B8]">{errors.label.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="addr-fullname" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Recipient Full Name *
          </label>
          <input
            id="addr-fullname"
            autoComplete="name"
            {...register('fullName')}
            placeholder="Priya Verma"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
          />
          {errors.fullName && (
            <p className="mt-1 text-xs text-[#6C42B8]">{errors.fullName.message}</p>
          )}
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="addr-phone" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            10-Digit Indian Mobile *
          </label>
          <input
            id="addr-phone"
            type="tel"
            autoComplete="tel"
            {...register('phone')}
            placeholder="9829055441"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm"
          />
          {errors.phone && (
            <p className="mt-1 text-xs text-[#6C42B8]">{errors.phone.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="addr-pincode" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            6-Digit Pincode *
          </label>
          <div className="relative">
            <input
              id="addr-pincode"
              inputMode="numeric"
              maxLength={6}
              autoComplete="postal-code"
              {...register('pincode')}
              placeholder="302006"
              className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm"
            />
            {lookingUpPin && (
              <Loader2 className="absolute right-3 top-3.5 h-4 w-4 animate-spin text-[#6C42B8]" />
            )}
          </div>
          {errors.pincode && (
            <p className="mt-1 text-xs text-[#6C42B8]">{errors.pincode.message}</p>
          )}
          {pincodeHint && !errors.pincode && (
            <p className="mt-1 text-[11px] font-medium text-[#6C42B8]">{pincodeHint}</p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="addr-line1" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
          House / Flat / Building / Street *
        </label>
        <input
          id="addr-line1"
          autoComplete="address-line1"
          {...register('line1')}
          placeholder="24, Gayatri Nagar, Civil Lines"
          className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
        />
        {errors.line1 && (
          <p className="mt-1 text-xs text-[#6C42B8]">{errors.line1.message}</p>
        )}
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="addr-line2" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Area / Colony (Optional)
          </label>
          <input
            id="addr-line2"
            autoComplete="address-line2"
            {...register('line2')}
            placeholder="2nd Floor, B-Wing"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="addr-landmark" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Landmark (Optional)
          </label>
          <input
            id="addr-landmark"
            {...register('landmark')}
            placeholder="Near Raj Bhavan Circle"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
          />
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="addr-city" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            City *
          </label>
          <input
            id="addr-city"
            autoComplete="address-level2"
            {...register('city')}
            placeholder="Jaipur"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
          />
          {errors.city && (
            <p className="mt-1 text-xs text-[#6C42B8]">{errors.city.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="addr-state" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            State *
          </label>
          <input
            id="addr-state"
            autoComplete="address-level1"
            {...register('state')}
            placeholder="Rajasthan"
            className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
          />
          {errors.state && (
            <p className="mt-1 text-xs text-[#6C42B8]">{errors.state.message}</p>
          )}
        </div>
      </div>

      <label className="flex items-center gap-2.5 pt-1 text-xs font-medium text-[#0B0A0F]">
        <input
          type="checkbox"
          {...register('isDefault')}
          className="h-4 w-4 rounded border-[#D8C7FA] accent-[#6C42B8]"
        />
        <span>Set as my default delivery address</span>
      </label>

      <div className="flex flex-wrap gap-2.5 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-[#6C42B8] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>
            {submitting
              ? 'Saving...'
              : initialAddress
              ? 'Update Address'
              : 'Save Address'}
          </span>
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-11 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};
