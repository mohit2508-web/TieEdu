import { useEffect, useRef, useState } from 'react';
import { Notice } from '@/components/ui';
import { api, errText } from '@/lib/api';
import type { DeliveredItem } from '@/lib/exam';

/**
 * E6a answers marked by people: written text, a file (PDF or picture), or a
 * spoken recording. Files go straight to storage with a signed link; the
 * answer then points at that upload (the server checks it is this attempt's).
 */

type FileAnswer = { mediaId: string; name: string; bytes: number; seconds?: number };

async function uploadAnswer(attemptId: string, itemId: string, blob: Blob, name: string): Promise<string> {
  const slot = await api<{ mediaId: string; url: string; headers: Record<string, string> }>(`/candidate/attempts/${attemptId}/answer-file`, { body: { itemId, contentType: blob.type, bytes: blob.size, name } });
  const put = await fetch(slot.url, { method: 'PUT', headers: slot.headers, body: blob });
  if (!put.ok) throw new Error('The upload did not finish. Check your internet and try again.');
  await api(`/candidate/attempts/${attemptId}/answer-file/${slot.mediaId}/done`, { body: {} });
  return slot.mediaId;
}

const words = (s: string) => (s.trim().match(/\S+/g) || []).length;
const kb = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.round(n / 1000)} KB`);

export function WrittenAnswer({ item, response, onChange }: { item: DeliveredItem; response: unknown; onChange: (r: unknown) => void }) {
  const text = typeof response === 'string' ? response : '';
  const limit = item.marked?.word_limit ?? null;
  const n = words(text);
  return (
    <label className="block">
      <span className="label">Your answer</span>
      <textarea className="input min-h-56 text-base leading-relaxed" value={text} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
      <span className={`mt-1 block text-xs ${limit && n > limit ? 'font-semibold text-danger' : 'text-ink-soft'}`} aria-live="polite">
        {n} word{n === 1 ? '' : 's'}
        {limit ? ` of ${limit}` : ''}
        {limit && n > limit ? ': over the limit; markers may not read past it.' : ''}
      </span>
    </label>
  );
}

export function FileUpload({ item, response, onChange, attemptId }: { item: DeliveredItem; response: unknown; onChange: (r: unknown) => void; attemptId: string }) {
  const cur = (response as FileAnswer | null) || null;
  const types = item.marked?.file_types ?? ['pdf'];
  const accept = [types.includes('pdf') ? 'application/pdf' : '', types.includes('image') ? 'image/jpeg,image/png' : ''].filter(Boolean).join(',');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr('');
    if (f.size > 10_000_000) return setErr('The file must be under 10 MB.');
    setBusy(true);
    try {
      const id = await uploadAnswer(attemptId, item.item_id, f, f.name);
      onChange({ mediaId: id, name: f.name, bytes: f.size });
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <p className="text-sm text-ink-soft">Upload {types.map((t) => (t === 'pdf' ? 'a PDF' : 'a picture (JPEG or PNG)')).join(' or ')}, up to 10 MB. You can replace it until you submit.</p>
      {cur?.mediaId && (
        <p className="text-sm" aria-live="polite">
          ✓ Uploaded: <strong>{cur.name}</strong> ({kb(cur.bytes)})
        </p>
      )}
      <label className="btn-ghost inline-block cursor-pointer">
        {busy ? 'Uploading…' : cur?.mediaId ? 'Replace file' : 'Choose file'}
        <input type="file" className="sr-only" accept={accept} disabled={busy} onChange={(e) => void pick(e.target.files?.[0])} />
      </label>
      {err && <Notice kind="error">{err}</Notice>}
    </div>
  );
}

export function AudioRecorder({ item, response, onChange, attemptId }: { item: DeliveredItem; response: unknown; onChange: (r: unknown) => void; attemptId: string }) {
  const cur = (response as FileAnswer | null) || null;
  const max = item.marked?.max_seconds ?? 60;
  const [state, setState] = useState<'idle' | 'recording' | 'review' | 'uploading'>('idle');
  const [secs, setSecs] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; url: string; secs: number } | null>(null);
  const [err, setErr] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  const start = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      let n = 0;
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) clearInterval(timer.current);
        const blob = new Blob(chunks, { type: (r.mimeType || 'audio/webm').split(';')[0] });
        setClip({ blob, url: URL.createObjectURL(blob), secs: n });
        setState('review');
      };
      r.start(1000);
      rec.current = r;
      setSecs(0);
      setState('recording');
      timer.current = setInterval(() => {
        n++;
        setSecs(n);
        if (n >= max) r.stop();
      }, 1000);
    } catch {
      setErr('The microphone could not start. Allow the microphone for this page and try again.');
    }
  };
  const use = async () => {
    if (!clip) return;
    setState('uploading');
    setErr('');
    try {
      const id = await uploadAnswer(attemptId, item.item_id, clip.blob, `recording.${clip.blob.type.includes('mp4') ? 'm4a' : clip.blob.type.includes('ogg') ? 'ogg' : 'webm'}`);
      onChange({ mediaId: id, name: 'Recording', bytes: clip.blob.size, seconds: clip.secs });
      setState('idle');
      setClip(null);
    } catch (e) {
      setErr(errText(e));
      setState('review');
    }
  };
  const left = max - secs;
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">Record your answer: up to {max} seconds. Listen to it, record again if you like, then use it. Only this recording is sent; nothing else from your microphone is kept.</p>
      {cur?.mediaId && state === 'idle' && <p className="text-sm">✓ Recording saved{cur.seconds ? ` (${cur.seconds} s)` : ''}. You can record again to replace it.</p>}
      {state === 'idle' && (
        <button className="btn-primary" onClick={start}>
          {cur?.mediaId ? 'Record again' : 'Start recording'}
        </button>
      )}
      {state === 'recording' && (
        <div className="flex items-center gap-3">
          <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-danger" aria-hidden="true" />
          <span className="font-mono" aria-live="polite">
            {secs} s · {left} s left
          </span>
          <button className="btn-ghost" onClick={() => rec.current?.stop()}>
            Stop
          </button>
        </div>
      )}
      {(state === 'review' || state === 'uploading') && clip && (
        <div className="space-y-2">
          <audio controls src={clip.url} className="w-full max-w-md" aria-label="Your recording" />
          <div className="flex gap-2">
            <button className="btn-primary" disabled={state === 'uploading'} onClick={use}>
              {state === 'uploading' ? 'Saving…' : 'Use this recording'}
            </button>
            <button className="btn-ghost" disabled={state === 'uploading'} onClick={() => { setClip(null); setState('idle'); }}>
              Discard
            </button>
          </div>
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
    </div>
  );
}
