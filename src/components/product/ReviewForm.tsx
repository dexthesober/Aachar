import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus, Lock, Star, Trash2 } from 'lucide-react';
import { reviewSubmitSchema } from '../../lib/validations/catalog';
import type { ProductReviewDTO } from '../../lib/data/products';
import { buildAuthHeaders, useStore } from '../../store/useStore';
import { z } from 'zod';

type ReviewFormValues = z.input<typeof reviewSubmitSchema>;

interface ReviewFormProps {
  productId: number;
  onSubmitted: (review: ProductReviewDTO, message: string) => void;
  onNavigate: (path: string) => void;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

async function uploadReviewPhoto(file: File): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

  if (cloudName && uploadPreset) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: formData,
    });
    if (res.ok) {
      const json = (await res.json()) as { secure_url?: string };
      if (json.secure_url) return json.secure_url;
    }
  }
  return compressImageFileToDataUrl(file);
}

export const ReviewForm: React.FC<ReviewFormProps> = ({
  productId,
  onSubmitted,
  onNavigate,
}) => {
  const { user, sessionToken, pushToast } = useStore();
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewSubmitSchema),
    defaultValues: {
      authorName: user?.name || '',
      rating: 5,
      title: '',
      comment: '',
      photos: [],
      photoUrl: '',
    },
  });

  const activeRating = Number(watch('rating') || 5);

  if (!user || !sessionToken) {
    return (
      <div className="rounded-xl border border-[#D8C7FA] bg-white p-6 text-center space-y-3">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F4F1EB] text-[#6C42B8]">
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="font-serif text-xl font-bold text-[#0B0A0F]">Write a Customer Review</h3>
        <p className="text-sm leading-relaxed text-[#4A435C]">
          Sign in to your Rana Aachar account to verify your kitchen experience and upload jar
          photos.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="inline-flex h-10 items-center justify-center rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] cursor-pointer"
        >
          Sign In to Review
        </button>
      </div>
    );
  }

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 3 - photos.length);
    const chosen = files.slice(0, remainingSlots);
    if (chosen.length === 0) {
      pushToast('Maximum 3 review photos allowed.', 'info');
      return;
    }

    setUploadingPhoto(true);
    try {
      const uploaded: string[] = [];
      for (const file of chosen) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          pushToast(`${file.name} skipped (use JPEG, PNG, or WebP).`, 'error');
          continue;
        }
        const url = await uploadReviewPhoto(file);
        uploaded.push(url);
      }
      const nextPhotos = [...photos, ...uploaded].slice(0, 3);
      setPhotos(nextPhotos);
      setValue('photos', nextPhotos);
    } catch {
      pushToast('Unable to process photo upload.', 'error');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const removePhoto = (idx: number) => {
    const next = photos.filter((_, i) => i !== idx);
    setPhotos(next);
    setValue('photos', next);
  };

  const onSubmit = async (values: ReviewFormValues) => {
    setServerMsg(null);
    const parsed = reviewSubmitSchema.parse({
      ...values,
      photos,
    });

    const res = await fetch(`/api/products/${productId}/reviews`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(parsed),
    });

    const data = await res.json();
    if (!res.ok) {
      pushToast(data.error || 'Unable to submit review.', 'error');
      return;
    }

    const msg =
      data.moderationMessage ||
      'Thank you! Your review has been submitted for admin moderation.';
    setServerMsg(msg);
    setPhotos([]);
    reset({
      authorName: user?.name || '',
      rating: 5,
      title: '',
      comment: '',
      photos: [],
      photoUrl: '',
    });
    onSubmitted(data.review, msg);
    pushToast(msg, 'success');
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-xl border border-[#D8C7FA] bg-white p-6 space-y-4"
      noValidate
    >
      <div>
        <h3 className="font-serif text-xl font-bold text-[#0B0A0F]">Write a Review</h3>
        <p className="mt-0.5 text-xs text-[#4A435C]">
          Verified orders automatically receive a Verified Buyer badge.
        </p>
      </div>

      {/* Star Rating Picker */}
      <div>
        <span className="block text-xs font-semibold text-[#0B0A0F] mb-1.5">Your Rating</span>
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={activeRating === star}
              aria-label={`${star} star${star === 1 ? '' : 's'}`}
              onClick={() => setValue('rating', star, { shouldValidate: true })}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-[#F4F1EB] cursor-pointer"
            >
              <Star
                className={`h-5 w-5 ${
                  star <= activeRating ? 'fill-[#B896FA] text-[#B896FA]' : 'text-[#C9B9EE]'
                }`}
              />
            </button>
          ))}
          <span className="ml-2 font-mono text-xs text-[#4A435C] tabular-nums">
            {activeRating} / 5
          </span>
        </div>
      </div>

      <div>
        <label htmlFor="rev-author" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
          Display Name
        </label>
        <input
          id="rev-author"
          type="text"
          {...register('authorName')}
          placeholder="e.g. Meenakshi Sharma"
          className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm text-[#0B0A0F]"
        />
        {errors.authorName && (
          <p className="mt-1 text-xs text-[#6C42B8]">{errors.authorName.message}</p>
        )}
      </div>

      <div>
        <label htmlFor="rev-title" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
          Review Headline
        </label>
        <input
          id="rev-title"
          type="text"
          {...register('title')}
          placeholder="Just like my grandmother's summer batch"
          className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm text-[#0B0A0F]"
        />
        {errors.title && <p className="mt-1 text-xs text-[#6C42B8]">{errors.title.message}</p>}
      </div>

      <div>
        <label htmlFor="rev-comment" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
          Your Tasting Feedback
        </label>
        <textarea
          id="rev-comment"
          rows={3}
          {...register('comment')}
          placeholder="Share crunch, spice balance, mustard oil aroma, or packaging feedback..."
          className="w-full rounded-md border border-[#D8C7FA] p-3 text-sm text-[#0B0A0F]"
        />
        {errors.comment && <p className="mt-1 text-xs text-[#6C42B8]">{errors.comment.message}</p>}
      </div>

      {/* Multi-photo Upload (up to 3 images) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-[#0B0A0F]">
            Jar Photos (Optional, up to 3)
          </span>
          <span className="font-mono text-[#4A435C] tabular-nums">{photos.length}/3</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {photos.map((src, idx) => (
            <div
              key={`upload-${idx}`}
              className="relative h-16 w-16 overflow-hidden rounded-lg border border-[#D8C7FA] bg-[#F4F1EB]"
            >
              <img src={src} alt={`Upload preview ${idx + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removePhoto(idx)}
                aria-label={`Remove photo ${idx + 1}`}
                className="absolute right-0.5 top-0.5 rounded bg-black/65 p-1 text-white hover:bg-black cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}

          {photos.length < 3 && (
            <label className="inline-flex h-16 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#C9B9EE] bg-[#FAF9F6] px-3 text-[11px] font-medium text-[#4A435C] hover:border-[#6C42B8] hover:text-[#0B0A0F]">
              <ImagePlus className="h-4 w-4 mb-0.5" />
              <span>{uploadingPhoto ? 'Uploading...' : 'Add Photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={uploadingPhoto}
                onChange={handleFilePick}
                className="sr-only"
              />
            </label>
          )}
        </div>
      </div>

      {serverMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#6C42B8]/30 bg-[#6C42B8]/10 px-3.5 py-2.5 text-xs font-medium text-[#6C42B8]"
        >
          {serverMsg}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting || uploadingPhoto}
        className="h-11 w-full rounded-md bg-[#0B0A0F] text-sm font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-50 cursor-pointer"
      >
        {isSubmitting ? 'Submitting Review...' : 'Submit Review for Approval'}
      </button>
    </form>
  );
};

export default ReviewForm;
