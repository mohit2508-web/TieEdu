import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

type SeatStatus = 'expected' | 'checked_in' | 'in_exam' | 'paused' | 'submitted' | 'terminated' | 'absent';
interface Seat { candidateId: string; name: string; examId: string; seat: string; status: SeatStatus; checkedInAt: string | null; checkedInBy: string | null; strikes: number }
interface View {
  sitting: { title: string; opensAt: string; closesAt: string; spacing: boolean; seb: boolean };
  centre: { name: string; city: string; address: string; rows: number; cols: number; blocked: string[]; networks: string[]; usable: string[] };
  seats: Seat[];
  counts: { seated: number; unseated: number; expected: number; checkedIn: number; inExam: number; submitted: number; absent: number };
  notes: { noteId: string; name: string | null; kind: string; body: string; by: string | null; at: string }[];
  can: { manage: boolean };
}
interface Card { candidateId: string; name: string; examId: string; college: string | null; seat: string; checkedInAt: string | null; absent: boolean }

const ROW = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`);
const CLS: Record<SeatStatus, string> = {
  expected: 'border-rule bg-card',
  checked_in: 'border-teal bg-teal-soft',
  in_exam: 'border-teal bg-teal text-white',
  paused: 'border-signal bg-signal-soft',
  submitted: 'border-ok bg-ok/15',
  terminated: 'border-danger bg-danger-soft',
  absent: 'border-rule bg-rule/60 text-ink-soft',
};
const TEXT: Record<SeatStatus, string> = { expected: 'Expected', checked_in: 'Checked in', in_exam: 'In exam', paused: 'Paused', submitted: 'Submitted', terminated: 'Ended', absent: 'Absent' };

/** QR scanning with the browser's own detector (Chrome on Android); typing the code always works. */
function Scanner({ onCode, onClose }: { onCode: (c: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    const Det = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!Det) {
      setErr('This browser cannot scan QR codes. Type the 8-character code instead.');
      return;
    }
    let stream: MediaStream | null = null;
    let stop = false;
    const det = new Det({ formats: ['qr_code'] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then(async (s) => {
        stream = s;
        if (!video.current) return;
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
        const tick = async () => {
          if (stop || !video.current) return;
          try {
            const found = await det.detect(video.current);
            if (found[0]?.rawValue) {
              onCode(found[0].rawValue);
              return;
            }
          } catch {
            /* next frame */
          }
          setTimeout(tick, 300);
        };
        void tick();
      })
      .catch(() => setErr('The camera could not start. Allow the camera, or type the code.'));
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);
  return (
    <div className="space-y-2">
      {err ? <Notice kind="warn">{err}</Notice> : <video ref={video} muted playsInline className="w-full max-w-sm rounded-lg bg-ink" aria-label="Camera for scanning the QR code" />}
      <button className="btn-ghost" onClick={onClose}>
        Close camera
      </button>
    </div>
  );
}

function Door() {
  const router = useRouter();
  const id = typeof router.query.sittingId === 'string' ? router.query.sittingId : '';
  const [v, setV] = useState<View | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const [card, setCard] = useState<Card | null>(null);
  const [idOk, setIdOk] = useState(false);
  const [refuse, setRefuse] = useState('');
  const [sel, setSel] = useState<Seat | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [why, setWhy] = useState('');
  const [inc, setInc] = useState('');
  const codeBox = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    if (id) api<View>(`/ops/sittings/${id}/centre`).then(setV, (e) => setError(errText(e)));
  }, [id]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      load();
      return true;
    } catch (e) {
      setError(errText(e));
      return false;
    }
  };
  const find = useCallback(
    async (raw: string) => {
      setScan(false);
      setError('');
      setMsg('');
      setCard(null);
      setIdOk(false);
      setRefuse('');
      try {
        setCard(await api<Card>(`/ops/sittings/${id}/checkin/lookup`, { body: { code: raw } }));
      } catch (e) {
        setError(errText(e));
      }
    },
    [id]
  );
  const next = () => {
    setCard(null);
    setCode('');
    setIdOk(false);
    codeBox.current?.focus();
  };

  if (!v) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const bySeat = new Map(v.seats.map((s) => [s.seat, s]));
  const usable = new Set(v.centre.usable);
  const c = v.counts;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/ops/door" className="text-teal underline">
          ← Centre exams
        </Link>
      </p>
      <PageHead title={v.sitting.title} sub={`${v.centre.name}, ${v.centre.city} · ${fmtDate(v.sitting.opensAt)}${v.sitting.seb ? ' · Safe Exam Browser' : ''}`} />
      <section aria-label="Counts" className="mb-4 flex flex-wrap gap-2 text-sm">
        {[
          ['Expected', c.expected],
          ['Checked in', c.checkedIn],
          ['In exam', c.inExam],
          ['Submitted', c.submitted],
          ['Absent', c.absent],
        ].map(([l, n]) => (
          <span key={l} className="rounded-full border border-rule bg-card px-3 py-1">
            {l}: <strong>{n}</strong>
          </span>
        ))}
        {c.unseated > 0 && <span className="rounded-full bg-danger-soft px-3 py-1 text-danger">{c.unseated} without a seat</span>}
        {v.centre.networks.length === 0 && <span className="rounded-full bg-signal-soft px-3 py-1">No lab network set: any network is accepted</span>}
      </section>
      <div className="mb-4 space-y-2" aria-live="polite">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>

      <section className="card mb-6 space-y-3" aria-labelledby="door-h">
        <h2 id="door-h" className="text-lg font-bold">
          Check in at the door
        </h2>
        {!card && (
          <>
            {scan ? (
              <Scanner onCode={find} onClose={() => setScan(false)} />
            ) : (
              <button className="btn-primary" onClick={() => setScan(true)}>
                Scan QR code
              </button>
            )}
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void find(code);
              }}
            >
              <label className="text-sm">
                <span className="font-semibold">Or type the door code</span>
                <input ref={codeBox} className="input mt-1 w-44 font-mono uppercase tracking-widest" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
              </label>
              <button className="btn-ghost" disabled={code.replace(/\s/g, '').length < 8}>
                Find
              </button>
            </form>
          </>
        )}
        {card && (
          <div className="space-y-3 rounded-lg border-2 border-teal p-4">
            <p className="text-2xl font-bold">{card.name}</p>
            <p className="text-sm">
              {card.examId}
              {card.college ? ` · ${card.college}` : ''}
            </p>
            <p className="text-lg">
              Seat <strong className="text-3xl">{card.seat}</strong>
            </p>
            {card.checkedInAt ? (
              <Notice kind="ok">Already checked in at {fmtDate(card.checkedInAt)}.</Notice>
            ) : (
              <>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1 h-5 w-5" checked={idOk} onChange={(e) => setIdOk(e.target.checked)} />
                  <span>I checked a photo ID (college ID, Aadhaar, PAN, licence…) and the name and face match.</span>
                </label>
                <button className="btn-primary w-full py-3 text-base" disabled={!idOk} onClick={async () => (await run(() => api(`/ops/sittings/${id}/seats/${card.candidateId}/checkin`, { body: { idChecked: true } }), `${card.name} checked in: seat ${card.seat}.`)) && next()}>
                  Let in: seat {card.seat}
                </button>
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold text-danger">Refuse entry</summary>
                  <label className="mt-2 block">
                    <span>Why (recorded)</span>
                    <input className="input mt-1" value={refuse} onChange={(e) => setRefuse(e.target.value)} />
                  </label>
                  <button className="btn-ghost mt-2 border-danger text-danger" disabled={refuse.trim().length < 10} onClick={async () => (await run(() => api(`/ops/sittings/${id}/seats/${card.candidateId}/refuse`, { body: { reason: refuse } }), 'Entry refused and recorded.')) && next()}>
                    Refuse entry
                  </button>
                </details>
              </>
            )}
            <button className="btn-ghost" onClick={next}>
              Next candidate
            </button>
          </div>
        )}
      </section>

      <section className="mb-6" aria-labelledby="map-h">
        <h2 id="map-h" className="mb-2 text-lg font-bold">
          Seat map <span className="text-xs font-normal text-ink-soft">(front of the room at the top)</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-1" aria-label="Seats">
            <tbody>
              {Array.from({ length: v.centre.rows }, (_, r) => (
                <tr key={r}>
                  <th scope="row" className="pr-1 text-xs text-ink-soft">
                    {ROW(r)}
                  </th>
                  {Array.from({ length: v.centre.cols }, (_, col) => {
                    const label = `${ROW(r)}${col + 1}`;
                    const s = bySeat.get(label);
                    if (v.centre.blocked.includes(label)) return <td key={label} className="h-12 w-14 rounded bg-rule/40 text-center text-[10px] text-ink-soft">{label}<br />off</td>;
                    if (!s) return <td key={label} className={`h-12 w-14 rounded border border-dashed text-center text-[10px] text-ink-soft ${usable.has(label) ? 'border-rule' : 'border-transparent'}`}>{label}</td>;
                    return (
                      <td key={label}>
                        <button className={`h-12 w-14 rounded border text-[10px] leading-tight ${CLS[s.status]} ${sel?.seat === label ? 'ring-2 ring-signal' : ''}`} onClick={() => setSel(s)} aria-label={`Seat ${label}: ${s.name}, ${TEXT[s.status]}`}>
                          <strong>{label}</strong>
                          <br />
                          {s.name.split(' ')[0].slice(0, 8)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-ink-soft">White: expected · light green: checked in · green: in the exam · grey: absent · red: ended.</p>
      </section>

      {sel && (
        <section className="card mb-6 space-y-3" aria-labelledby="sel-h">
          <div className="flex justify-between gap-2">
            <div>
              <h2 id="sel-h" className="text-lg font-bold">
                {sel.seat}: {sel.name}
              </h2>
              <p className="text-sm text-ink-soft">
                {sel.examId} · {TEXT[sel.status]}
                {sel.checkedInAt ? ` · checked in ${fmtDate(sel.checkedInAt)} by ${sel.checkedInBy}` : ''}
                {sel.strikes ? ` · ${sel.strikes} warning(s)` : ''}
              </p>
            </div>
            <button className="btn-ghost" onClick={() => setSel(null)}>
              Close
            </button>
          </div>
          {sel.status === 'expected' && (
            <button className="btn-ghost" onClick={() => run(() => api(`/ops/sittings/${id}/seats/${sel.candidateId}/absent`, { body: {} }), `${sel.name} marked absent.`)}>
              Mark absent
            </button>
          )}
          <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-end">
            <label className="block text-sm">
              <span className="font-semibold">Move to seat</span>
              <input className="input mt-1 w-full uppercase sm:w-24" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} />
            </label>
            <label className="block text-sm sm:min-w-0 sm:flex-1">
              <span className="font-semibold">Why</span>
              <input className="input mt-1" value={why} onChange={(e) => setWhy(e.target.value)} />
            </label>
            <button className="btn-ghost" disabled={!moveTo || why.trim().length < 5} onClick={async () => (await run(() => api(`/ops/sittings/${id}/seats/${sel.candidateId}/move`, { body: { seat: moveTo, reason: why } }), `Moved to ${moveTo.toUpperCase()}.`)) && (setSel(null), setMoveTo(''), setWhy(''))}>
              Move
            </button>
          </div>
          <label className="block text-sm">
            <span className="font-semibold">Write an incident</span>
            <span className="block text-xs text-ink-soft">For example: phone found, talking, someone else typing. It goes to the integrity review with this exam.</span>
            <textarea className="input mt-1 h-20" maxLength={500} value={inc} onChange={(e) => setInc(e.target.value)} />
          </label>
          <button className="btn-ghost border-danger text-danger" disabled={inc.trim().length < 10} onClick={async () => (await run(() => api(`/ops/sittings/${id}/seats/${sel.candidateId}/incident`, { body: { note: inc } }), 'Incident recorded.')) && setInc('')}>
            Record incident
          </button>
        </section>
      )}

      {v.notes.length > 0 && (
        <section className="card space-y-2" aria-labelledby="notes-h">
          <h2 id="notes-h" className="font-bold">
            Notes
          </h2>
          <ul className="space-y-1 text-sm">
            {v.notes.map((n) => (
              <li key={n.noteId}>
                <span className="text-xs text-ink-soft">{fmtDate(n.at)}</span> · <strong>{n.kind.replace('_', ' ')}</strong>
                {n.name ? ` · ${n.name}` : ''}: {n.body} <span className="text-xs text-ink-soft">({n.by})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function DoorPage() {
  return (
    <OpsShell title="Door check-in">
      <Door />
    </OpsShell>
  );
}
