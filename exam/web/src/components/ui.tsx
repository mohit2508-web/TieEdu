import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'error' | 'ok' | 'warn'; children: ReactNode }) {
  const cls = {
    info: 'border-teal/20 bg-teal-soft text-teal',
    error: 'border-danger/30 bg-danger-soft text-danger',
    ok: 'border-ok/30 bg-ok-soft text-ok',
    warn: 'border-signal/40 bg-signal-soft text-ink',
  }[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${cls}`}>
      {children}
    </div>
  );
}

const STATUS_CLS: Record<string, string> = {
  verified: 'bg-ok-soft text-ok',
  active: 'bg-ok-soft text-ok',
  done: 'bg-ok-soft text-ok',
  pending: 'bg-signal-soft text-ink',
  pending_verification: 'bg-signal-soft text-ink',
  invited: 'bg-signal-soft text-ink',
  open: 'bg-signal-soft text-ink',
  draft: 'bg-paper text-ink-soft border border-rule',
  rejected: 'bg-danger-soft text-danger',
  suspended: 'bg-danger-soft text-danger',
  disabled: 'bg-danger-soft text-danger',
  revoked: 'bg-paper text-ink-soft border border-rule',
  expired: 'bg-paper text-ink-soft border border-rule',
};

export function StatusChip({ status }: { status: string }) {
  return <span className={`chip ${STATUS_CLS[status] || 'bg-paper text-ink-soft border border-rule'}`}>{status.replace(/_/g, ' ')}</span>;
}

export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-ink-soft">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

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
        <span id={hintId} className="mt-1 block text-xs text-ink-soft">
          {hint}
        </span>
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-rule px-4 py-8 text-center text-sm text-ink-soft">{children}</p>;
}

export function Wordmark({ small = false }: { small?: boolean }) {
  return (
    <span className={`font-bold tracking-tight text-teal ${small ? 'text-base' : 'text-xl'}`}>
      TiEEdu <span className="font-semibold text-ink">Exam</span>
    </span>
  );
}
