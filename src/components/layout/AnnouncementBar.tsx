import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { siteConfig } from '../../config/site';
import { useHasHydrated } from '../../hooks/useHasHydrated';
import { useStore } from '../../store/useStore';

interface AnnouncementBarProps {
  messages?: string[];
}

export const AnnouncementBar: React.FC<AnnouncementBarProps> = ({ messages }) => {
  const hydrated = useHasHydrated();
  const { announcementDismissed, dismissAnnouncement } = useStore();
  const reduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  const items =
    messages && messages.length > 0 ? messages : [...siteConfig.defaultAnnouncements];

  useEffect(() => {
    if (items.length <= 1) return;
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 5200);
    return () => window.clearInterval(interval);
  }, [items.length]);

  if (hydrated && announcementDismissed) return null;

  const currentMessage = items[activeIndex % items.length];

  return (
    <div
      role="region"
      aria-label="Store announcements"
      className="relative flex min-h-8 items-center justify-between gap-2 border-b border-white/10 bg-[#0B0A0F]/94 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-md sm:px-4"
    >
      <span className="hidden w-6 shrink-0 sm:inline-block" aria-hidden="true" />
      <div aria-live="polite" className="min-w-0 flex-1 overflow-hidden text-left sm:text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={activeIndex}
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="line-clamp-2 px-1 leading-snug sm:truncate sm:px-2"
          >
            {currentMessage}
          </motion.p>
        </AnimatePresence>
      </div>
      <button
        type="button"
        onClick={dismissAnnouncement}
        aria-label="Dismiss announcement bar"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-white/75 transition-colors hover:bg-white/10 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
