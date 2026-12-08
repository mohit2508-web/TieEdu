import React, { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, aiqInput } from '@/components/aiq/AiqUi';
import { AiqApiError, PartnerInstitution, aiqPartner, aiqPartnerFile, saveBlob } from '@/lib/aiqApi';
import { canvasBlob, drawPartnerPost } from '@/lib/aiqRankCard';

/**
 * AIQ India 2027: teacher and TPO kit (AIQ_NEXT_LEVEL_PLAN.md §1.6).
 * Counts only, never student names. Open to the institution's contact email
 * (verified) and to platform admins.
 */

const TRACK: Record<string, string> = { junior: 'Junior (Class 8–10)', senior: 'Senior (Class 11–12)', college: 'College' };

function waMessage(i: PartnerInstitution): string {
  return [
    `*AIQ India 2027: India's National AI Quiz for Students*`,
    `${i.name} invites every student to take part.`,
    '',
    '• Free, 25 questions in 25 minutes, on your phone',
    '• Friday 1 January 2027, start any time 11:00 am – 1:35 pm',
    '• Get your AIQ score, national rank and a certificate',
    '• ₹1 Lakh+ in prizes. Top 15 go live with international AI speakers',
    '',
    `Register with our link: ${i.link}`,
  ].join('\n');
}

const Kit: React.FC<{ inst: PartnerInstitution }> = ({ inst }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState('');
  const s = inst.stats;

  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); window.setTimeout(() => setCopied(''), 2000); } catch { /* ignore */ }
  };

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    setErr('');
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not download.'); } finally { setBusy(''); }
  };

  const poster = () => run('poster', async () => saveBlob(await aiqPartnerFile(inst.code, 'poster.pdf'), `AIQ-India-2027-poster-${inst.code}.pdf`));
  const qr = () => run('qr', async () => saveBlob(await aiqPartnerFile(inst.code, 'qr.png'), `AIQ-India-2027-QR-${inst.code}.png`));
  const post = () => run('post', async () => {
    const qrBlob = await aiqPartnerFile(inst.code, 'qr.png');
    const bmp = await createImageBitmap(qrBlob);
    if (!canvas.current) return;
    await drawPartnerPost(canvas.current, { name: inst.name, link: inst.link, qr: bmp });
    const b = await canvasBlob(canvas.current);
    if (b) saveBlob(b, `AIQ-India-2027-post-${inst.code}.png`);
  });

  const grades = s.by_grade.filter((g) => g.registrations > 0);

  return (
    <section className={`${aiqCard} p-6 sm:p-8`}>
      <p className={aiqEyebrow}>{inst.kind} · {inst.city}{inst.state ? `, ${inst.state}` : ''}</p>
      <h2 className="mt-2 font-display text-3xl font-extrabold">{inst.name}</h2>

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Registered', s.total.toLocaleString('en-IN')],
          ['Took the test', s.tested.toLocaleString('en-IN')],
          ['Rank in India', s.rank ? `#${s.rank.toLocaleString('en-IN')}` : '—'],
          ['Institutions in AIQ', s.institutions.toLocaleString('en-IN')],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-[#F4F7FB] px-4 py-4">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#5B6B7F]">{l}</dt>
            <dd className="mt-1 font-display text-3xl font-extrabold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-[#5B6B7F]">Rank is by registrations among all schools and colleges in AIQ. Counts only; student names are never shown here.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="font-display text-lg font-extrabold">By track</h3>
          <ul className="mt-3 space-y-2">
            {Object.entries(s.by_track).map(([t, n]) => (
              <li key={t}>
                <div className="flex justify-between text-sm"><span>{TRACK[t] || t}</span><span className="tabular-nums text-[#5B6B7F]">{n}</span></div>
                <div className="mt-1 h-2 rounded-full bg-[#EEF2F8]"><div className="h-2 rounded-full bg-[#305EFF]" style={{ width: `${s.total ? (n / s.total) * 100 : 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-display text-lg font-extrabold">By class or year</h3>
          {grades.length ? (
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-[#5B6B7F]"><th className="py-1 font-semibold">Track</th><th className="py-1 font-semibold">Class / year</th><th className="py-1 text-right font-semibold">Students</th></tr></thead>
              <tbody>
                {grades.map((g) => (
                  <tr key={`${g.track}-${g.grade}`} className="border-t border-[#EDF1F6]">
                    <td className="py-1.5">{TRACK[g.track]?.split(' ')[0] || g.track}</td>
                    <td className="py-1.5">{g.grade}</td>
                    <td className="py-1.5 text-right tabular-nums">{g.registrations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-3 text-[#40566D]">No registrations yet. Share the link below with your classes.</p>
          )}
        </div>
      </div>

      <div className="mt-8 border-t border-[#EDF1F6] pt-6">
        <h3 className="font-display text-lg font-extrabold">Your institution link</h3>
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-2">
          <code className="flex-1 truncate px-2 text-sm">{inst.link}</code>
          <button type="button" onClick={() => copy('link', inst.link)} className="rounded-lg bg-[#EEF2F8] px-3 py-2 text-sm font-semibold hover:bg-[#E2E8F0]">{copied === 'link' ? 'Copied' : 'Copy'}</button>
        </div>
        <p className="mt-2 text-sm text-[#5B6B7F]">Students who register through this link count for {inst.name}. Shared links show &ldquo;Invited by {inst.name}&rdquo;.</p>

        <h3 className="mt-6 font-display text-lg font-extrabold">Message for class groups</h3>
        <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-4 font-sans text-sm text-[#1E3448]">{waMessage(inst)}</pre>
        <div className="mt-3 flex flex-wrap gap-3">
          <a href={`https://wa.me/?text=${encodeURIComponent(waMessage(inst))}`} target="_blank" rel="noopener noreferrer" className={aiqBtn}>Share on WhatsApp</a>
          <button type="button" onClick={() => copy('msg', waMessage(inst))} className={aiqBtnGhost}>{copied === 'msg' ? 'Copied' : 'Copy message'}</button>
        </div>

        <h3 className="mt-6 font-display text-lg font-extrabold">Posters</h3>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" onClick={poster} disabled={!!busy} className={aiqBtnGhost}>{busy === 'poster' ? 'Preparing…' : 'A4 notice-board poster (PDF)'}</button>
          <button type="button" onClick={post} disabled={!!busy} className={aiqBtnGhost}>{busy === 'post' ? 'Preparing…' : 'Square post (PNG)'}</button>
          <button type="button" onClick={qr} disabled={!!busy} className={aiqBtnGhost}>{busy === 'qr' ? 'Preparing…' : 'QR code only (PNG)'}</button>
        </div>
        {err && <p role="alert" className="mt-3 text-sm text-[#C2410C]">{err}</p>}
        <canvas ref={canvas} className="hidden" aria-hidden="true" />
      </div>
    </section>
  );
};

export default function AiqPartner() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [data, setData] = useState<Awaited<ReturnType<typeof aiqPartner>> | null>(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');

  const load = useCallback((c = '') => {
    setError('');
    aiqPartner(c).then(setData).catch((e) => setError(e instanceof AiqApiError ? e.message : 'Could not load the partner kit.'));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace(`/login?next=${encodeURIComponent('/aiq/partner')}`); return; }
    load();
  }, [user, loading, load, router]);

  return (
    <>
      <Head>
        <title>Partner kit — AIQ India 2027 | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-5xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq" className="text-sm font-semibold text-[#5B6B7F] hover:text-[#021C29]">← AIQ India 2027</Link>
          <p className={`${aiqEyebrow} mt-6`}>For teachers and TPOs</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">AIQ partner kit</h1>
          <p className="mt-2 max-w-2xl text-[#40566D]">Your institution link, live counts, a ready WhatsApp message and posters with your QR code.</p>
          <a href="/aiq/AIQ-India-2027-for-Schools.pdf" download className={`${aiqBtnGhost} mt-4`}>↓ School brochure (PDF)</a>
          <p className="mt-2 max-w-2xl text-sm text-[#5B6B7F]">Eight pages for your principal and staff: why AIQ, what the school and students get, the syllabus and the dates.</p>

          {data?.is_admin && (
            <form className="mt-6 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); load(code); }}>
              <label className="flex-1 text-sm font-semibold">Admin: open an institution code
                <input className={aiqInput} value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. GLA" />
              </label>
              <button type="submit" className={`${aiqBtn} self-end`}>Open</button>
            </form>
          )}

          <div className="mt-8 space-y-6">
            {error && <p role="alert" className="text-[#C2410C]">{error}</p>}
            {!data && !error && <div className={`${aiqCard} h-64 animate-pulse`} />}
            {data && data.institutions.map((i) => <Kit key={i.code} inst={i} />)}
            {data && !data.institutions.length && (
              <div className={`${aiqCard} p-6 sm:p-8`}>
                <h2 className="font-display text-2xl font-extrabold">No institution on this account yet</h2>
                {!data.email_verified && !data.is_admin ? (
                  <p className="mt-3 text-[#40566D]">Please verify your email address first. The kit opens for the verified email listed as your institution&apos;s AIQ contact.</p>
                ) : (
                  <p className="mt-3 text-[#40566D]">The kit opens for the email listed as your institution&apos;s AIQ contact. If your school or college is not set up yet, or the contact email is different, write to us and we will add it.</p>
                )}
                <a href="mailto:contact@tieedu.in?subject=AIQ%20India%202027%20partner%20kit" className={`${aiqBtn} mt-5`}>Email contact@tieedu.in</a>
              </div>
            )}
          </div>
        </div>
      </AiqShell>
    </>
  );
}
