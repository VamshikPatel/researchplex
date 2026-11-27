import { useRef } from 'react';
import { useTheme } from '@/components/theme-provider';

export function ModeToggle() {
  const { theme, setTheme } = useTheme();
  const containerRef = useRef(null);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const selectTheme = (nextTheme) => {
    if ((nextTheme === 'dark') === isDark) return;

    if (!document.startViewTransition) {
      setTheme(nextTheme);
      return;
    }

    const rect = containerRef.current?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 40;
    const y = rect ? rect.top + rect.height / 2 : 24;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = document.startViewTransition(() => {
      setTheme(nextTheme);
    });

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 500,
          easing: 'ease-in-out',
          pseudoElement: '::view-transition-new(root)',
        }
      );
    });
  };

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label="Theme switcher"
      className="inline-flex border border-[var(--rp-border)] rp-font-mono text-[10px] tracking-[0.14em]"
    >
      <button
        type="button"
        onClick={() => selectTheme('light')}
        aria-pressed={!isDark}
        className={`px-2.5 py-1.5 transition-colors ${
          !isDark
            ? 'bg-[var(--rp-invert-bg)] text-[var(--rp-invert-ink)] font-semibold'
            : 'bg-transparent text-[var(--rp-ink-muted)] hover:text-[var(--rp-ink)]'
        }`}
      >
        LT
      </button>
      <button
        type="button"
        onClick={() => selectTheme('dark')}
        aria-pressed={isDark}
        className={`px-2.5 py-1.5 transition-colors ${
          isDark
            ? 'bg-[var(--rp-invert-bg)] text-[var(--rp-invert-ink)] font-semibold'
            : 'bg-transparent text-[var(--rp-ink-muted)] hover:text-[var(--rp-ink)]'
        }`}
      >
        DK
      </button>
    </div>
  );
}
