import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { pp } from '@/lib/ppApi';
import { Card, ErrorBox, Loading, PpShell, fmtDate, usePp, usePpShell } from '@/components/pp/PpShell';
import { PpAvatar } from '@/components/pp/PpAvatar';

interface Profile { id: string; email: string; name: string; roll_no: string; branch: string; phone: string; linkedin: string; github: string; code_lang: string; college_label: string; photo_updated_at: string }
interface Sessions { current: string; sessions: { id: string; device: string; created_at: string; last_seen: string }[] }

const MAX_INPUT = 2 * 1024 * 1024;

/** Centre-crop to a square and shrink to 400 px JPEG in the browser (the server keeps only this). */
async function toSquareJpeg(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('That file is not a picture we can read.'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const out = Math.min(400, side);
    const c = document.createElement('canvas');
    c.width = out;
    c.height = out;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Your browser could not process the picture.');
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
    return c.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const field = 'mt-1.5 block h-12 w-full rounded-xl border border-[#cfd8d3] bg-white px-3 text-[15px] text-[#10201a] focus:border-[#0e5e45] focus:outline-none focus:ring-2 focus:ring-[#cfe3d9]';
const fieldRo = 'mt-1.5 block h-12 w-full rounded-xl border border-[#e3e8e4] bg-[#f4f5f1] px-3 text-[15px] text-[#5c6e66]';

function ProfileBody() {
  const { data, error, reload } = usePp<Profile>('/profile');
  const { data: sess, reload: reloadSess } = usePp<Sessions>('/auth/sessions');
  const { me, shell, reloadMe } = usePpShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ phone: '', linkedin: '', github: '', code_lang: '' });
  const [photoMsg, setPhotoMsg] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Fill the form once; a photo upload reloads the profile and must not wipe unsaved typing.
  const filled = useRef(false);
  useEffect(() => {
    if (data && !filled.current) {
      filled.current = true;
      setForm({ phone: data.phone || '', linkedin: data.linkedin || '', github: data.github || '', code_lang: data.code_lang || '' });
    }
  }, [data]);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setPhotoMsg('');
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setPhotoMsg('Use a JPG, PNG or WebP picture.');
    if (f.size > MAX_INPUT) return setPhotoMsg('That picture is over 2 MB. Pick a smaller one.');
    try {
      setBusy(true);
      const dataUrl = await toSquareJpeg(f);
      await pp('/photo', { method: 'PUT', body: { data_url: dataUrl } });
      setPhotoMsg('Photo updated.');
      reloadMe();
      reload();
    } catch (e: any) {
      setPhotoMsg(e?.message || 'Could not upload the photo.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const removePhoto = async () => {
    await pp('/photo', { method: 'DELETE' });
    setPhotoMsg('Photo removed.');
    reloadMe();
    reload();
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    try {
      const saved = await pp<Profile>('/profile', { method: 'PUT', body: form });
      setForm({ phone: saved.phone || '', linkedin: saved.linkedin || '', github: saved.github || '', code_lang: saved.code_lang || '' });
      setMsg('Saved.');
    } catch (err: any) {
      setMsg(err?.message || 'Could not save.');
    }
  };
  const revoke = async (id: string) => {
    await pp(`/auth/sessions/${encodeURIComponent(id)}/revoke`, { method: 'POST' });
    reloadSess();
  };
  const programmes = (me?.programmes || []).filter((p) => p.active);

  return (
    <div className="space-y-5">
      <section className="relative flex flex-col items-center gap-7 overflow-hidden rounded-[28px] bg-[#0e5e45] p-7 text-white sm:p-9 md:flex-row">
        <div aria-hidden="true" className="absolute -right-20 -top-28 h-[380px] w-[380px] rounded-full bg-[#d9c36a] opacity-[.14]" />
        <div className="relative flex flex-col items-center gap-3.5">
          <PpAvatar name={data.name} v={me?.account.photo_v} size={168} className="border-[5px] border-[#d9c36a]" />
          <input ref={fileRef} id="photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
          <div className="flex gap-2">
            <label htmlFor="photo" className={`flex h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-[#d9c36a] px-4 text-sm font-extrabold text-[#10201a] ${busy ? 'pointer-events-none opacity-60' : ''}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
              {busy ? 'Uploading…' : me?.account.photo_v ? 'Change photo' : 'Upload photo'}
            </label>
            {me?.account.photo_v && <button type="button" onClick={() => void removePhoto()} className="h-[42px] rounded-xl border border-[#4f8f78] px-3.5 text-sm font-semibold text-[#e8f2ec]">Remove</button>}
          </div>
          {photoMsg && <p className="text-[13px] text-[#e8f2ec]" role="status">{photoMsg}</p>}
        </div>
        <div className="relative min-w-0 flex-1 text-center md:text-left">
          <div className="text-sm text-[#bfe0d1]">Your profile</div>
          <h1 className="mt-1 text-[32px] font-extrabold leading-[1.1] sm:text-[40px]">{data.name}</h1>
          <div className="mt-2 text-base text-[#cfe3d9]">{[data.roll_no, data.branch, data.college_label].filter(Boolean).join(' · ') || data.email}</div>
          <div className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
            {shell?.tier && <span className="rounded-full bg-[#d9c36a] px-3.5 py-1.5 text-[13px] font-extrabold text-[#10201a]">{shell.tier.label} track</span>}
            {shell && <span className="rounded-full bg-[#134a3a] px-3.5 py-1.5 text-[13px] font-bold">{shell.programme.name} · week {Math.max(0, shell.week)}</span>}
          </div>
          <div className="mt-4 text-[13px] text-[#bfe0d1]">JPG, PNG or WebP, up to 2 MB. We crop it to a square. Only you, your college&apos;s TPO and the TiEEdu team see your photo.</div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card as="div" className="lg:col-span-2">
          <form onSubmit={(e) => void save(e)}>
            <h2 className="text-lg font-extrabold">Details</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="text-[13px] font-bold text-[#33463e]">Name (from your college)<input value={data.name} readOnly className={fieldRo} /></label>
              <label className="text-[13px] font-bold text-[#33463e]">Roll number<input value={data.roll_no || '—'} readOnly className={fieldRo} /></label>
              <label className="text-[13px] font-bold text-[#33463e]">Phone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" autoComplete="tel" className={field} /></label>
              <label className="text-[13px] font-bold text-[#33463e]">Coding language
                <select value={form.code_lang} onChange={(e) => setForm({ ...form, code_lang: e.target.value })} className={field}>
                  <option value="">Choose</option><option>C++</option><option>Java</option><option>Python</option>
                </select>
              </label>
              <label className="text-[13px] font-bold text-[#33463e]">LinkedIn<input value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} placeholder="linkedin.com/in/your-name" className={field} /></label>
              <label className="text-[13px] font-bold text-[#33463e]">GitHub<input value={form.github} onChange={(e) => setForm({ ...form, github: e.target.value })} placeholder="github.com/your-name" className={field} /></label>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3.5">
              <button type="submit" className="h-12 rounded-[14px] bg-[#0e5e45] px-6 font-extrabold text-white">Save changes</button>
              {msg ? <span className="text-sm font-bold text-[#0e5e45]" role="status">{msg}</span> : <span className="text-[13px] text-[#5c6e66]">Name and roll number come from your college list. Ask your TPO to correct them.</span>}
            </div>
          </form>
        </Card>
        <div className="flex flex-col gap-5">
          <Card>
            <h2 className="text-[17px] font-extrabold">Your programmes</h2>
            <div className="mt-3 space-y-2.5">
              {programmes.map((p) => (
                <div key={p.slug} className="rounded-2xl bg-[#e3efe8] p-3.5">
                  <div className="font-extrabold">{p.name}</div>
                  <div className="mt-0.5 text-[13px] text-[#44574f]">{p.source === 'college' ? 'Given by your college' : p.source === 'purchase' ? 'Bought by you' : 'Trial'} · until {fmtDate(p.valid_until, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                </div>
              ))}
              {(shell?.sections || []).filter((x) => x.unlocked).map((x) => (
                <div key={x.key} className="rounded-2xl bg-[#f6ecc8] p-3.5"><div className="font-extrabold">{x.label}</div><div className="mt-0.5 text-[13px] text-[#5c5130]">Unlocked</div></div>
              ))}
            </div>
          </Card>
          <Card>
            <div className="flex justify-between"><h2 className="text-[17px] font-extrabold">Signed-in devices</h2><span className="text-[13px] text-[#5c6e66]">{sess?.sessions.length ?? '–'} of 2</span></div>
            <ul className="mt-3 space-y-2 text-sm">
              {(sess?.sessions || []).map((x) => (
                <li key={x.id} className="flex min-h-[40px] items-center justify-between gap-2">
                  <span>{x.device}{x.id === sess?.current && <span className="ml-2 rounded-md bg-[#e3efe8] px-1.5 py-0.5 text-[11px] font-extrabold text-[#0e5e45]">This device</span>}</span>
                  {x.id !== sess?.current && <button type="button" onClick={() => void revoke(x.id)} className="min-h-[36px] text-[13px] font-bold text-[#b3261e]">Sign out</button>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-[#5c6e66]">Sharing your account is not allowed and ends access.</p>
          </Card>
        </div>
      </section>
    </div>
  );
}

export default function PpProfile() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  return (
    <PpShell slug={slug} tab="profile" title="Profile">
      {slug && <ProfileBody />}
    </PpShell>
  );
}
