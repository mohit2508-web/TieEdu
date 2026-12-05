import { useEffect, useState } from 'react';
import { Notice } from '@/components/ui';
import { api, errText } from '@/lib/api';

interface Info { configKey: string; extraKeys: string[]; configUrl: string; launchUrl: string; downloadUrl: string }

/**
 * L3 set-up for the exam team: the .seb file, our computed Config Key, and
 * extra keys pasted from SEB itself. Pasting the key SEB shows makes the
 * check work even if a future SEB version computes the key differently.
 */
export default function SebStaffPanel({ sittingId, manage }: { sittingId: string; manage: boolean }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    api<Info>(`/ops/sittings/${sittingId}/seb`).then((r) => {
      setInfo(r);
      setText(r.extraKeys.join('\n'));
    }, (e) => setErr(errText(e)));
  }, [sittingId]);
  const save = async () => {
    setErr('');
    setMsg('');
    try {
      const r = await api<{ extraKeys: string[] }>(`/ops/sittings/${sittingId}/seb`, { method: 'PUT', body: { keys: text } });
      setText(r.extraKeys.join('\n'));
      setMsg(`Saved ${r.extraKeys.length} extra key(s).`);
    } catch (e) {
      setErr(errText(e));
    }
  };
  if (err && !info) return <Notice kind="error">{err}</Notice>;
  if (!info) return null;
  return (
    <section className="card mb-6 space-y-3" aria-labelledby="seb-staff-h">
      <h2 id="seb-staff-h" className="font-bold">
        Safe Exam Browser (L3)
      </h2>
      <p className="text-sm">
        Candidates open the exam from the lobby with &quot;Open in Safe Exam Browser&quot;. The paper only opens when SEB proves it has this exam&apos;s settings, and the rest of the exam must come from that same SEB window.
      </p>
      <div className="flex flex-wrap gap-2">
        <a className="btn-ghost" href={info.configUrl}>
          Download the .seb file
        </a>
        <a className="btn-ghost" href={info.downloadUrl} target="_blank" rel="noopener noreferrer">
          SEB download page
        </a>
      </div>
      <div>
        <p className="label">Config Key (computed by TiEEdu Exam)</p>
        <code className="block break-all rounded bg-paper p-2 font-mono text-xs">{info.configKey}</code>
      </div>
      <label className="block text-sm">
        <span className="font-semibold">Extra keys from SEB (one per line)</span>
        <span className="block text-xs text-ink-soft">Before the first exam: open the .seb file in SEB&apos;s configuration tool (or SEB &gt; About), copy its Config Key or Browser Exam Key and paste it here. Then take a test attempt.</span>
        <textarea className="input mt-1 h-24 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} disabled={!manage} />
      </label>
      {manage && (
        <button className="btn-ghost" onClick={save}>
          Save keys
        </button>
      )}
      {msg && <Notice kind="ok">{msg}</Notice>}
      {err && <Notice kind="error">{err}</Notice>}
    </section>
  );
}
