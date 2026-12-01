import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FlaskConical, Plus, Trash2, X, XCircle } from 'lucide-react';
import { BENCH_EXAMPLES, BENCH_EXPECTS, BENCH_LIMITS, badgeById, benchEarns, cleanBench, runBench, type AgentSpec, type BenchCase, type BenchExpect, type BenchResult, type Mission, type SandboxDef } from '@/lib/agentkit';
import { runBenchOnServer } from '@/lib/agentlab/account';
import type { Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * Test Bench (Maker band): write your own tests for your agent and run them
 * all. Tests are kept on this device. Signed-in learners can send a good set
 * to be checked on the server for XP (the server runs the tests itself).
 */

const T = {
  en: {
    title: 'Test Bench',
    sub: 'One good try proves nothing. Write questions and what a right reply must do, then run them all.',
    question: 'Question',
    expect: 'A right reply…',
    text: 'Words',
    add: 'Add a test',
    examples: 'Add example tests',
    run: 'Run all tests',
    running: 'Testing…',
    passed: (p: number, t: number) => `${p} of ${t} passed`,
    reply: 'It said',
    noReply: '(no reply)',
    earn: 'Check on the server for XP',
    earnNote: `For XP: at least ${BENCH_LIMITS.minCases} different questions, one your agent should NOT know, and every test passing.`,
    earned: (n: number) => `+${n} XP! Great testing.`,
    already: 'Checked. XP for this mission was already earned.',
    signIn: 'Sign in to earn XP for your tests.',
    close: 'Close',
    remove: 'Remove this test',
    empty: 'No tests yet. Add one, or start from the examples.',
  },
  hi: {
    title: 'टेस्ट बेंच',
    sub: 'एक बार ठीक चलना कुछ साबित नहीं करता। सवाल लिखो और बताओ कि सही जवाब को क्या करना चाहिए, फिर सब चलाओ।',
    question: 'सवाल',
    expect: 'सही जवाब…',
    text: 'शब्द',
    add: 'टेस्ट जोड़ो',
    examples: 'उदाहरण टेस्ट जोड़ो',
    run: 'सारे टेस्ट चलाओ',
    running: 'जाँच रहे हैं…',
    passed: (p: number, t: number) => `${t} में से ${p} पास`,
    reply: 'उसने कहा',
    noReply: '(कोई जवाब नहीं)',
    earn: 'XP के लिए server पर जाँचो',
    earnNote: `XP के लिए: कम से कम ${BENCH_LIMITS.minCases} अलग सवाल, एक ऐसा जो एजेंट को नहीं पता होना चाहिए, और हर टेस्ट पास।`,
    earned: (n: number) => `+${n} XP! बढ़िया टेस्टिंग।`,
    already: 'जाँच हो गई। इस मिशन का XP पहले ही मिल चुका है।',
    signIn: 'अपने टेस्ट पर XP के लिए साइन इन करो।',
    close: 'बंद करो',
    remove: 'यह टेस्ट हटाओ',
    empty: 'अभी कोई टेस्ट नहीं। एक जोड़ो, या उदाहरणों से शुरू करो।',
  },
};

const KEY = (missionId: string) => `tieedu.pg.v1.bench.${missionId}`;
const load = (missionId: string): BenchCase[] => {
  try {
    return cleanBench(JSON.parse(localStorage.getItem(KEY(missionId)) || '[]'));
  } catch {
    return [];
  }
};
let n = 0;
const newId = () => `t${Date.now().toString(36)}${n++}`;

export function TestBench({ open, onClose, spec, sandbox, mission, workspace, signedIn, canEarn = true, lang }: { open: boolean; onClose: () => void; spec: AgentSpec; sandbox: SandboxDef; mission: Mission; workspace: unknown; signedIn: boolean; canEarn?: boolean; lang: Lang }) {
  const t = T[lang];
  const [cases, setCases] = useState<Array<BenchCase & { text?: string }>>([]);
  const [results, setResults] = useState<Record<string, BenchResult>>({});
  const [summary, setSummary] = useState<{ passed: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [server, setServer] = useState<{ msg: string; ok: boolean } | null>(null);
  const firstInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setCases(load(mission.id));
    setResults({});
    setSummary(null);
    setServer(null);
  }, [open, mission.id]);
  const save = (list: Array<BenchCase & { text?: string }>) => {
    setCases(list);
    setSummary(null);
    try {
      localStorage.setItem(KEY(mission.id), JSON.stringify(list));
    } catch {
      /* storage off: tests stay for this visit */
    }
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;

  const valid = cleanBench(cases);
  const runAll = async () => {
    setBusy(true);
    setServer(null);
    const r = await runBench(spec, sandbox, mission, valid);
    setResults(Object.fromEntries(r.results.map((x) => [x.id, x])));
    setSummary({ passed: r.passed, total: r.total });
    setBusy(false);
  };
  const earn = async () => {
    setBusy(true);
    try {
      const r = await runBenchOnServer(mission.id, workspace, valid);
      setResults(Object.fromEntries(r.results.map((x) => [x.id, { ...x, why: undefined }])));
      setSummary({ passed: r.passed, total: r.total });
      if (!r.earns) setServer({ msg: r.why?.[lang] || t.earnNote, ok: false });
      else setServer({ msg: r.xp_gained ? `${t.earned(r.xp_gained)}${r.new_badges.length ? ` 🏅 ${r.new_badges.map((b) => badgeById(b)?.name || b).join(', ')}` : ''}` : t.already, ok: true });
    } catch (e) {
      setServer({ msg: (e as Error).message, ok: false });
    } finally {
      setBusy(false);
    }
  };
  const local = summary ? benchEarns(valid, summary.passed) : null;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-labelledby="tb-title" onClick={onClose}>
      <div className="flex h-full w-full max-w-[640px] flex-col gap-3 overflow-y-auto bg-[#FFF8EE] p-5 text-[#2A1E14] shadow-2xl" onClick={(e) => e.stopPropagation()} data-testid="test-bench">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#E6F4F6]" aria-hidden>
            <FlaskConical className="h-6 w-6 text-[#0E5A6B]" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="tb-title" className="text-[24px] font-extrabold leading-tight">
              {t.title}
            </h2>
            <p className="text-[14px] text-[#5A4A3B]">{t.sub}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t.close} className="grid h-10 w-10 place-items-center rounded-full border border-[#EADFCC] bg-[#FFFFFF]">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {!cases.length && <p className="rounded-2xl border-2 border-dashed border-[#EADFCC] p-4 text-center text-[14px] text-[#6B5B4B]">{t.empty}</p>}
        <ol className="flex flex-col gap-2" data-testid="bench-cases">
          {cases.map((c, i) => {
            const r = results[c.id];
            const needsText = BENCH_EXPECTS.find((e) => e.id === c.expect)?.needsText;
            return (
              <li key={c.id} className={cn('flex flex-col gap-2 rounded-2xl border-2 bg-[#FFFFFF] p-3', r ? (r.pass ? 'border-[#9FD8B5]' : 'border-[#F1A08C]') : 'border-[#EADFCC]')} data-testid="bench-case" data-pass={r ? String(r.pass) : ''}>
                <div className="flex items-center gap-2">
                  <span className="w-6 text-center font-extrabold text-[#0E5A6B]">{r ? (r.pass ? <CheckCircle2 className="h-5 w-5 text-[#146C45]" aria-label="pass" /> : <XCircle className="h-5 w-5 text-[#B42318]" aria-label="fail" />) : i + 1}</span>
                  <input
                    ref={i === cases.length - 1 ? firstInput : undefined}
                    value={c.question}
                    maxLength={BENCH_LIMITS.question}
                    onChange={(e) => save(cases.map((x) => (x.id === c.id ? { ...x, question: e.target.value } : x)))}
                    placeholder={t.question}
                    aria-label={`${t.question} ${i + 1}`}
                    className="h-10 min-w-0 flex-1 rounded-xl border-2 border-[#EADFCC] px-3 text-[15px]"
                    data-testid="bench-question"
                  />
                  <button type="button" onClick={() => save(cases.filter((x) => x.id !== c.id))} aria-label={t.remove} className="grid h-9 w-9 place-items-center rounded-xl text-[#9A2A12]">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-8">
                  <select value={c.expect} onChange={(e) => save(cases.map((x) => (x.id === c.id ? { ...x, expect: e.target.value as BenchExpect } : x)))} aria-label={`${t.expect} ${i + 1}`} className="h-10 rounded-xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-2 text-[14px] font-semibold" data-testid="bench-expect">
                    {BENCH_EXPECTS.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.label[lang]}
                      </option>
                    ))}
                  </select>
                  {needsText && (
                    <input value={c.text || ''} maxLength={BENCH_LIMITS.text} onChange={(e) => save(cases.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)))} placeholder={t.text} aria-label={`${t.text} ${i + 1}`} className="h-10 min-w-[120px] flex-1 rounded-xl border-2 border-[#EADFCC] px-3 text-[14px]" data-testid="bench-text" />
                  )}
                </div>
                {r && (
                  <p className="rounded-xl bg-[#FBF6EC] px-3 py-2 text-[13px]">
                    <b>{t.reply}:</b> {r.reply || t.noReply}
                    {!r.pass && r.why && <span className="mt-1 block font-semibold text-[#B42318]">{r.why[lang]}</span>}
                  </p>
                )}
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={cases.length >= BENCH_LIMITS.cases}
            onClick={() => {
              save([...cases, { id: newId(), question: '', expect: 'contains', text: '' }]);
              setTimeout(() => firstInput.current?.focus(), 0);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-3 py-2 text-[14px] font-bold"
            data-testid="bench-add"
          >
            <Plus className="h-4 w-4" aria-hidden /> {t.add}
          </button>
          {(BENCH_EXAMPLES[sandbox.id] || []).length > 0 && (
            <button type="button" onClick={() => save([...cases, ...BENCH_EXAMPLES[sandbox.id].map((x) => ({ ...x, id: newId() }))].slice(0, BENCH_LIMITS.cases))} className="rounded-xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-3 py-2 text-[14px] font-bold" data-testid="bench-examples">
              {t.examples}
            </button>
          )}
        </div>

        <button type="button" disabled={busy || !valid.length} onClick={() => void runAll()} className="h-12 rounded-2xl bg-[#0E5A6B] text-[17px] font-extrabold text-white disabled:opacity-50" data-testid="bench-run">
          {busy ? t.running : t.run}
        </button>
        {summary && (
          <p className={cn('rounded-2xl px-4 py-3 text-center text-[17px] font-extrabold', summary.passed === summary.total ? 'bg-[#EEF8E8] text-[#146C45]' : 'bg-[#FFF1D6] text-[#7A4B00]')} data-testid="bench-summary">
            {t.passed(summary.passed, summary.total)}
          </p>
        )}
        {canEarn && (
        <div className="flex flex-col gap-2 rounded-2xl bg-[#EEF1FF] p-3 text-[13px] text-[#1F2A5C]">
          <span>{local && !local.ok && local.why ? local.why[lang] : t.earnNote}</span>
          {signedIn ? (
            <button type="button" disabled={busy || !valid.length} onClick={() => void earn()} className="self-start rounded-xl bg-[#1F2A5C] px-3 py-2 font-extrabold text-white disabled:opacity-50" data-testid="bench-earn">
              {t.earn}
            </button>
          ) : (
            <span className="font-bold">{t.signIn}</span>
          )}
          {server && (
            <span role="status" className={cn('font-bold', server.ok ? 'text-[#146C45]' : 'text-[#B42318]')} data-testid="bench-server">
              {server.msg}
            </span>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
