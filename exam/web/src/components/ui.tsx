import Link from 'next/link';
import { cloneElement, useEffect, useId, useState, type ReactElement, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, Inbox, XCircle, type LucideIcon } from 'lucide-react';

/* ------------------------------------------------------------------ notices */

const NOTICE = {
  info: { cls: 'border-teal/15 bg-teal-tint text-teal-deep', Icon: Info, icon: 'text-teal' },
  error: { cls: 'border-danger/25 bg-danger-soft/70 text-danger', Icon: XCircle, icon: 'text-danger' },
  ok: { cls: 'border-ok/20 bg-ok-soft/70 text-ok', Icon: CheckCircle2, icon: 'text-ok' },
  warn: { cls: 'border-signal/40 bg-signal-soft/80 text-ink', Icon: AlertTriangle, icon: 'text-signal-deep' },
} as const;

export function Notice({ kind = 'info', children, title }: { kind?: 'info' | 'error' | 'ok' | 'warn'; children: ReactNode; title?: string }) {
  const n = NOTICE[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed ${n.cls}`}>
      <n.Icon aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${n.icon}`} strokeWidth={2.25} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- status chips */

type Tone = 'ok' | 'wait' | 'bad' | 'muted' | 'info';
const TONE: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok ring-1 ring-inset ring-ok/15',
  wait: 'bg-signal-soft text-signal-deep ring-1 ring-inset ring-signal/25',
  bad: 'bg-danger-soft text-danger ring-1 ring-inset ring-danger/15',
  muted: 'bg-sand text-ink-soft ring-1 ring-inset ring-rule',
  info: 'bg-teal-soft text-teal ring-1 ring-inset ring-teal/15',
};
const DOT: Record<Tone, string> = { ok: 'bg-ok', wait: 'bg-signal', bad: 'bg-danger', muted: 'bg-ink-faint/60', info: 'bg-teal' };
const STATUS_TONE: Record<string, Tone> = {
  verified: 'ok', active: 'ok', done: 'ok', approved: 'ok', published: 'ok', submitted: 'ok', cleared: 'ok', clear: 'ok', final: 'ok', sent: 'ok',
  pending: 'wait', pending_verification: 'wait', invited: 'wait', open: 'wait', in_review: 'wait', pending_publish: 'wait', scheduled: 'wait', in_progress: 'info', live: 'info', registered: 'info',
  draft: 'muted', revoked: 'muted', expired: 'muted', archived: 'muted', retired: 'muted', cancelled: 'muted', closed: 'muted',
  rejected: 'bad', suspended: 'bad', disabled: 'bad', failed: 'bad', invalid: 'bad', returned: 'bad',
};

export function StatusChip({ status, tone }: { status: string; tone?: Tone }) {
  const t = tone || STATUS_TONE[status] || 'muted';
  return (
    <span className={`chip ${TONE[t]}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOT[t]}`} />
      {status.replace(/_/g, ' ')}
    </span>
  );
}

/** A small coloured label (not a status): levels, modes, counts. */
export function Tag({ children, tone = 'muted' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`chip ${TONE[tone]}`}>{children}</span>;
}

/* ---------------------------------------------------------------- page head */

export function PageHead({ title, sub, action, eyebrow, back, icon: Icon }: { title: string; sub?: ReactNode; action?: ReactNode; eyebrow?: string; back?: { href: string; label: string }; icon?: LucideIcon }) {
  return (
    <div className="mb-7">
      {back && (
        <Link href={back.href} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft transition hover:text-teal">
          <ArrowLeft aria-hidden className="h-4 w-4" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          {Icon && (
            <span aria-hidden className="mt-0.5 hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-soft text-teal sm:flex">
              <Icon className="h-5 w-5" strokeWidth={2} />
            </span>
          )}
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
            <h1 className="text-2xl font-semibold text-ink sm:text-[1.75rem] sm:leading-tight">{title}</h1>
            {sub && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-soft">{sub}</p>}
          </div>
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
    </div>
  );
}

/** A heading inside a page, with an optional line under it and an action on the right. */
export function SectionHead({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {sub && <p className="mt-0.5 text-sm text-ink-soft">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/* -------------------------------------------------------------------- forms */

/**
 * Label + control joined by id (not by wrapping), so a select's accessible
 * name is just its label, not "label + selected option".
 */
export function Field({ label, children, hint }: { label: string; children: ReactElement<{ id?: string; 'aria-describedby'?: string }>; hint?: string }) {
  const autoId = useId();
  const id = children.props.id || autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {cloneElement(children, { id, 'aria-describedby': hintId })}
      {hint && (
        <span id={hintId} className="mt-1.5 block text-xs leading-relaxed text-ink-faint">
          {hint}
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ empty / stats */

export function Empty({ children, icon: Icon = Inbox, title, action }: { children?: ReactNode; icon?: LucideIcon; title?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-rule bg-card/60 px-6 py-10 text-center">
      <span aria-hidden className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-sand text-ink-faint">
        <Icon className="h-5 w-5" />
      </span>
      {title && <p className="font-semibold text-ink">{title}</p>}
      {children && <p className={`max-w-md text-sm leading-relaxed text-ink-soft ${title ? 'mt-1' : ''}`}>{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** A number that counts up from 0 when it first appears (respects reduced motion). */
export function CountUp({ value, ms = 1000 }: { value: number; ms?: number }) {
  const [n, setN] = useState(value);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || value === 0) return setN(value);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    setN(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{n.toLocaleString('en-IN')}</>;
}

export function Stat({ label, value, hint, icon: Icon, tone = 'plain', href }: { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; tone?: 'plain' | 'attention' | 'good'; href?: string }) {
  const ring = tone === 'attention' ? 'border-signal/50 bg-signal-soft/40' : tone === 'good' ? 'border-ok/25' : 'border-rule/80';
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft">{label}</p>
        {Icon && <Icon aria-hidden className={`h-4 w-4 ${tone === 'attention' ? 'text-signal-deep' : 'text-ink-faint'}`} />}
      </div>
      <p className="mt-2 font-display text-[2rem] leading-none tabular-nums text-ink">{typeof value === 'string' && /^[\d,]+$/.test(value) ? <CountUp value={Number(value.replace(/,/g, ''))} /> : value}</p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </>
  );
  const cls = `block rounded-2xl border bg-card p-5 shadow-card transition ${ring}`;
  return href ? (
    <Link href={href} className={`${cls} hover:-translate-y-0.5 hover:shadow-lift`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/* ------------------------------------------------------------------ loading */

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`animate-spin ${className}`} fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Placeholder blocks while a page loads (keeps the layout from jumping). */
export function Skeleton({ lines = 3, label = 'Loading…' }: { lines?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">{label}</span>
      <div className="skeleton h-8 w-1/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton h-24 w-full" style={{ opacity: 1 - i * 0.2 }} />
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------- misc */

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
  const s = size === 'sm' ? 'h-7 w-7 text-[11px]' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-9 w-9 text-xs';
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full bg-teal-soft font-semibold text-teal ring-1 ring-teal/10 ${s}`}>
      {initials}
    </span>
  );
}

/** The TiEEdu Exam mark: a brass tile with a tick (the same on light and dark backgrounds). */
export function LogoMark({ className = 'h-8 w-8' }: { className?: string; light?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className}>
      <defs>
        <linearGradient id="tm-brass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E0B061" />
          <stop offset="1" stopColor="#B07D26" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#tm-brass)" />
      <rect x=".5" y=".5" width="31" height="31" rx="8.5" fill="none" stroke="#fff" strokeOpacity=".28" />
      <path d="m9.5 16.6 4.4 4.4 8.6-9.2" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ small = false, mark = true, light = false }: { small?: boolean; mark?: boolean; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      {mark && <LogoMark className={small ? 'h-7 w-7' : 'h-8 w-8'} />}
      <span className={`font-sans font-bold tracking-[-0.01em] ${light ? 'text-white' : 'text-ink'} ${small ? 'text-[15px]' : 'text-[17px]'}`}>
        TiEEdu <span className={`font-medium ${light ? 'text-white/60' : 'text-ink-faint'}`}>Exam</span>
      </span>
    </span>
  );
}

/** Label / value rows for detail panels. */
export function DefList({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="divide-y divide-rule/60 text-sm">
      {items.map(([k, v], i) => (
        <div key={i} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2.5">
          <dt className="text-ink-soft">{k}</dt>
          <dd className="font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
