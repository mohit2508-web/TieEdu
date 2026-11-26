import React, { useRef, useState } from 'react';
import { FileText, Paperclip, Table2, X } from 'lucide-react';
import { FILE_LIMITS, type UserFile } from '@/lib/agentkit';
import { readUpload } from '@/lib/studio/files';

/**
 * "Your files" for Try it: CSVs become tables (my_<name>) and documents join
 * the knowledge base. Graded checks never use them.
 */
export function FilesBar({ files, accept, hint, onChange }: { files: UserFile[]; accept: string; hint: string; onChange: (f: UserFile[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    setNote('');
    const next = [...files];
    const problems: string[] = [];
    for (const f of Array.from(list)) {
      if (next.length >= FILE_LIMITS.files) {
        problems.push(`At most ${FILE_LIMITS.files} files.`);
        break;
      }
      try {
        const u = await readUpload(f);
        const i = next.findIndex((x) => x.name === u.name);
        if (i >= 0) next[i] = u;
        else next.push(u);
      } catch (e: any) {
        problems.push(e?.message || `${f.name} could not be read.`);
      }
    }
    onChange(next);
    setNote(problems.join(' '));
    setBusy(false);
    if (input.current) input.current.value = '';
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line bg-app-warm px-3 py-2 text-sm">
      <span className="font-semibold text-heading">Your files</span>
      {files.map((f) => (
        <span key={f.name} className="inline-flex items-center gap-1 rounded-full border border-line bg-card py-0.5 pl-2 pr-1 text-xs text-heading">
          {f.kind === 'csv' ? <Table2 className="h-3.5 w-3.5" aria-hidden /> : <FileText className="h-3.5 w-3.5" aria-hidden />}
          {f.name}
          <button type="button" onClick={() => onChange(files.filter((x) => x.name !== f.name))} className="rounded-full p-0.5 hover:bg-surface-hover" aria-label={`Remove ${f.name}`}>
            <X className="h-3 w-3" aria-hidden />
          </button>
        </span>
      ))}
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex items-center gap-1 rounded-full border border-dashed border-line px-2.5 py-0.5 text-xs font-semibold text-heading hover:bg-surface-hover disabled:opacity-50">
        <Paperclip className="h-3.5 w-3.5" aria-hidden /> {busy ? 'Reading…' : 'Add a file'}
      </button>
      <label htmlFor="st-files" className="sr-only">
        Add a file
      </label>
      <input ref={input} id="st-files" type="file" accept={accept} multiple className="sr-only" tabIndex={-1} onChange={(e) => void add(e.target.files)} />
      <span className="text-xs text-muted">{note || hint}</span>
    </div>
  );
}
