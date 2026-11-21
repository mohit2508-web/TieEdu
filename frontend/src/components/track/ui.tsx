import React, { useEffect, useState } from 'react';
import type { Band, Reason } from '@/lib/trackApi';
import { BAND_LABEL } from '@/lib/trackApi';

/** Small shared pieces for the Campus Track portal. */

export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ');

export function Card({ title, action, children, className, pad = true }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)]', className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          {title && <h2 className="text-[15px] font-semibold text-heading">{title}</h2>}
          {action}
        </header>
      )}
      <div className={pad ? 'p-4 sm:p-5' : ''}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, note, tone, onClick }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: 'good' | 'bad' | 'warn'; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={cx('rounded-2xl border border-line bg-card p-4 text-left', onClick && 'transition hover:border-line-strong hover:shadow-sm')}>
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className={cx('mt-1.5 text-[26px] font-bold leading-none tabular-nums',
        tone === 'bad' ? 'text-danger' : tone === 'good' ? 'trk-good' : 'text-heading')}>{value}</div>
      {note && <div className="mt-1.5 text-xs text-muted">{note}</div>}
    </Tag>
  );
}

const BAND_PILL: Record<Band, string> = {
  ready: 'trk-pill-ready',
  on_track: 'trk-pill-on_track',
  at_risk: 'trk-pill-at_risk',
  not_started: 'trk-pill-not_started',
};
const BAND_ICON: Record<Band, string> = { ready: '●', on_track: '◐', at_risk: '▲', not_started: '○' };

export function BandPill({ band, score }: { band: Band; score?: number | null }) {
  return (
    <span className={cx('trk-pill inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', BAND_PILL[band])}>
      <span aria-hidden className="text-[9px]">{BAND_ICON[band]}</span>
      {score !== undefined && score !== null && <span className="tabular-nums font-semibold">{score}</span>}
      {BAND_LABEL[band]}
    </span>
  );
}

export function Delta({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="text-muted">—</span>;
  if (value === 0) return <span className="text-muted tabular-nums">0</span>;
  return (
    <span className={cx('whitespace-nowrap tabular-nums font-medium', value > 0 ? 'trk-good' : 'text-danger')}>
      {value > 0 ? '▲' : '▼'} {Math.abs(value)}
    </span>
  );
}

export function ReasonChips({ reasons, max = 3 }: { reasons: Reason[]; max?: number }) {
  if (!reasons.length) return <span className="text-xs text-muted">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {reasons.slice(0, max).map((r) => (
        <span key={r.code} className="rounded-md bg-danger-soft px-1.5 py-0.5 text-[11px] text-danger">{r.label}</span>
      ))}
      {reasons.length > max && <span className="text-[11px] text-muted">+{reasons.length - max} more</span>}
    </div>
  );
}

export function Button({ children, variant = 'secondary', size = 'md', className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' }) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm',
        variant === 'primary' && 'trk-accent-bg text-white shadow-sm hover:brightness-110',
        variant === 'secondary' && 'border border-line bg-card text-heading hover:bg-paper',
        variant === 'ghost' && 'text-body hover:bg-paper',
        variant === 'danger' && 'border border-danger/40 bg-card text-danger hover:bg-danger-soft',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export const inputCls = 'w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-heading placeholder:text-muted focus:border-line-strong focus:outline-none focus:ring-2 trk-ring';

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <div className="text-sm font-semibold text-heading">{title}</div>
      {children && <div className="mx-auto mt-1.5 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-xl bg-line/60', className)} />;
}

export function ErrorNote({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{error}</span>
      {onRetry && <Button size="sm" variant="danger" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

/** Bottom sheet on phones, centred dialog on desktop. */
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className={cx('relative flex max-h-[92vh] w-full flex-col rounded-t-3xl border border-line bg-card shadow-2xl sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h3 className="text-base font-semibold text-heading">{title}</h3>
          <button onClick={onClose} className="rounded-lg px-2 py-1 text-muted hover:bg-paper" aria-label="Close">✕</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

let toastSink: ((t: { id: number; text: string; tone: 'ok' | 'err' }) => void) | null = null;
export const toast = (text: string, tone: 'ok' | 'err' = 'ok') => toastSink?.({ id: Date.now() + Math.random(), text, tone });

export function Toaster() {
  const [items, setItems] = useState<{ id: number; text: string; tone: 'ok' | 'err' }[]>([]);
  useEffect(() => {
    toastSink = (t) => {
      setItems((xs) => [...xs, t]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), t.tone === 'err' ? 6000 : 3200);
    };
    return () => { toastSink = null; };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={cx('pointer-events-auto rounded-xl px-4 py-2.5 text-sm shadow-lg', t.tone === 'err' ? 'bg-danger text-white' : 'bg-heading text-card')}>{t.text}</div>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; count?: number }[] }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-paper p-1" role="tablist">
      {items.map((it) => (
        <button key={it.id} role="tab" aria-selected={value === it.id} onClick={() => onChange(it.id)}
          className={cx('whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition', value === it.id ? 'bg-card font-semibold text-heading shadow-sm' : 'text-muted hover:text-heading')}>
          {it.label}{it.count !== undefined && <span className="ml-1.5 text-xs text-muted">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v}%`);
export const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : String(v));
