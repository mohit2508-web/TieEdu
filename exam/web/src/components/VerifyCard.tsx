import type { ReactNode } from 'react';
import { ShieldCheck, ShieldX } from 'lucide-react';

/** The answer on a public "is this genuine?" page (certificate, admit card, result). */
export default function VerifyCard({ ok, title, code, kind, children, note }: { ok: boolean; title: string; code: string; kind: string; children?: ReactNode; note?: ReactNode }) {
  const Icon = ok ? ShieldCheck : ShieldX;
  return (
    <section aria-label="Result" className="overflow-hidden rounded-3xl border border-rule/80 bg-card shadow-lift">
      <div className={`relative px-6 pb-6 pt-7 sm:px-8 ${ok ? 'bg-gradient-to-br from-ok-soft to-card' : 'bg-gradient-to-br from-danger-soft to-card'}`}>
        <span aria-hidden className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-card ${ok ? 'bg-ok text-white' : 'bg-danger text-white'}`}>
          <Icon className="h-7 w-7" />
        </span>
        <p className={`mt-4 font-display text-xl font-semibold ${ok ? 'text-ok' : 'text-danger'}`}>{title}</p>
        <p className="mt-1 text-xs font-medium uppercase tracking-[0.08em] text-ink-faint">
          {kind} · <span className="font-mono normal-case tracking-normal">{code}</span>
        </p>
      </div>
      {children && <div className="border-t border-rule/70 px-6 py-5 sm:px-8">{children}</div>}
      {note && <p className="border-t border-rule/70 bg-sand/40 px-6 py-3.5 text-xs leading-relaxed text-ink-soft sm:px-8">{note}</p>}
    </section>
  );
}
