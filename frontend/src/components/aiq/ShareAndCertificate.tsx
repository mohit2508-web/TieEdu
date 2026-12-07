import React, { useEffect, useRef, useState } from 'react';
import { aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { AiqApiError, AiqCertificateSummary, BADGE_LABEL, ResultView, aiqCertificate, aiqDownloadCertificate } from '@/lib/aiqApi';
import { CardFormat, RankCardData, canvasBlob, drawRankCard } from '@/lib/aiqRankCard';
import { bandById, bandOf } from '@/lib/aiqScale';

const TRACK: Record<string, string> = { junior: 'Junior', senior: 'Senior', college: 'College' };

function cardData(r: ResultView): RankCardData {
  const award = r.award === 'champion' ? 'AIQ Champion' : r.award === 'runner_up_1' ? '1st Runner-up' : r.award === 'runner_up_2' ? '2nd Runner-up' : r.award === 'finalist' ? 'AIQ Finalist' : null;
  return {
    name: r.name,
    institution: r.institution,
    track: TRACK[r.track] || r.track,
    score: r.score,
    maxScore: r.max_score,
    rankNational: r.rank_national,
    rankState: r.rank_state,
    rankInstitution: r.rank_institution,
    stateName: r.state,
    badge: award || BADGE_LABEL[r.badge || 'certified'] || 'AIQ Certified',
    gold: !!award,
    band: (bandById(r.band) || bandOf(r.score)).name,
  };
}

/** Rank card (story + square PNG, share or download) and the signed certificate PDF. */
export const ShareAndCertificate: React.FC<{ result: ResultView }> = ({ result }) => {
  const story = useRef<HTMLCanvasElement>(null);
  const square = useRef<HTMLCanvasElement>(null);
  const [previews, setPreviews] = useState<{ story: string; square: string } | null>(null);
  const [cert, setCert] = useState<AiqCertificateSummary | null>(null);
  const [certErr, setCertErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!story.current || !square.current) return;
      const d = cardData(result);
      await drawRankCard(story.current, d, 'story');
      await drawRankCard(square.current, d, 'square');
      if (alive) setPreviews({ story: story.current.toDataURL('image/png'), square: square.current.toDataURL('image/png') });
    })();
    return () => { alive = false; };
  }, [result]);

  useEffect(() => {
    aiqCertificate().then(setCert).catch((e) => setCertErr(e instanceof AiqApiError ? e.message : 'Your certificate is not ready yet.'));
  }, []);

  const file = async (format: CardFormat) => {
    const c = format === 'story' ? story.current : square.current;
    const blob = c ? await canvasBlob(c) : null;
    return blob ? new File([blob], `my-aiq-${format}.png`, { type: 'image/png' }) : null;
  };

  const download = async (format: CardFormat) => {
    const f = await file(format);
    if (!f) return;
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const share = async () => {
    setNote('');
    const f = await file('story');
    const text = `I'm an ${(bandById(result.band) || bandOf(result.score)).name}! My AIQ is ${result.score}/${result.max_score}${result.rank_national ? `, national rank #${result.rank_national}` : ''} in AIQ India 2027! What's your AIQ? https://tieedu.in/aiq #WhatsYourAIQ`;
    try {
      if (f && navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], text, title: 'My AIQ' });
        return;
      }
    } catch { return; /* user closed the share sheet */ }
    await download('story');
    setNote('Saved your rank card. Post it on your Instagram or WhatsApp story with #WhatsYourAIQ.');
  };

  const getPdf = async () => {
    if (!cert) return;
    setBusy(true);
    setCertErr('');
    try { await aiqDownloadCertificate(cert.serial); } catch (e) { setCertErr(e instanceof Error ? e.message : 'Could not download.'); } finally { setBusy(false); }
  };

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <div className={`${aiqCard} p-6`}>
        <p className={aiqEyebrow}>Your rank card</p>
        <h2 className="mt-2 font-display text-xl font-extrabold">Share your AIQ</h2>
        <div className="mt-4 flex items-start gap-4">
          {previews ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previews.story} alt={`Rank card: AIQ ${result.score}`} className="w-[38%] rounded-xl border border-[#E2E8F0]" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previews.square} alt="" aria-hidden="true" className="w-[52%] rounded-xl border border-[#E2E8F0]" />
            </>
          ) : (
            <div className="h-64 w-full animate-pulse rounded-xl bg-[#F4F7FB]" />
          )}
        </div>
        <canvas ref={story} className="hidden" aria-hidden="true" />
        <canvas ref={square} className="hidden" aria-hidden="true" />
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={share} className={aiqBtn} disabled={!previews}>Share my rank card</button>
          <button type="button" onClick={() => download('story')} className={aiqBtnGhost} disabled={!previews}>Story (9:16)</button>
          <button type="button" onClick={() => download('square')} className={aiqBtnGhost} disabled={!previews}>Post (1:1)</button>
        </div>
        {note && <p role="status" className="mt-3 text-sm text-[#047857]">{note}</p>}
      </div>

      <div className={`${aiqCard} p-6`}>
        <p className={aiqEyebrow}>Your certificate</p>
        {cert ? (
          <>
            <h2 className="mt-2 font-display text-xl font-extrabold">{cert.title}</h2>
            <p className="mt-2 text-sm text-[#40566D]">Signed by TiEEdu with APD Academy as Knowledge Partner. Anyone can check it with the QR code or the link below.</p>
            <button type="button" onClick={getPdf} disabled={busy} className={`${aiqBtn} mt-5 w-full`}>{busy ? 'Preparing…' : 'Download certificate (PDF)'}</button>
            <p className="mt-4 text-xs text-[#5B6B7F]">Certificate ID <span className="font-mono text-[#021C29]">{cert.serial}</span></p>
            <a href={cert.verify_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-semibold text-[#2950DA] underline">Verify this certificate</a>
            <a href={`https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(`AIQ India 2027 - ${cert.title}`)}&organizationName=TiEEdu&issueYear=2027&issueMonth=1&certId=${encodeURIComponent(cert.serial)}&certUrl=${encodeURIComponent(cert.verify_url)}`}
              target="_blank" rel="noopener noreferrer" className={`${aiqBtnGhost} mt-4 w-full`}>Add to LinkedIn profile</a>
          </>
        ) : (
          <p className="mt-3 text-[#40566D]">{certErr || 'Preparing your certificate…'}</p>
        )}
        {cert && certErr && <p role="alert" className="mt-3 text-sm text-[#C2410C]">{certErr}</p>}
      </div>
    </div>
  );
};
