import { useEffect, useState } from 'react';

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || 'ontouchstart' in window;
}

export function isPortrait(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

export function useDeviceState(): { isTouch: boolean; isPortrait: boolean } {
  const [state, setState] = useState(() => ({
    isTouch: isTouchDevice(),
    isPortrait: isPortrait(),
  }));

  useEffect(() => {
    const update = () => {
      setState({
        isTouch: isTouchDevice(),
        isPortrait: isPortrait(),
      });
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return state;
}
