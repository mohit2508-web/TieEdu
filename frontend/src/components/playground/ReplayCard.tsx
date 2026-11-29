import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Film, Image as ImageIcon, Share2, X } from 'lucide-react';
import { MyBot } from '@/components/agentlab/MyBot';
import type { MyBotLook, SandboxDef, Trace } from '@/lib/agentkit';
import { REPLAY_H, REPLAY_MS, REPLAY_W, drawReplay, recordReplay, replayLines, videoType, type ReplayData } from '@/lib/playground/replay';

/**
 * The replay card dialog (W2). Made in the browser, saved to the device, and
 * shared only when the learner presses Share. Shows the Lab name, never a
 * real name.
 */

const T = {
  en: {
    title: 'Your replay card',
    note: 'Only your Lab name is shown. It stays on this device until you choose to share it.',
    video: 'Save video',
    recording: 'Making your video…',
    picture: 'Save picture',
    share: 'Share',
    close: 'Close',
    saved: 'Saved the day!',
    builtBy: 'Built by',
    noVideo: 'This browser cannot make videos. Save the picture instead.',
    learner: 'a TiEEdu learner',
  },
  hi: {
    title: 'तुम्हारा रीप्ले कार्ड',
    note: 'सिर्फ़ तुम्हारा लैब नाम दिखता है। यह इसी डिवाइस पर रहता है, जब तक तुम खुद शेयर न करो।',
    video: 'वीडियो सेव करो',
    recording: 'तुम्हारा वीडियो बन रहा है…',
    picture: 'तस्वीर सेव करो',
    share: 'शेयर',
    close: 'बंद करो',
    saved: 'दिन बचा लिया!',
    builtBy: 'बनाया',
    noVideo: 'यह ब्राउज़र वीडियो नहीं बना सकता। तस्वीर सेव करो।',
    learner: 'एक TiEEdu लर्नर',
  },
};

const download = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

export function ReplayCard({ trace, sandbox, missionTitle, worldTitle, stars, name, bot, lang, fileStem, onClose }: { trace: Trace; sandbox: SandboxDef; missionTitle: string; worldTitle: string; stars: number; name: string | null; bot: MyBotLook | null; lang: 'en' | 'hi'; fileStem: string; onClose: () => void }) {
  const t = T[lang];
  const canvas = useRef<HTMLCanvasElement>(null);
  const botHost = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState('');
  const recording = useRef(false);
  const font = useMemo(() => (typeof document !== 'undefined' ? getComputedStyle(document.body).fontFamily : 'system-ui, sans-serif'), []);
  const data: ReplayData = useMemo(
    () => ({ title: missionTitle, world: worldTitle, lines: replayLines(trace, sandbox, lang), stars, name: name || t.learner, bot: img, saved: t.saved, builtBy: t.builtBy }),
    [missionTitle, worldTitle, trace, sandbox, lang, stars, name, img, t]
  );

  // The bot drawn as an image from its own SVG (no network).
  useEffect(() => {
    const svg = botHost.current?.querySelector('svg');
    if (!svg) return;
    const im = new Image();
    im.onload = () => setImg(im);
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  }, [bot]);

  // Preview loop.
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const start = performance.now();
    const loop = () => {
      if (!recording.current) drawReplay(ctx, (performance.now() - start) % (REPLAY_MS + 1500), data, font);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [data, font]);

  const saveVideo = async () => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    setBusy(true);
    setMsg('');
    recording.current = true;
    const blob = await recordReplay(c, (ms) => drawReplay(ctx, ms, data, font), setProgress);
    recording.current = false;
    setBusy(false);
    setProgress(0);
    if (!blob) return setMsg(t.noVideo);
    download(blob, `${fileStem}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`);
  };
  const finalPicture = () =>
    new Promise<Blob | null>((resolve) => {
      const c = document.createElement('canvas');
      c.width = REPLAY_W;
      c.height = REPLAY_H;
      const ctx = c.getContext('2d');
      if (!ctx) return resolve(null);
      drawReplay(ctx, REPLAY_MS, data, font);
      c.toBlob((b) => resolve(b), 'image/png');
    });
  const savePicture = async () => {
    const b = await finalPicture();
    if (b) download(b, `${fileStem}.png`);
  };
  const share = async () => {
    const b = await finalPicture();
    if (!b) return;
    const file = new File([b], `${fileStem}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: t.saved, text: `${missionTitle} · TiEEdu Agent Lab` });
      else download(b, `${fileStem}.png`);
    } catch {
      /* the learner closed the share sheet */
    }
  };

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-[#2A1E14]/60 p-3" role="dialog" aria-modal="true" aria-labelledby="replay-title" data-testid="replay-dialog">
      <div className="flex max-h-[96dvh] w-full max-w-[440px] flex-col gap-3 overflow-y-auto rounded-[28px] bg-[#FFFFFF] p-4 text-[#2A1E14] shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 id="replay-title" className="flex items-center gap-2 text-[20px] font-extrabold">
            <Film className="h-5 w-5 text-[#5B3F9E]" aria-hidden /> {t.title}
          </h2>
          <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full border border-[#EADFCC]" aria-label={t.close}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <canvas ref={canvas} width={REPLAY_W} height={REPLAY_H} className="aspect-[4/5] w-full rounded-2xl bg-[#4B2F8F]" data-testid="replay-canvas" aria-label={`${t.saved} ${missionTitle}`} />
        <div ref={botHost} className="hidden" aria-hidden>
          {bot && <MyBot look={bot} size={190} />}
        </div>
        <p className="text-[13px] text-[#5A4A3B]">{t.note}</p>
        {busy && (
          <div className="flex flex-col gap-1" role="status">
            <span className="text-[14px] font-bold">{t.recording}</span>
            <span className="h-2 overflow-hidden rounded-full bg-[#F3E8D6]">
              <span className="block h-full rounded-full bg-[#5B3F9E]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </span>
          </div>
        )}
        {msg && <p className="text-[14px] font-semibold text-[#B42318]">{msg}</p>}
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => void saveVideo()} disabled={busy || !videoType()} className="inline-flex flex-col items-center gap-1 rounded-2xl bg-[#5B3F9E] px-2 py-3 text-[13px] font-extrabold text-white disabled:opacity-50" data-testid="replay-video">
            <Download className="h-5 w-5" aria-hidden /> {t.video}
          </button>
          <button type="button" onClick={() => void savePicture()} disabled={busy} className="inline-flex flex-col items-center gap-1 rounded-2xl border-2 border-[#EADFCC] px-2 py-3 text-[13px] font-extrabold disabled:opacity-50" data-testid="replay-picture">
            <ImageIcon className="h-5 w-5" aria-hidden /> {t.picture}
          </button>
          <button type="button" onClick={() => void share()} disabled={busy} className="inline-flex flex-col items-center gap-1 rounded-2xl border-2 border-[#EADFCC] px-2 py-3 text-[13px] font-extrabold disabled:opacity-50">
            <Share2 className="h-5 w-5" aria-hidden /> {t.share}
          </button>
        </div>
      </div>
    </div>
  );
}
