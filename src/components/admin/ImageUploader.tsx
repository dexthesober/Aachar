import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Link2, Star, Trash2, Upload } from 'lucide-react';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface ImageUploaderProps {
  images: string[];
  onChange: (nextImages: string[]) => void;
  folder?: string;
  maxImages?: number;
  label?: string;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({
  images,
  onChange,
  folder = 'rana-aachar',
  maxImages = 8,
  label = 'Product Images',
}) => {
  const { sessionToken, pushToast } = useStore();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (images.length >= maxImages) {
      pushToast(`Maximum ${maxImages} images allowed.`, 'error');
      return;
    }

    setUploading(true);
    try {
      const next = [...images];
      for (const file of Array.from(files)) {
        if (next.length >= maxImages) break;
        if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
          pushToast(`${file.name}: Only JPG, PNG, or WEBP allowed.`, 'error');
          continue;
        }
        if (file.size > 3 * 1024 * 1024) {
          pushToast(`${file.name}: Exceeds 3 MB size limit.`, 'error');
          continue;
        }

        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsDataURL(file);
        });

        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ fileName: file.name, dataUrl, folder }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.url) {
          pushToast(json.error || `Failed to upload ${file.name}`, 'error');
          continue;
        }
        next.push(json.url);
      }
      onChange(next);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const addByUrl = () => {
    const clean = urlInput.trim();
    if (!clean) return;
    if (!clean.startsWith('/') && !clean.startsWith('http://') && !clean.startsWith('https://')) {
      pushToast('Enter a valid image path (/src/assets/...) or https:// URL.', 'error');
      return;
    }
    if (images.length >= maxImages) {
      pushToast(`Maximum ${maxImages} images allowed.`, 'error');
      return;
    }
    onChange([...images, clean]);
    setUrlInput('');
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  };

  const makePrimary = (idx: number) => {
    if (idx === 0) return;
    const copy = [...images];
    const [item] = copy.splice(idx, 1);
    copy.unshift(item);
    onChange(copy);
  };

  const remove = (idx: number) => {
    onChange(images.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#0B0A0F]">
          {label} ({images.length}/{maxImages})
        </span>
        <button
          type="button"
          disabled={uploading || images.length >= maxImages}
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#0B0A0F] bg-[#0B0A0F] px-3 py-1.5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{uploading ? 'Uploading...' : 'Upload JPG / PNG / WEBP'}</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6D6482]" />
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addByUrl();
              }
            }}
            placeholder="Or paste image URL / /src/assets/images/..."
            className="w-full rounded-md border border-[#D8C7FA] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#6C42B8] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={addByUrl}
          className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          <span>Add URL</span>
        </button>
      </div>

      {images.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CDBBF5] bg-[#FAF9F6] py-6 text-center text-xs text-[#6D6482]">
          No images added yet. Upload a jar photo or paste a URL above.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {images.map((url, idx) => (
            <div
              key={`${url.slice(0, 40)}-${idx}`}
              className="group relative overflow-hidden rounded-lg border border-[#D8C7FA] bg-[#FAF9F6]"
            >
              <div className="aspect-square bg-[#F4F1EB]">
                <img
                  src={url}
                  alt={`Uploaded jar ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </div>
              {idx === 0 && (
                <span className="absolute left-2 top-2 rounded bg-[#0B0A0F]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[#B896FA]">
                  Primary
                </span>
              )}
              <div className="flex items-center justify-between gap-1 border-t border-[#D8C7FA] bg-white px-2 py-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                    aria-label="Move image up"
                    className="rounded p-1 text-[#4A435C] hover:bg-[#F4F1EB] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === images.length - 1}
                    onClick={() => move(idx, 1)}
                    aria-label="Move image down"
                    className="rounded p-1 text-[#4A435C] hover:bg-[#F4F1EB] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => makePrimary(idx)}
                      aria-label="Set as primary image"
                      title="Set as Primary"
                      className="rounded p-1 text-[#B896FA] hover:bg-amber-50"
                    >
                      <Star className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => remove(idx)}
                  aria-label="Remove image"
                  className="rounded p-1 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
