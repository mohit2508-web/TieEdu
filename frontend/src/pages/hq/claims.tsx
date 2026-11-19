import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { HqPage, Panel, PageTitle, ErrorNote, inputCls, textareaCls } from '@/components/hq/HqShell';
import { ClaimFinding, ClaimsResult, hqPost } from '@/lib/hqApi';

/**
 * Claims checker (plan §7.4, the guarantee ladder). Paste any outbound text:
 * blocked promises cannot be sent at all; warned phrases need a second person.
 * Later phases call the same server check before every email, campaign,
 * proposal and page goes out, so this screen is where copy gets fixed first.
 */

type Span = { start: number; end: number; severity: 'blocked' | 'warned' };

function spansOf(result: ClaimsResult | null): Span[] {
  if (!result) return [];
  const all: Span[] = [...result.blocked, ...result.warnings].map((f: ClaimFinding) => ({
    start: f.index,
    end: f.index + f.match.length,
    severity: f.severity,
  }));
  all.sort((a, b) => a.start - b.start || (a.severity === 'blocked' ? -1 : 1));
  const out: Span[] = [];
  for (const s of all) {
    const last = out[out.length - 1];
    if (last && s.start < last.end) {
      last.end = Math.max(last.end, s.end);
      if (s.severity === 'blocked') last.severity = 'blocked';
    } else out.push({ ...s });
  }
  return out;
}

const Highlighted: React.FC<{ text: string; spans: Span[] }> = ({ text, spans }) => {
  const parts: React.ReactNode[] = [];
  let at = 0;
  spans.forEach((s, i) => {
    if (s.start > at) parts.push(<span key={`t${i}`}>{text.slice(at, s.start)}</span>);
    parts.push(
      <mark
        key={`m${i}`}
        className={`rounded px-0.5 ${s.severity === 'blocked' ? 'bg-signal-soft text-danger font-semibold underline decoration-2' : 'bg-warning-soft text-amber-deep'}`}
      >
        {text.slice(s.start, s.end)}
      </mark>
    );
    at = s.end;
  });
  if (at < text.length) parts.push(<span key="tail">{text.slice(at)}</span>);
  return <div className="whitespace-pre-wrap text-sm leading-relaxed text-body">{parts}</div>;
};

const VERDICT: Record<ClaimsResult['status'], { label: string; cls: string; help: string }> = {
  clear: { label: 'Clear', cls: 'bg-success-soft text-success', help: 'No promises we cannot keep were found.' },
  needs_approval: {
    label: 'Needs a second person',
    cls: 'bg-warning-soft text-amber-deep',
    help: 'These phrases can be true, but someone with approval rights must confirm before the text goes out.',
  },
  blocked: {
    label: 'Blocked',
    cls: 'bg-signal-soft text-danger',
    help: 'This text promises something we do not control (a job, placement, salary or "no interview"). Remove it; it cannot be approved.',
  },
};

const ClaimsBody: React.FC = () => {
  const [text, setText] = useState('');
  const [result, setResult] = useState<ClaimsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [context, setContext] = useState('');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSent(null);
    if (timer.current) clearTimeout(timer.current);
    if (!text.trim()) {
      setResult(null);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        setResult(await hqPost<ClaimsResult>('/claims/check', { text }));
        setError(null);
      } catch (e: any) {
        setError(e.message);
      }
    }, 400);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [text]);

  const spans = useMemo(() => spansOf(result), [result]);
  const findings = result ? [...result.blocked, ...result.warnings].sort((a, b) => a.index - b.index) : [];

  const requestApproval = async () => {
    setError(null);
    try {
      await hqPost('/claims/override', { text, context, note });
      setSent('Sent for approval. You will get an alert when it is decided.');
      setNote('');
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <>
      <PageTitle
        title="Claims checker"
        lead="Paste any email, page, proposal or message about the Fellowship. We guarantee only what we control; jobs, placements and earnings are never promised."
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel title="Text">
          <label className="sr-only" htmlFor="claims-text">
            Text to check
          </label>
          <textarea
            id="claims-text"
            className={textareaCls}
            rows={14}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={50000}
            placeholder="Paste the text here. It is checked as you type."
          />
          <p className="text-xs text-[--text-muted] mt-1 tabular-nums">{text.length.toLocaleString('en-IN')} / 50,000 characters</p>
        </Panel>

        <Panel title="Result">
          <ErrorNote message={error} />
          {!result ? (
            <p className="text-sm text-[--text-muted]">The result appears here.</p>
          ) : (
            <div className="space-y-4">
              <div>
                <span className={`inline-flex px-3 py-1 rounded-full text-sm font-bold ${VERDICT[result.status].cls}`}>{VERDICT[result.status].label}</span>
                <p className="text-sm text-body mt-2">{VERDICT[result.status].help}</p>
              </div>
              {findings.length > 0 && (
                <>
                  <div className="rounded-xl border border-line bg-app-warm p-3 max-h-64 overflow-auto">
                    <Highlighted text={text} spans={spans} />
                  </div>
                  <ul className="space-y-2">
                    {findings.map((f, i) => (
                      <li key={i} className="text-sm">
                        <span className={`font-bold ${f.severity === 'blocked' ? 'text-danger' : 'text-amber-deep'}`}>
                          {f.severity === 'blocked' ? 'Blocked' : 'Check'}: &ldquo;{f.match}&rdquo;
                        </span>
                        <span className="text-body"> — {f.message}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {result.status === 'needs_approval' && (
                <div className="border-t border-line pt-4 space-y-3">
                  <p className="text-sm font-semibold text-heading">Ask a second person to approve this text</p>
                  <label className="block text-sm font-semibold text-heading">
                    Where it will be used
                    <input className={`${inputCls} mt-1`} value={context} onChange={(e) => setContext(e.target.value)} maxLength={200} placeholder="GLA orientation email" />
                  </label>
                  <label className="block text-sm font-semibold text-heading">
                    Why the flagged phrases are true and fair
                    <textarea className={`${textareaCls} mt-1`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
                  </label>
                  <button onClick={requestApproval} className="btn btn-primary px-4 text-sm focus-ring" disabled={!note.trim()}>
                    Send for approval
                  </button>
                  {sent && (
                    <p className="text-sm font-semibold text-success">
                      {sent}{' '}
                      <Link href="/hq/approvals" className="text-link underline">
                        See my requests
                      </Link>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
};

export default function HqClaimsPage() {
  return (
    <HqPage title="Claims checker">
      <ClaimsBody />
    </HqPage>
  );
}
