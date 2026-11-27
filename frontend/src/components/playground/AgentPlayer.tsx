import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Send } from 'lucide-react';
import { AgentRun, freeMission, workspaceToSpec } from '@/lib/agentkit';
import type { BWorkspace, SandboxDef, SandboxEvent, Trace } from '@/lib/agentkit';
import { MOTION } from '@/lib/agentkit-ui/palette';
import type { Lang } from '@/lib/playground/i18n';
import { WorldView } from './WorldView';
import { cn } from '@/lib/cn';

/**
 * "Try it" for someone's agent (plan §17, phase D): the world, Run, the send
 * buttons and what the agent did. No blocks editor: just watch it work.
 * Used by the gallery now and by the Store next.
 */

const T = {
  en: { run: 'Run', reset: 'Start again', send: 'Send to the agent', did: 'What it did', empty: 'Press Run, then send something.', waiting: 'Waiting for something to happen…' },
  hi: { run: 'चलाओ', reset: 'फिर से', send: 'एजेंट को भेजो', did: 'इसने क्या किया', empty: 'Run दबाओ, फिर कुछ भेजो।', waiting: 'कुछ होने का इंतज़ार…' },
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function AgentPlayer({ sandbox, workspace, name, lang }: { sandbox: SandboxDef<any>; workspace: BWorkspace; name: string; lang: Lang }) {
  const t = T[lang];
  const mission = useMemo(() => freeMission(sandbox), [sandbox]);
  const spec = useMemo(() => workspaceToSpec(workspace, { sandbox, name, band: sandbox.band }).spec, [workspace, sandbox, name]);
  const runRef = useRef<AgentRun | null>(null);
  const busy = useRef(false);
  const [trace, setTrace] = useState<Trace>([]);
  const [playing, setPlaying] = useState(false);
  const [, force] = useState(0);

  const ensure = useCallback(() => {
    if (!runRef.current) runRef.current = new AgentRun({ spec, sandbox, mission, seed: 1, keepSnapshots: true });
    return runRef.current;
  }, [spec, sandbox, mission]);

  const play = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setPlaying(true);
    const r = ensure();
    for (let i = 0; i < 200 && !r.done; i++) {
      // Questions to a grown-up are answered "yes" in a demo.
      if (r.pending && !r.autoAnswer()) {
        if (r.pending.kind === 'approval') r.approve(r.pending.id, true);
        else r.reply('Yes');
      }
      await r.step();
      setTrace([...r.trace]);
      await sleep(MOTION.stepMs * 0.6);
    }
    busy.current = false;
    setPlaying(false);
    force((n) => n + 1);
  }, [ensure]);

  const send = (ev: SandboxEvent) => {
    const r = ensure();
    r.inject(ev);
    void play();
  };
  const reset = () => {
    runRef.current = null;
    setTrace([]);
  };

  const run = runRef.current;
  const at = Math.max(0, trace.length - 1);
  let state: unknown = sandbox.create(1);
  for (let i = at; run && i >= 0; i--)
    if (run.snapshots[i]) {
      state = run.snapshots[i];
      break;
    }
  const lines = trace.filter((e) => e.t === 'say' || e.t === 'tool' || e.t === 'event' || e.t === 'blocked');

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <div className="overflow-hidden rounded-3xl border-2 border-heading/80 bg-card shadow-[0_6px_0_rgb(42_30_20/.12)]">
          <WorldView sandbox={sandbox} state={state} trace={trace} at={at} mission={mission} lang={lang} />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void play()} disabled={playing} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#146C45] px-4 py-3 text-lg font-extrabold text-white shadow-[0_4px_0_rgb(14_79_50)] disabled:opacity-60">
            <Play className="h-5 w-5 fill-current" aria-hidden /> {t.run}
          </button>
          <button type="button" onClick={reset} disabled={playing} className="inline-flex items-center gap-1.5 rounded-2xl border border-line bg-card px-4 py-3 font-semibold text-heading disabled:opacity-50">
            <RotateCcw className="h-4 w-4" aria-hidden /> {t.reset}
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        {!!sandbox.manualEvents?.length && (
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-3">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              <Send className="h-3.5 w-3.5" aria-hidden /> {t.send}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {sandbox.manualEvents.map((m) => (
                <button key={m.label} type="button" disabled={playing} onClick={() => send(m.event)} className="flex items-center gap-2 rounded-xl border-2 border-line bg-paper px-2.5 py-2 text-left text-sm font-semibold text-heading transition hover:-translate-y-0.5 hover:border-signal disabled:opacity-60">
                  <span className="text-xl" aria-hidden>
                    {m.emoji || '⚡'}
                  </span>
                  <span className="leading-tight">{(lang === 'hi' && m.labelHi) || m.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex min-h-[140px] flex-col gap-1.5 rounded-2xl border border-line bg-card p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">{t.did}</p>
          {!lines.length ? (
            <p className="text-sm text-muted">{run ? t.waiting : t.empty}</p>
          ) : (
            <ol className="flex max-h-[260px] flex-col gap-1 overflow-y-auto" aria-live="polite">
              {lines.map((e, i) => (
                <li key={i} className={cn('rounded-lg px-2 py-1 text-sm', e.t === 'say' ? 'bg-[#5B3F9E]/10 font-semibold text-heading' : e.t === 'blocked' ? 'bg-danger/10 text-heading' : 'text-body')}>
                  {e.t === 'event' ? `⚡ ${[e.event.from, e.event.text].filter(Boolean).join(': ')}` : e.t === 'say' ? `💬 ${e.text}` : e.t === 'tool' ? `🔧 ${(lang === 'hi' && sandbox.toolLabelsHi?.[e.tool]) || sandbox.tools[e.tool]?.label || e.tool}${Object.values(e.args)[0] !== undefined ? ` ${String(Object.values(e.args)[0])}` : ''}` : `🛡 ${e.t === 'blocked' ? e.reason : ''}`}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
