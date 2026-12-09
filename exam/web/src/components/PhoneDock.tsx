import Link from 'next/link';
import { useRouter } from 'next/router';
import { useRef } from 'react';
import type { LucideIcon } from 'lucide-react';

export type DockItem = { href?: string; label: string; icon: LucideIcon; onClick?: () => void; active?: boolean; match?: (path: string) => boolean };

/**
 * Phone navigation (chosen by the owner, Dec 2026: "E · Phone dock"): a
 * floating navy glass dock at the bottom, where the thumb already is. The
 * current page is a brass tile with its name; icons grow a little as a finger
 * or pointer sweeps across, like the Mac dock. Hidden from `lg` up.
 */
export default function PhoneDock({ items, label = 'Main (phone)', className = 'lg:hidden' }: { items: DockItem[]; label?: string; className?: string }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const isOn = (it: DockItem) =>
    it.active ?? (it.href ? (it.match ? it.match(router.pathname) : it.href === '/' ? router.pathname === '/' : router.pathname === it.href || router.pathname.startsWith(`${it.href}/`)) : false);

  const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const grow = (x: number) => {
    if (still()) return;
    box.current?.querySelectorAll<HTMLElement>('[data-dock-item]').forEach((el) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(x - (r.left + r.width / 2));
      el.style.transform = `scale(${(1 + Math.max(0, 1 - d / 80) * 0.22).toFixed(3)})`;
    });
  };
  const reset = () => box.current?.querySelectorAll<HTMLElement>('[data-dock-item]').forEach((el) => (el.style.transform = ''));

  return (
    <nav aria-label={label} className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))] ${className}`}>
      <div
        ref={box}
        onPointerMove={(e) => grow(e.clientX)}
        onPointerLeave={reset}
        onPointerUp={reset}
        onPointerCancel={reset}
        className="pointer-events-auto flex items-center gap-1 rounded-[22px] border border-white/[0.12] bg-[linear-gradient(160deg,rgba(30,52,90,0.92),rgba(10,22,42,0.94))] p-1.5 shadow-[0_18px_40px_-12px_rgba(3,8,18,0.75),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl"
      >
        {items.map((it) => {
          const on = isOn(it);
          const cls = `flex h-12 origin-bottom items-center justify-center gap-2 rounded-2xl transition-[transform,background-color,color,padding] duration-200 ${
            on ? 'bg-gradient-to-b from-brass-light to-brass px-3.5 text-navy-950 shadow-brass' : 'w-12 text-[#C9D3E2] hover:bg-white/[0.08] hover:text-white active:bg-white/[0.12]'
          }`;
          const inner = (
            <>
              <it.icon aria-hidden className="h-5 w-5 shrink-0" strokeWidth={on ? 2.4 : 2} />
              {on ? <span className="whitespace-nowrap text-[13px] font-semibold">{it.label}</span> : <span className="sr-only">{it.label}</span>}
            </>
          );
          return it.href ? (
            <Link key={it.label} href={it.href} data-dock-item aria-current={on ? 'page' : undefined} title={it.label} className={cls}>
              {inner}
            </Link>
          ) : (
            <button key={it.label} type="button" data-dock-item onClick={it.onClick} aria-expanded={it.active} title={it.label} className={cls}>
              {inner}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
