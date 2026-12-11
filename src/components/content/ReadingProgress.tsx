import React, { useEffect, useState } from 'react';

export const ReadingProgress: React.FC = () => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <div
      aria-hidden="true"
      data-testid="reading-progress"
      className="fixed left-0 right-0 top-0 z-50 h-1 bg-[#D8C7FA]/50 print:hidden"
    >
      <div
        className="h-full bg-[#6C42B8] transition-[width] duration-150"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
};
