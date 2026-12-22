import { useEffect, useState } from 'react';

/** True once the window has scrolled `px` pixels. Passive listener, 100ms setTimeout debounce. */
export function useScrolledPast(px = 24): boolean {
  const [past, setPast] = useState(() => typeof window !== 'undefined' && window.scrollY >= px);
  useEffect(() => {
    let id: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (id !== undefined) clearTimeout(id);
      id = setTimeout(() => setPast(window.scrollY >= px), 100);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (id !== undefined) clearTimeout(id); };
  }, [px]);
  return past;
}
