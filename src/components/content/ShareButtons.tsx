import React, { useState } from 'react';
import { Check, Copy, MessageCircle, Share2 } from 'lucide-react';

interface ShareButtonsProps {
  title: string;
  url?: string;
}

export const ShareButtons: React.FC<ShareButtonsProps> = ({ title, url }) => {
  const [copied, setCopied] = useState(false);

  const resolvedUrl =
    url || (typeof window !== 'undefined' ? window.location.href : 'https://ranaaachar.in');
  const encodedUrl = encodeURIComponent(resolvedUrl);
  const encodedTitle = encodeURIComponent(title);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(resolvedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url: resolvedUrl });
      } catch {
        // Cancelled by user
      }
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <span className="font-mono text-[11px] uppercase tracking-wider text-[#4A435C] mr-1">
        Share
      </span>
      <a
        href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8] hover:text-[#6C42B8]"
      >
        <MessageCircle className="h-3.5 w-3.5 text-[#6C42B8]" aria-hidden="true" />
        <span>WhatsApp</span>
      </a>
      <a
        href={`https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8]"
      >
        X / Twitter
      </a>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8]"
      >
        Facebook
      </a>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8]"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-[#6C42B8]" aria-hidden="true" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copy Link</span>
          </>
        )}
      </button>
      {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
        <button
          type="button"
          onClick={handleNativeShare}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8]"
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Share</span>
        </button>
      )}
    </div>
  );
};
