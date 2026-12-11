import { useEffect, useRef, useState } from 'react';

export interface ScrollDirectionState {
  direction: 'up' | 'down';
  isScrolled: boolean;
  scrollY: number;
}

export function useScrollDirection(
  scrollThreshold = 80,
  deltaThreshold = 10
): ScrollDirectionState {
  const [state, setState] = useState<ScrollDirectionState>({
    direction: 'up',
    isScrolled: false,
    scrollY: 0,
  });
  const lastScrollY = useRef(0);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    setState((prev) => ({
      ...prev,
      isScrolled: window.scrollY > 16,
      scrollY: window.scrollY,
    }));

    let ticking = false;

    const update = () => {
      const currentY = Math.max(0, window.scrollY);
      const diff = currentY - lastScrollY.current;
      const isScrolled = currentY > 16;

      setState((prev) => {
        let nextDirection = prev.direction;
        if (currentY <= scrollThreshold) {
          nextDirection = 'up';
        } else if (Math.abs(diff) >= deltaThreshold) {
          nextDirection = diff > 0 ? 'down' : 'up';
        }

        if (
          prev.direction === nextDirection &&
          prev.isScrolled === isScrolled &&
          prev.scrollY === currentY
        ) {
          return prev;
        }
        return {
          direction: nextDirection,
          isScrolled,
          scrollY: currentY,
        };
      });

      if (Math.abs(diff) >= deltaThreshold || currentY <= scrollThreshold) {
        lastScrollY.current = currentY;
      }
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(update);
        ticking = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [scrollThreshold, deltaThreshold]);

  return state;
}
