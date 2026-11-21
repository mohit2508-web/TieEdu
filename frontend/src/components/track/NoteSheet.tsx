import { useEffect, useState } from 'react';
import { tsend } from '@/lib/trackApi';
import { Button, Field, inputCls, Sheet, toast, cx } from './ui';

/** Add a remark about a student; internal unless "Student can see" is ticked. */
export function NoteSheet({ student, onClose, onSaved }: { student: { id: string; name: string } | null; onClose: () => void; onSaved?: () => void }) {
  const [text, setText] = useState('');
  const [kind, setKind] = useState('general');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setText(''); setKind('general'); setVisible(false); }, [student]);
  const save = async () => {
    if (!student) return;
    setBusy(true);
    try {
      await tsend('POST', '/notes', { student_id: student.id, text, kind, visible_to_student: visible });
      toast('Remark saved');
      onSaved?.();
      onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!student} onClose={onClose} title={`Remark · ${student?.name || ''}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy || text.trim().length < 2} onClick={save}>Save remark</Button></>}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {[['general', 'General'], ['praise', 'Praise'], ['concern', 'Concern'], ['absence', 'Absence reason']].map(([id, label]) => (
            <button key={id} onClick={() => setKind(id)} className={cx('rounded-full border px-3 py-1 text-sm', kind === id ? 'trk-accent-bg border-transparent text-white' : 'border-line')}>{label}</button>
          ))}
        </div>
        <Field label="Remark"><textarea className={`${inputCls} min-h-[110px]`} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Student can see this remark</label>
        <p className="text-xs text-muted">Unticked remarks stay internal: only trainers and programme heads see them.</p>
      </div>
    </Sheet>
  );
}
