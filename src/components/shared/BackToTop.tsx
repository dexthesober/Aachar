import React from 'react';
import { ArrowUp } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useScrollDirection } from '../../hooks/useScrollDirection';

export const BackToTop: React.FC = () => {
  const { scrollY } = useScrollDirection();
  const reduceMotion = useReducedMotion();
  const visible = scrollY > 420;

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
          transition={{ duration: 0.16 }}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          style={{ bottom: 'calc(var(--mobile-bottom-nav-h, 0px) + 4.25rem)' }}
          className="fixed right-4 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D8C7FA] bg-[#FAF9F6]/95 text-[#0B0A0F] shadow-md backdrop-blur-sm hover:bg-[#F4F1EB]"
        >
          <ArrowUp className="h-4 w-4" />
        </motion.button>
      )}
    </AnimatePresence>
  );
};
