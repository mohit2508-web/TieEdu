import React, { useEffect } from 'react';

/**
 * Content protection on the page (plan §17.4). These are deterrents, not walls:
 * the real protection is server-side (entitlement checks, no bulk access,
 * hidden tests never sent, per-account watermark codes and text marks).
 *
 *  - a faint, repeating watermark with the student's name, roll and a code
 *  - no text selection, right-click, copy, print or save shortcuts on content
 *  - blurred when the window loses focus (common for screen-capture tools)
 */
export const ProtectedReader: React.FC<React.PropsWithChildren<{ watermark: { name: string; roll: string; code: string; day: string } }>> = ({ watermark, children }) => {
  const [hidden, setHidden] = React.useState(false);

  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    const keys = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ['c', 'p', 's', 'u', 'a'].includes(k)) {
        // Code editors inside the page keep their own shortcuts.
        if ((e.target as HTMLElement)?.closest?.('[data-allow-copy]')) return;
        e.preventDefault();
      }
      if (k === 'printscreen') setHidden(true);
    };
    const blur = () => setHidden(true);
    const focus = () => setHidden(false);
    document.addEventListener('copy', stop);
    document.addEventListener('contextmenu', stop);
    document.addEventListener('keydown', keys);
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    return () => {
      document.removeEventListener('copy', stop);
      document.removeEventListener('contextmenu', stop);
      document.removeEventListener('keydown', keys);
      window.removeEventListener('blur', blur);
      window.removeEventListener('focus', focus);
    };
  }, []);

  const label = `${watermark.name} · ${watermark.roll} · ${watermark.code}`;
  const svg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="200"><text x="10" y="110" transform="rotate(-24 180 100)" font-family="sans-serif" font-size="13" fill="rgba(100,116,139,0.13)">${label.replace(/[<&>]/g, '')}</text></svg>`
  );

  return (
    <div className="pp-protected relative select-none" style={{ WebkitTouchCallout: 'none' } as React.CSSProperties}>
      <style>{`@media print { .pp-protected { display: none !important; } }`}</style>
      <div className={`transition ${hidden ? 'blur-md' : ''}`}>{children}</div>
      <div aria-hidden className="pointer-events-none absolute inset-0 z-10" style={{ backgroundImage: `url("data:image/svg+xml,${svg}")` }} />
      <p className="mt-6 text-center text-[11px] text-slate-400">Licensed to {watermark.name} ({watermark.roll}) · {watermark.code} · {watermark.day}. Sharing this content ends your access.</p>
    </div>
  );
};
