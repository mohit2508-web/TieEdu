import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';

/**
 * AIQ India 2027 motion kit: scroll-linked reveals in the spirit of the
 * editorial career sites (big thin type, words that light up as you scroll,
 * shapes that grow into sections). Everything honours prefers-reduced-motion
 * and canvas work pauses when it is off screen.
 */

const EASE = [0.22, 1, 0.36, 1] as const;

/** Fades and lifts children into place the first time they scroll into view. */
export const Reveal: React.FC<{ children: React.ReactNode; delay?: number; y?: number; className?: string; as?: 'div' | 'li' | 'section' }> = ({
  children, delay = 0, y = 28, className = '', as = 'div',
}) => {
  const reduce = useReducedMotion();
  const M = motion[as];
  return (
    <M
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.8, ease: EASE, delay }}
    >
      {children}
    </M>
  );
};

/** A paragraph whose words go from faint to full ink as it scrolls through the screen. */
export const WordReveal: React.FC<{ text: string; className?: string; highlight?: string[] }> = ({ text, className = '', highlight = [] }) => {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.9', 'end 0.45'] });
  const words = text.split(' ');
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => (
        <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]} still={!!reduce} blue={highlight.includes(w.replace(/[^\w’']/g, ''))}>
          {w}
        </Word>
      ))}
    </p>
  );
};

const Word: React.FC<{ children: string; progress: MotionValue<number>; range: [number, number]; still: boolean; blue: boolean }> = ({ children, progress, range, still, blue }) => {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return (
    <motion.span style={{ opacity: still ? 1 : opacity }} className={`inline-block pr-[0.25em] ${blue ? 'text-[#305EFF]' : ''}`}>
      {children}
    </motion.span>
  );
};

/** A rounded shape that grows from a pill into a full-width section as it scrolls in (pill-to-stage). */
export const ScrollGrow: React.FC<{ children: React.ReactNode; className?: string; tint?: string }> = ({ children, className = '', tint = '#F2FAEE' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'start 0.25'] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.62, 1]);
  const radius = useTransform(scrollYProgress, [0, 1], [400, 36]);
  return (
    <motion.div
      ref={ref}
      className={`origin-top overflow-hidden ${className}`}
      style={reduce ? { backgroundColor: tint, borderRadius: 36 } : { backgroundColor: tint, scale, borderRadius: radius }}
    >
      {children}
    </motion.div>
  );
};

/** Lines of big type that slide in from alternating sides as the block scrolls up. */
export const SlideLine: React.FC<{ children: React.ReactNode; from?: 'left' | 'right'; className?: string }> = ({ children, from = 'left', className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center 0.55'] });
  const x = useTransform(scrollYProgress, [0, 1], [from === 'left' ? -80 : 80, 0]);
  const opacity = useTransform(scrollYProgress, [0, 0.6], [0, 1]);
  return (
    <motion.div ref={ref} className={className} style={reduce ? undefined : { x, opacity }}>
      {children}
    </motion.div>
  );
};

/** An endless strip of items (pauses on hover, still for reduced motion). */
export const Marquee: React.FC<{ items: string[]; className?: string }> = ({ items, className = '' }) => {
  const reduce = useReducedMotion();
  const row = [...items, ...items];
  return (
    <div className={`group relative overflow-hidden ${className}`} aria-hidden="true">
      <div className={`flex w-max gap-10 whitespace-nowrap ${reduce ? '' : 'animate-[aiq-marquee_38s_linear_infinite] group-hover:[animation-play-state:paused]'}`}>
        {row.map((t, i) => <span key={i} className="flex items-center gap-10">{t}<span className="text-[#305EFF]">✳</span></span>)}
      </div>
      <style>{'@keyframes aiq-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }'}</style>
    </div>
  );
};

/**
 * ASCII field: the letters "AIQ" (or any word) drawn as a grid of characters
 * whose density breathes, with a scan line passing over it. Pure canvas,
 * original to AIQ. Pauses off screen; a single still frame for reduced motion.
 */
export const AsciiField: React.FC<{
  word?: string;
  color?: string;
  background?: string;
  className?: string;
  cell?: number;
  /** 0–1: how much the word stands out from the background noise. */
  contrast?: number;
  label?: string;
}> = ({ word = 'AIQ', color = 'rgba(255,255,255,0.9)', background = 'transparent', className = '', cell = 12, contrast = 0.85, label }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const visible = useInView(boxRef, { margin: '120px' });
  const reduce = useReducedMotion();
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.w || !size.h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size.w * dpr;
    canvas.height = size.h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = Math.ceil(size.w / cell);
    const rows = Math.ceil(size.h / (cell * 1.25));

    // The word's mask, sampled once per size.
    const off = document.createElement('canvas');
    off.width = cols;
    off.height = rows;
    const o = off.getContext('2d')!;
    o.fillStyle = '#000';
    o.fillRect(0, 0, cols, rows);
    o.fillStyle = '#fff';
    o.textAlign = 'center';
    o.textBaseline = 'middle';
    let fs = rows * 0.9;
    o.font = `700 ${fs}px system-ui, sans-serif`;
    while (o.measureText(word).width > cols * 0.86 && fs > 6) { fs -= 1; o.font = `700 ${fs}px system-ui, sans-serif`; }
    o.fillText(word, cols / 2, rows / 2 + fs * 0.04);
    const px = o.getImageData(0, 0, cols, rows).data;
    const mask = new Float32Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) mask[i] = px[i * 4] / 255;

    const ramp = ' .:-=+*#%@';
    const seed = new Float32Array(cols * rows).map(() => Math.random() * Math.PI * 2);
    let raf = 0;
    const t0 = performance.now();
    let last = -1e9;
    const draw = (now: number) => {
      // ~30 frames a second is plenty for this and kinder to phones.
      if (now - last < 33) { if (!reduce && visible) raf = requestAnimationFrame(draw); return; }
      last = now;
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, size.w, size.h);
      if (background !== 'transparent') { ctx.fillStyle = background; ctx.fillRect(0, 0, size.w, size.h); }
      ctx.fillStyle = color;
      ctx.font = `${Math.round(cell * 0.95)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textBaseline = 'top';
      const scan = ((t * 0.18) % 1.4) - 0.2;
      for (let y = 0; y < rows; y++) {
        const ry = y / rows;
        const glow = Math.max(0, 1 - Math.abs(ry - scan) * 9);
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const wave = 0.5 + 0.5 * Math.sin(seed[i] + t * 1.6 + x * 0.18 - y * 0.12);
          const v = mask[i] * contrast * (0.55 + 0.45 * wave) + (1 - contrast) * 0.35 * wave * Math.random() ** 3 + glow * 0.35;
          const k = Math.min(ramp.length - 1, Math.max(0, Math.floor(v * ramp.length)));
          if (k > 0) ctx.fillText(ramp[k], x * cell, y * cell * 1.25);
        }
      }
      if (!reduce && visible) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, word, color, background, cell, contrast, reduce, visible]);

  return (
    <div ref={boxRef} className={`relative ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
};
