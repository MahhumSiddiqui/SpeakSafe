import { createElement, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

// Subtle, professional motion (design v3.1). Every effect here is switched off when the person
// asks for less motion: the operating system setting (prefers-reduced-motion) or our own
// Display & reading switch (html[data-motion="reduce"]). Content is never hidden from people
// whose browser cannot animate: without IntersectionObserver everything simply shows.

export function prefersLessMotion() {
  return (
    document.documentElement.dataset.motion === 'reduce' ||
    !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

type Tag = 'div' | 'section' | 'li' | 'article' | 'aside' | 'header';

/** Fades and slides its content up a little the first time it scrolls into view. */
export function Reveal({ as = 'div', delay = 0, className = '', children, ...rest }: {
  as?: Tag; delay?: number; className?: string; children?: ReactNode; [k: string]: unknown;
}) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersLessMotion() || !('IntersectionObserver' in window)) { el.classList.add('is-in'); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { el.classList.add('is-in'); io.disconnect(); }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const style = { '--reveal-delay': `${Math.min(delay, 600)}ms` } as CSSProperties;
  return createElement(as, { ref, className: `reveal ${className}`, style, ...rest }, children);
}

/** Counts a number up from 0 once. Screen readers hear only the final value. */
export function CountUp({ value, duration = 700 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(() => (prefersLessMotion() ? value : 0));
  useEffect(() => {
    if (prefersLessMotion() || value === 0) { setShown(value); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3)))); // ease-out
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{value}</span>
    </>
  );
}
