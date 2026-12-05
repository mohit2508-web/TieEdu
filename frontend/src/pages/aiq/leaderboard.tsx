import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { AiqShell, aiqBtn, aiqCard, aiqEyebrow, aiqInput } from '@/components/aiq/AiqUi';
import { AiqInfo, Track, aiqAmbassadorBoard, aiqBoard, aiqInfo, aiqInstitutionBoard } from '@/lib/aiqApi';

type Row = { rank: number; name: string; institution: string; state: string; score: number; award: string | null };

export default function AiqLeaderboard() {
  const [info, setInfo] = useState<AiqInfo | null>(null);
  const [track, setTrack] = useState<Track>('college');
  const [state, setState] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [inst, setInst] = useState<{ name: string; city: string; registrations: number }[]>([]);
  const [amb, setAmb] = useState<{ rank: number; name: string; institution: string; city: string; friends: number }[]>([]);

  useEffect(() => {
    aiqInfo().then(setInfo).catch(() => {});
    aiqInstitutionBoard().then((b) => setInst(b.rows)).catch(() => {});
    aiqAmbassadorBoard().then((b) => setAmb(b.rows)).catch(() => {});
  }, []);

  const published = !!info?.results_published;

  useEffect(() => {
    if (!published) return;
    setRows(null);
    aiqBoard(track, state ? 'state' : 'national', state).then((b) => setRows(b.rows)).catch(() => setRows([]));
  }, [published, track, state]);

  return (
    <>
      <Head>
        <title>Leaderboard — AIQ India 2027 | TiEEdu</title>
        <meta name="description" content="AIQ India 2027 leaderboards: India's top students in AI and the most AI-ready schools and colleges." />
        <link rel="canonical" href="https://tieedu.in/aiq/leaderboard" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq" className="text-sm font-semibold text-[#5B6B7F] hover:text-[#021C29]">← AIQ India 2027</Link>
          <p className={`${aiqEyebrow} mt-6`}>Leaderboard</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">{published ? "India's top AIQ scores" : 'AI-Ready Institutions'}</h1>

          {published && (
            <>
              <div className="mt-6 flex flex-wrap items-end gap-3">
                <div className="flex rounded-full border border-[#D7DEE8] p-1" role="tablist" aria-label="Track">
                  {(info?.tracks || []).map((t) => (
                    <button key={t.id} type="button" role="tab" aria-selected={track === t.id} onClick={() => setTrack(t.id)}
                      className={`min-h-[40px] rounded-full px-4 text-sm font-semibold ${track === t.id ? 'bg-[#305EFF] text-white' : 'text-[#40566D]'}`}>
                      {t.label.split(' · ')[0]}
                    </button>
                  ))}
                </div>
                <label className="min-w-[220px] flex-1">
                  <span className="text-sm text-[#5B6B7F]">State</span>
                  <select className={aiqInput} value={state} onChange={(e) => setState(e.target.value)}>
                    <option value="">All India</option>
                    {(info?.states || []).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
              </div>
              <div className={`${aiqCard} mt-4 overflow-x-auto`}>
                <table className="w-full min-w-[560px] text-left">
                  <thead className="text-xs uppercase tracking-wider text-[#5B6B7F]">
                    <tr><th className="px-4 py-3">Rank</th><th className="px-4 py-3">Student</th><th className="px-4 py-3">Institution</th><th className="px-4 py-3 text-right">AIQ</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF1F6]">
                    {rows === null && <tr><td colSpan={4} className="px-4 py-8 text-center text-[#5B6B7F]">Loading…</td></tr>}
                    {rows?.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-[#5B6B7F]">No scores here yet.</td></tr>}
                    {rows?.map((r) => (
                      <tr key={`${r.rank}-${r.name}`}>
                        <td className={`px-4 py-3 font-display text-lg font-extrabold ${r.rank <= 3 ? 'text-[#A16207]' : ''}`}>{r.rank}</td>
                        <td className="px-4 py-3 font-semibold">{r.name}{r.award && <span className="ml-2 rounded-full bg-[#F59E0B]/20 px-2 py-0.5 text-xs text-[#A16207]">{r.award === 'finalist' ? 'Finalist' : r.award === 'champion' ? 'Champion' : 'Runner-up'}</span>}</td>
                        <td className="px-4 py-3 text-[#40566D]">{r.institution}<span className="text-[#5B6B7F]"> · {r.state}</span></td>
                        <td className="px-4 py-3 text-right font-display text-lg font-extrabold tabular-nums">{r.score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <h2 className={`mt-10 font-display text-2xl font-extrabold ${published ? '' : 'sr-only'}`}>AI-Ready Institutions</h2>
          <p className="mt-2 text-[#40566D]">Schools and colleges ranked by how many students registered. Institutions need at least 5 students to appear.</p>
          {inst.length ? (
            <ol className={`${aiqCard} mt-4 divide-y divide-[#EDF1F6]`}>
              {inst.map((b, i) => (
                <li key={`${b.name}-${i}`} className="flex items-center gap-4 px-5 py-3">
                  <span className={`w-8 font-display text-xl font-extrabold ${i < 3 ? 'text-[#A16207]' : 'text-[#5B6B7F]'}`}>{i + 1}</span>
                  <span className="flex-1"><b>{b.name}</b>{b.city ? <span className="text-[#5B6B7F]"> · {b.city}</span> : null}</span>
                  <span className="tabular-nums text-[#40566D]">{b.registrations.toLocaleString('en-IN')}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className={`${aiqCard} mt-4 p-6 text-[#40566D]`}>The board fills up as schools and colleges join.</p>
          )}
          <h2 id="ambassadors" className="mt-10 scroll-mt-24 font-display text-2xl font-extrabold">Campus Ambassadors</h2>
          <p className="mt-2 text-[#40566D]">Students who brought the most active friends to AIQ. A friend counts once they answer 3 daily questions, play a warm-up or take the test.</p>
          {amb.length ? (
            <ol className={`${aiqCard} mt-4 divide-y divide-[#EDF1F6]`}>
              {amb.map((a) => (
                <li key={a.rank} className="flex items-center gap-4 px-5 py-3">
                  <span className={`w-8 font-display text-xl font-extrabold ${a.rank <= 3 ? 'text-[#A16207]' : 'text-[#5B6B7F]'}`}>{a.rank}</span>
                  <span className="flex-1"><b>{a.name}</b><span className="text-[#5B6B7F]"> · {a.institution}</span></span>
                  <span className="tabular-nums text-[#40566D]">{a.friends} friends</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className={`${aiqCard} mt-4 p-6 text-[#40566D]`}>The first ambassadors appear here soon. Bring 10 active friends to apply from your dashboard.</p>
          )}
          {published && <Link href="/aiq/hall-of-fame" className={`${aiqBtn} mt-8`}>See the Hall of Fame</Link>}
          {!published && <Link href="/aiq/register" className={`${aiqBtn} mt-8`}>Register free</Link>}
        </div>
      </AiqShell>
    </>
  );
}
