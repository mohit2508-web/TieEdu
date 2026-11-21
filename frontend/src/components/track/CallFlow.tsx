import React, { useCallback, useEffect, useRef, useState } from 'react';
import { tsend } from '@/lib/trackApi';
import { Button, Field, inputCls, Sheet, toast } from './ui';

/**
 * The call feature (CAMPUS_TRACK_PLAN.md §3.2):
 *  1. "Call" → choose student or parent.
 *  2. The server records the start time at once and returns the number.
 *  3. Phones open the dialer (tel:); desktops show the number to dial.
 *  4. Coming back to the tab opens "How did the call go?" with the minutes
 *     away pre-filled. Closing without notes leaves the call "Notes pending".
 */

export interface CallTarget { target: 'student' | 'parent1' | 'parent2'; label: string; phone?: string }
export interface CallStudent { id: string; name: string; targets?: CallTarget[] }
export interface PendingCall { id: string; student_id: string; student_name?: string; started_at: string; spoke_to: string; outcome?: string; notes?: string; duration_min?: number | null; reason_code?: string; follow_up_on?: string | null; visible_to_student?: boolean }

const isPhone = () => typeof window !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.matchMedia('(pointer: coarse)').matches);

export const OUTCOMES = [
  { id: 'connected', label: 'Connected' },
  { id: 'no_answer', label: 'No answer' },
  { id: 'busy', label: 'Busy' },
  { id: 'switched_off', label: 'Switched off' },
  { id: 'wrong_number', label: 'Wrong number' },
];
export const REASONS = [
  { id: 'absence', label: 'Absence' },
  { id: 'low_marks', label: 'Low marks' },
  { id: 'not_attentive', label: 'Not attentive' },
  { id: 'motivation', label: 'Motivation' },
  { id: 'family', label: 'Family issue' },
  { id: 'health', label: 'Health' },
  { id: 'progress_update', label: 'Progress update' },
  { id: 'other', label: 'Other' },
];
export const outcomeLabel = (id?: string) => OUTCOMES.find((o) => o.id === id)?.label || 'Notes pending';
export const reasonLabel = (id?: string) => REASONS.find((o) => o.id === id)?.label || id || '';

export function useCallFlow(onChange?: () => void) {
  const [choose, setChoose] = useState<CallStudent | null>(null);
  const [active, setActive] = useState<{ call: PendingCall; phone: string; name: string; startedAt: number } | null>(null);
  const [editing, setEditing] = useState<{ call: PendingCall; name: string; minutes: number | null } | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const dial = useCallback(async (s: CallStudent, target: CallTarget['target']) => {
    setChoose(null);
    try {
      const r = await tsend<{ call: PendingCall; phone: string }>('POST', '/calls', { student_id: s.id, target });
      setActive({ call: r.call, phone: r.phone, name: s.name, startedAt: Date.now() });
      onChange?.();
      if (isPhone()) window.location.href = `tel:${r.phone}`;
    } catch (e: any) {
      toast(e?.message || 'Could not start the call.', 'err');
    }
  }, [onChange]);

  const start = useCallback((s: CallStudent) => {
    const targets = s.targets?.filter((t) => t.phone !== '') || [];
    if (targets.length === 1) void dial(s, targets[0].target);
    else setChoose(s);
  }, [dial]);

  const finish = useCallback(() => {
    const a = activeRef.current;
    if (!a) return;
    const minutes = Math.max(0, Math.round(((Date.now() - a.startedAt) / 60000) * 10) / 10);
    setActive(null);
    setEditing({ call: a.call, name: a.name, minutes });
  }, []);

  // Back from the dialer → ask for notes.
  useEffect(() => {
    const onVis = () => {
      const a = activeRef.current;
      if (document.visibilityState === 'visible' && a && Date.now() - a.startedAt > 4000) finish();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [finish]);

  const openNotes = useCallback((call: PendingCall, name: string) => setEditing({ call, name, minutes: call.duration_min ?? null }), []);

  const ui = (
    <>
      <Sheet open={!!choose} onClose={() => setChoose(null)} title={`Call about ${choose?.name || ''}`}>
        <div className="grid gap-2">
          {(choose?.targets?.length ? choose.targets : [
            { target: 'student' as const, label: 'Student' },
            { target: 'parent1' as const, label: 'Parent / guardian' },
            { target: 'parent2' as const, label: 'Second parent' },
          ]).map((t) => (
            <button key={t.target} disabled={t.phone === ''} onClick={() => choose && dial(choose, t.target)}
              className="flex items-center justify-between rounded-xl border border-line px-4 py-3 text-left hover:bg-paper disabled:opacity-40">
              <span className="font-medium text-heading">{t.label}</span>
              <span className="text-sm text-muted">{t.phone === '' ? 'No number' : t.phone || 'Call'}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">The call time is saved as soon as you tap. Your phone will open the dialer.</p>
      </Sheet>

      <Sheet open={!!active} onClose={finish} title={`Calling about ${active?.name || ''}`}
        footer={<Button variant="primary" onClick={finish}>Call ended — add notes</Button>}>
        <div className="text-center">
          <div className="text-xs uppercase tracking-wide text-muted">Dial this number</div>
          <a href={active ? `tel:${active.phone}` : undefined} className="mt-1 block text-3xl font-bold tabular-nums text-heading">{active?.phone}</a>
          <div className="mt-3 flex justify-center gap-2">
            <Button size="sm" onClick={() => { if (active) { void navigator.clipboard?.writeText(active.phone); toast('Number copied'); } }}>Copy number</Button>
            <a href={active ? `tel:${active.phone}` : undefined} className="inline-flex items-center rounded-xl border border-line px-2.5 py-1.5 text-xs font-medium text-heading hover:bg-paper">Open dialer</a>
          </div>
          <p className="mt-4 text-xs text-muted">Started at {active ? new Date(active.startedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : ''}. When you come back, the notes form opens by itself.</p>
        </div>
      </Sheet>

      {editing && <CallNotes key={editing.call.id} call={editing.call} name={editing.name} minutes={editing.minutes} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange?.(); }} />}
    </>
  );

  return { start, openNotes, ui };
}

function CallNotes({ call, name, minutes, onClose, onSaved }: { call: PendingCall; name: string; minutes: number | null; onClose: () => void; onSaved: () => void }) {
  const [outcome, setOutcome] = useState(call.outcome || '');
  const [spoke, setSpoke] = useState(call.spoke_to || 'student');
  const [duration, setDuration] = useState(minutes === null ? '' : String(minutes));
  const [reason, setReason] = useState(call.reason_code || '');
  const [notes, setNotes] = useState(call.notes || '');
  const [follow, setFollow] = useState(call.follow_up_on || '');
  const [visible, setVisible] = useState(call.visible_to_student ?? true);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!outcome) return toast('Choose how the call went.', 'err');
    setBusy(true);
    try {
      await tsend('PUT', `/calls/${call.id}`, {
        outcome, spoke_to: spoke, duration_min: duration === '' ? null : Number(duration), reason_code: reason, notes,
        follow_up_on: follow || null, visible_to_student: visible,
      });
      toast('Call saved');
      onSaved();
    } catch (e: any) {
      toast(e?.message || 'Could not save.', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={`How did the call go? · ${name}`}
      footer={<><Button variant="ghost" onClick={onClose}>Later</Button><Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save call'}</Button></>}>
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 text-xs font-medium text-muted">Outcome</div>
          <div className="flex flex-wrap gap-2">
            {OUTCOMES.map((o) => (
              <button key={o.id} type="button" onClick={() => setOutcome(o.id)}
                className={`rounded-full border px-3 py-1.5 text-sm ${outcome === o.id ? 'trk-accent-bg border-transparent text-white' : 'border-line text-body hover:bg-paper'}`}>{o.label}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Spoke to">
            <select className={inputCls} value={spoke} onChange={(e) => setSpoke(e.target.value)}>
              {['student', 'father', 'mother', 'guardian', 'parent'].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
            </select>
          </Field>
          <Field label="Minutes" hint="Filled from your time away">
            <input className={inputCls} inputMode="decimal" value={duration} onChange={(e) => setDuration(e.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
        </div>
        <Field label="Reason">
          <select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Choose…</option>
            {REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </Field>
        <Field label="What was discussed">
          <textarea className={`${inputCls} min-h-[96px]`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Was unwell with fever. Will attend from Monday and take the missed weekly test." />
        </Field>
        <div className="grid grid-cols-2 items-end gap-3">
          <Field label="Follow up on (optional)">
            <input className={inputCls} type="date" value={follow} onChange={(e) => setFollow(e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 pb-2 text-sm text-body">
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="h-4 w-4" />
            Student can see this
          </label>
        </div>
      </div>
    </Sheet>
  );
}
