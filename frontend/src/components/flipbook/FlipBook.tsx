import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { flipSoundOn, playPageTurn, setFlipSound } from '@/lib/flipbook/sound';

/**
 * A 3D flipbook for brochures and books (any book in src/books). The book
 * lies closed on a table; tap the cover and it opens, and each tap, swipe,
 * arrow key or button turns a page with a paper sound. Wide screens show a
 * two-page spread; phones show one page at a time and pan across the
 * spread. Pages are laid out at one fixed size and scaled to fit, so they
 * look the same on every screen and in print.
 *
 * pages[0] is the front cover and the last page the back cover; the count
 * must be even (leaf i carries pages[2i] on its front, pages[2i+1] behind).
 */

export interface FlipBookContentsItem {
  label: string;
  /** Page index (0 = front cover). */
  page: number;
}

export interface FlipBookProps {
  title: string;
  pages: React.ReactNode[];
  contents?: FlipBookContentsItem[];
  /** Logical page size in CSS pixels. */
  pageWidth?: number;
  pageHeight?: number;
  /** Where the close button goes. */
  backHref?: string;
  /** A ready-made PDF of the same book, offered as a download. */
  downloadHref?: string;
  downloadName?: string;
}

const TURN_MS = 900;

export default function FlipBook({ title, pages, contents = [], pageWidth = 560, pageHeight = 792, backHref = '/books', downloadHref, downloadName }: FlipBookProps) {
  const N = pages.length;
  const L = Math.ceil(N / 2);
  const W = pageWidth;
  const H = pageHeight;

  // p: the page in focus (single mode) — in spread mode the spread that holds it
  const [p, setP] = useState(0);
  const [spread, setSpread] = useState(true);
  const [scale, setScale] = useState(0);
  const [moving, setMoving] = useState<Record<number, number>>({});
  const [sound, setSound] = useState(true);
  const [menu, setMenu] = useState(false);
  const [full, setFull] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);

  const kOf = (page: number) => (page % 2 === 0 ? page / 2 : (page + 1) / 2);
  const k = kOf(p);
  const side: 'L' | 'R' = p % 2 === 0 ? 'R' : 'L';

  // fit the book to the screen
  useEffect(() => {
    const fit = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const two = vw >= 820 && vw / vh > 1.05;
      const availW = vw - (two ? 64 : 24);
      const availH = vh - 64 - 76 - (two ? 40 : 20);
      setSpread(two);
      setScale(Math.max(0.2, Math.min(availW / (two ? 2 * W : W), availH / H, 1.6)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [W, H]);

  useEffect(() => {
    setSound(flipSoundOn());
    const m = /^#page-(\d+)$/.exec(window.location.hash);
    if (m) setP(Math.min(N - 1, Math.max(0, Number(m[1]) - 1)));
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    const t = timers.current;
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      t.forEach((x) => window.clearTimeout(x));
    };
  }, [N]);

  useEffect(() => {
    try {
      window.history.replaceState(null, '', p ? `#page-${p + 1}` : window.location.pathname + window.location.search);
    } catch {
      /* ignore */
    }
  }, [p]);

  const go = useCallback(
    (to: number) => {
      const target = Math.min(N - 1, Math.max(0, to));
      if (target === p) return;
      const k2 = kOf(target);
      if (k2 !== k) {
        const lo = Math.min(k, k2);
        const hi = Math.max(k, k2);
        const turning: Record<number, number> = {};
        const forward = k2 > k;
        for (let i = lo; i < hi; i++) turning[i] = forward ? i - lo : hi - 1 - i;
        setMoving((m) => ({ ...m, ...turning }));
        const steps = hi - lo;
        const t = window.setTimeout(() => setMoving((m) => {
          const n = { ...m };
          for (const key of Object.keys(turning)) delete n[Number(key)];
          return n;
        }), TURN_MS + steps * 70 + 50);
        timers.current.push(t);
        if (sound) {
          const heavy = lo === 0 || hi === L;
          playPageTurn(heavy && steps === 1);
          if (steps > 1) {
            const t2 = window.setTimeout(() => playPageTurn(), Math.min(steps, 6) * 70 + 120);
            timers.current.push(t2);
          }
        }
      }
      setP(target);
    },
    [N, p, k, L, sound]
  );

  const next = useCallback(() => go(spread ? Math.min(2 * (k + 1), N - 1) : p + 1), [go, spread, k, N, p]);
  const prev = useCallback(() => go(spread ? 2 * (k - 1) : p - 1), [go, spread, k, p]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(N - 1);
      else if (e.key === 'Escape') setMenu(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, go, N]);

  // swipe
  const start = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => { start.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if ((e.target as HTMLElement).closest('a,button,input')) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) next(); else prev(); return; }
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      // a tap: right side turns forward, left side back
      const el = e.currentTarget as HTMLElement;
      const r = el.getBoundingClientRect();
      if (e.clientX > r.left + r.width / 2) next(); else prev();
    }
  };

  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen();
    } catch {
      /* not allowed here */
    }
  };

  // where the book sits: closed books are centred on their cover
  let shift = 0;
  if (spread) {
    if (k === 0) shift = -W / 2;
    else if (k === L) shift = W / 2;
  } else {
    shift = side === 'R' ? -W / 2 : W / 2;
  }

  const visible = useMemo(() => {
    const s = new Set<number>();
    if (k > 0) s.add(2 * k - 1);
    if (k < L) s.add(2 * k);
    return s;
  }, [k, L]);

  const pageLabel = spread
    ? k === 0 ? 'Cover' : k === L ? 'Back cover' : `${2 * k}–${Math.min(2 * k + 1, N)} of ${N}`
    : p === 0 ? 'Cover' : p === N - 1 ? 'Back cover' : `${p + 1} of ${N}`;
  const atStart = p === 0;
  const atEnd = spread ? k === L : p === N - 1;
  const leftStack = Math.min(10, k * 0.5);
  const rightStack = Math.min(10, (L - k) * 0.5);

  return (
    <div ref={rootRef} className="fb-root">
      <header className="fb-top">
        <Link href={backHref} className="fb-btn fb-close" aria-label="Close the book">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </Link>
        <div className="fb-title"><span className="fb-wm">TiEEdu</span><span>{title}</span></div>
        <div className="fb-tools">
          {downloadHref && (
            <a className="fb-btn fb-dl" href={downloadHref} download={downloadName || true} aria-label="Download this book as a PDF">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span>Download PDF</span>
            </a>
          )}
          <button type="button" className="fb-btn" aria-pressed={sound} aria-label={sound ? 'Turn page sound off' : 'Turn page sound on'} onClick={() => { const v = !sound; setSound(v); setFlipSound(v); if (v) playPageTurn(); }}>
            {sound ? (
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" /><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            )}
          </button>
          <button type="button" className="fb-btn" aria-label={full ? 'Leave full screen' : 'Full screen'} onClick={toggleFull}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>{full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}</svg>
          </button>
        </div>
      </header>

      <main className="fb-stage" style={{ opacity: scale ? 1 : 0 }}>
        <div className="fb-frame" style={{ width: (spread ? 2 * W : W) * scale, height: H * scale }} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
          <div
            className="fb-book"
            style={{ width: 2 * W, height: H, transform: `translateX(${((spread ? 0 : -W / 2) + shift) * scale}px) scale(${scale})` }}
            role="region"
            aria-roledescription="book"
            aria-label={`${title}, ${pageLabel}`}
          >
            {k > 0 && <div className="fb-edge fb-edge-l" style={{ width: leftStack + 2 }} />}
            {k < L && <div className="fb-edge fb-edge-r" style={{ width: rightStack + 2 }} />}
            {Array.from({ length: L }, (_, i) => {
              const flipped = i < k;
              const m = moving[i];
              const z = m !== undefined ? 500 + (L - Math.abs(i - k)) : flipped ? i + 1 : L - i;
              return (
                <div
                  key={i}
                  className={`fb-leaf${m !== undefined ? ' fb-turning' : ''}${i === 0 ? ' fb-hard' : ''}${i === L - 1 ? ' fb-hard' : ''}`}
                  style={{ width: W, height: H, left: W, zIndex: z, transform: `rotateY(${flipped ? -180 : 0}deg)`, transitionDelay: `${(m ?? 0) * 70}ms` }}
                >
                  <div className={`fb-face fb-front${visible.has(2 * i) ? ' fb-live' : ''}`} aria-hidden={!visible.has(2 * i)}>
                    {pages[2 * i]}
                    <span className="fb-gutter fb-gutter-r" />
                    <span className="fb-shade" />
                  </div>
                  <div className={`fb-face fb-back${visible.has(2 * i + 1) ? ' fb-live' : ''}`} aria-hidden={!visible.has(2 * i + 1)}>
                    {pages[2 * i + 1]}
                    <span className="fb-gutter fb-gutter-l" />
                    <span className="fb-shade" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {atStart && <p className="fb-hint">Tap the cover to open the book</p>}
      </main>

      <nav className="fb-bar" aria-label="Pages">
        <button type="button" className="fb-btn fb-nav" onClick={prev} disabled={atStart} aria-label="Previous page">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="fb-mid">
          {contents.length > 0 && (
            <div className="fb-menu-wrap">
              <button type="button" className="fb-btn fb-contents" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>Contents</button>
              {menu && (
                <ul className="fb-menu">
                  {contents.map((c) => (
                    <li key={c.label}>
                      <button type="button" onClick={() => { setMenu(false); go(c.page); }}>
                        <span>{c.label}</span><b>{c.page + 1}</b>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <span className="fb-count" aria-live="polite">{pageLabel}</span>
          <input
            className="fb-range"
            type="range"
            min={0}
            max={N - 1}
            value={p}
            aria-label="Go to page"
            onChange={(e) => go(Number(e.target.value))}
          />
        </div>
        <button type="button" className="fb-btn fb-nav fb-next" onClick={next} disabled={atEnd} aria-label="Next page">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </nav>

      <style jsx global>{`
        .fb-root{position:fixed;inset:0;display:flex;flex-direction:column;background:radial-gradient(120% 90% at 50% 30%,#3A2A1C 0,#24180F 55%,#160E08 100%);color:#F6EFDD;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:pan-y pinch-zoom;z-index:40}
        .fb-root::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(255,255,255,.018) 0 2px,transparent 2px 9px),repeating-linear-gradient(0deg,rgba(0,0,0,.05) 0 1px,transparent 1px 13px);pointer-events:none}
        .fb-top{position:relative;display:flex;align-items:center;gap:12px;height:64px;padding:0 max(14px,env(safe-area-inset-left,0px)) 0 max(14px,env(safe-area-inset-left,0px));padding-top:env(safe-area-inset-top,0px)}
        .fb-title{flex:1;display:flex;align-items:baseline;gap:12px;min-width:0;font-weight:600;font-size:15px;color:#E9DCC0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .fb-wm{font-weight:800;font-size:19px;color:#F84109;letter-spacing:-.02em}
        .fb-tools{display:flex;gap:8px}
        .fb-btn{display:inline-grid;place-items:center;min-width:44px;height:44px;border-radius:14px;border:1px solid rgba(233,207,134,.28);background:rgba(255,255,255,.06);color:#F6EFDD;cursor:pointer;text-decoration:none;font-family:inherit;font-weight:600;font-size:15px;line-height:1;padding:0 12px}
        .fb-btn:hover{background:rgba(255,255,255,.12)}
        .fb-dl{display:inline-flex;gap:8px;align-items:center;background:#C9A24A;color:#20160A;border-color:#E9CF86;font-weight:700}
        .fb-dl:hover{background:#D9B45C}
        .fb-btn:focus-visible{outline:2px solid #E9CF86;outline-offset:2px}
        .fb-btn:disabled{opacity:.35;cursor:default}
        .fb-stage{position:relative;flex:1;display:grid;place-items:center;transition:opacity .4s;min-height:0}
        .fb-frame{position:relative;overflow:visible}
        .fb-book{position:absolute;top:0;left:0;transform-origin:0 0;perspective:2600px;transform-style:preserve-3d;transition:transform ${TURN_MS}ms cubic-bezier(.45,.05,.25,1);cursor:pointer}
        .fb-book::after{content:"";position:absolute;left:4%;right:4%;bottom:-26px;height:40px;background:radial-gradient(50% 50% at 50% 50%,rgba(0,0,0,.55),transparent 70%);z-index:-1}
        .fb-edge{position:absolute;top:3px;bottom:3px;border-radius:2px;background:repeating-linear-gradient(90deg,#EFE6D2 0 1px,#D9CCB0 1px 2px);box-shadow:0 10px 30px rgba(0,0,0,.35)}
        .fb-edge-l{left:0;transform:translateX(-100%)}
        .fb-edge-r{left:${2 * W}px}
        .fb-leaf{position:absolute;top:0;transform-origin:0 50%;transform-style:preserve-3d;transition:transform ${TURN_MS}ms cubic-bezier(.45,.05,.25,1)}
        .fb-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden;background:#FBF7EF}
        .fb-face.fb-live,.fb-turning .fb-face{box-shadow:0 18px 40px -18px rgba(0,0,0,.6)}
        .fb-back{transform:rotateY(180deg)}
        .fb-front{border-radius:0 6px 6px 0}
        .fb-back{border-radius:6px 0 0 6px}
        .fb-hard .fb-face.fb-live{box-shadow:0 22px 50px -16px rgba(0,0,0,.75)}
        .fb-gutter{position:absolute;top:0;bottom:0;width:46px;pointer-events:none}
        .fb-gutter-r{left:0;background:linear-gradient(90deg,rgba(0,0,0,.22),rgba(0,0,0,.06) 30%,transparent)}
        .fb-gutter-l{right:0;background:linear-gradient(270deg,rgba(0,0,0,.22),rgba(0,0,0,.06) 30%,transparent)}
        .fb-hard .fb-gutter{opacity:.5}
        .fb-shade{position:absolute;inset:0;pointer-events:none;opacity:0;background:linear-gradient(90deg,rgba(0,0,0,.28),rgba(255,255,255,.12) 40%,rgba(0,0,0,.18))}
        .fb-turning .fb-shade{animation:fb-shade ${TURN_MS}ms ease-in-out}
        @keyframes fb-shade{0%{opacity:0}50%{opacity:1}100%{opacity:0}}
        .fb-face:not(.fb-live) *{animation-play-state:paused!important}
        .fb-hint{position:absolute;bottom:6px;left:0;right:0;text-align:center;font-size:14px;font-weight:600;color:#E9CF86;animation:fb-pulse 2.4s ease-in-out infinite;pointer-events:none}
        @keyframes fb-pulse{0%,100%{opacity:.45}50%{opacity:1}}
        .fb-bar{position:relative;display:flex;align-items:center;gap:12px;height:76px;padding:0 max(14px,env(safe-area-inset-right,0px)) env(safe-area-inset-bottom,0px) max(14px,env(safe-area-inset-left,0px))}
        .fb-nav{width:52px;height:52px;border-radius:50%}
        .fb-next{background:#C9A24A;color:#20160A;border-color:#E9CF86}
        .fb-next:hover{background:#D9B45C}
        .fb-mid{flex:1;display:flex;align-items:center;gap:14px;min-width:0}
        .fb-count{font-weight:700;font-size:14px;color:#E9DCC0;white-space:nowrap;min-width:92px;text-align:center}
        .fb-range{flex:1;accent-color:#C9A24A;min-width:0;height:44px}
        .fb-menu-wrap{position:relative}
        .fb-menu{position:absolute;bottom:54px;left:0;width:min(320px,80vw);max-height:60vh;overflow:auto;margin:0;padding:8px;list-style:none;background:#FBF7EF;color:#1F1B15;border-radius:18px;box-shadow:0 30px 60px rgba(0,0,0,.5)}
        .fb-menu button{display:flex;justify-content:space-between;gap:12px;width:100%;padding:11px 12px;border:0;background:none;border-radius:10px;font-family:inherit;font-weight:600;font-size:15px;line-height:1.3;color:inherit;text-align:left;cursor:pointer}
        .fb-menu button:hover{background:#F3EBDB}
        .fb-menu b{color:#8A661C}
        @media (max-width:640px){.fb-dl span{display:none}.fb-range{display:none}.fb-title span:last-child{display:none}.fb-mid{justify-content:center}}
        @media (prefers-reduced-motion:reduce){.fb-leaf,.fb-book{transition-duration:1ms!important}.fb-root *{animation:none!important}}
      `}</style>
    </div>
  );
}
