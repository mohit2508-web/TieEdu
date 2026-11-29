import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Flag, Heart, Repeat2 } from 'lucide-react';
import { FREE_WORLD_TEXT, getSandbox, specInWords, workspaceToSpec } from '@/lib/agentkit';
import { getGalleryItem, likeItem, countRemix, reportItem, type GalleryItem } from '@/lib/playground/gallery';
import { createAgent } from '@/lib/playground/agents';
import { AgentPlayer } from '@/components/playground/AgentPlayer';
import { readLang, type Lang } from '@/lib/playground/i18n';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';

/** /playground/gallery/[id]: try someone's agent, see how it works, like it, remix it (plan §17, phase D). */

const T = {
  en: { back: 'Gallery', by: 'Made by', tryIt: 'Try it', how: 'How it works', remix: 'Remix it', remixSub: 'Make your own copy and change anything.', like: 'Like', liked: 'Liked', signIn: 'Sign in to like', report: 'Report', reportAsk: 'Report this agent if it is rude, unsafe or shares personal details. A person will look at it.', reportYes: 'Report it', cancel: 'Cancel', reported: 'Thanks. A person will look at it.', missing: 'This agent is not in the gallery.' },
  hi: { back: 'गैलरी', by: 'बनाया', tryIt: 'आज़माओ', how: 'यह कैसे काम करता है', remix: 'रीमिक्स करो', remixSub: 'अपनी कॉपी बनाओ और कुछ भी बदलो।', like: 'पसंद', liked: 'पसंद किया', signIn: 'पसंद करने के लिए साइन इन करो', report: 'शिकायत', reportAsk: 'अगर यह एजेंट बुरा, असुरक्षित है या निजी जानकारी देता है तो शिकायत करो। कोई व्यक्ति इसे देखेगा।', reportYes: 'शिकायत करो', cancel: 'रहने दो', reported: 'धन्यवाद। कोई व्यक्ति इसे देखेगा।', missing: 'यह एजेंट गैलरी में नहीं है।' },
};

export default function GalleryItemPage() {
  const router = useRouter();
  const { user } = useAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [g, setG] = useState<GalleryItem | null | undefined>(undefined);
  const [liked, setLiked] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (!id) return;
    getGalleryItem(id).then(setG, () => setG(null));
  }, [id]);
  const sb = g ? getSandbox(g.world) : undefined;
  const words = useMemo(() => (g && sb ? specInWords(workspaceToSpec(g.workspace, { sandbox: sb, name: g.title, band: sb.band }).spec, sb) : []), [g, sb]);

  if (g === undefined) return null;
  if (!g || !sb)
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-lg text-heading">{t.missing}</p>
        <Link href="/playground/gallery" className="font-bold text-link">
          {t.back} →
        </Link>
      </div>
    );

  const remix = async () => {
    const made = createAgent({ name: `${g.title} (remix)`.slice(0, 40), emoji: g.emoji, tint: g.tint, world: g.world, workspace: g.workspace });
    if ('error' in made) return setNote(made.error);
    void countRemix(g.id).catch(() => {});
    void router.push(`/playground/a/${made.id}`);
  };

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-24 md:pb-0">
      <Head>
        <title>{`${g.title} | Agent Gallery | TiEEdu`}</title>
        <meta name="description" content={g.tagline} />
      </Head>
      <AgentLabBar variant="play" lang={lang} />
      <div id="al-main" tabIndex={-1} className="outline-none" />
      <div className="pg2 mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 text-[#2A1E14] sm:px-6 sm:py-8">
        <Link href="/playground/gallery" className="inline-flex items-center gap-1 self-start text-sm font-semibold text-[#0B4F4A]">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
        </Link>
        <section className="flex flex-col gap-6 rounded-[36px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-6 shadow-[0_24px_48px_-32px_rgba(42,30,20,.45)] sm:flex-row sm:items-center sm:p-8">
          <span className={cn('pg2-art grid h-36 w-36 shrink-0 place-items-center rounded-[28px] text-[76px]', `pg2-tint-${g.tint}`)} aria-hidden>
            {g.emoji}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-xs font-bold uppercase tracking-wide text-[#6B5B4B]">{FREE_WORLD_TEXT[g.world]?.title[lang]}</p>
            <h1 className="text-[40px] font-extrabold leading-none tracking-[-1.5px] text-[#2A1E14] sm:text-[52px]">{g.title}</h1>
            <p className="text-lg text-[#5A4A3B]">{g.tagline}</p>
            <p className="text-sm text-[#6B5B4B]">
              {t.by} <b className="text-heading">{g.creator_name}</b> · <Heart className="inline h-3.5 w-3.5" aria-hidden /> {g.likes} · <Repeat2 className="inline h-3.5 w-3.5" aria-hidden /> {g.remixes}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:flex-col">
            <button type="button" onClick={() => void remix()} className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-signal px-5 py-3 font-extrabold text-on-primary shadow-[0_4px_0_rgb(var(--rgb-signal-hover))]" title={t.remixSub}>
              <Repeat2 className="h-5 w-5" aria-hidden /> {t.remix}
            </button>
            {user ? (
              <button
                type="button"
                onClick={() =>
                  void likeItem(g.id).then((r) => {
                    setLiked(r.liked);
                    setG({ ...g, likes: r.likes });
                  }, (e) => setNote(e.message))
                }
                aria-pressed={liked}
                className={cn('inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 px-5 py-2.5 font-bold', liked ? 'border-danger bg-danger/10 text-danger' : 'border-line text-heading')}
              >
                <Heart className={cn('h-5 w-5', liked && 'fill-current')} aria-hidden /> {liked ? t.liked : t.like}
              </button>
            ) : (
              <Link href={`/login?next=/playground/gallery/${g.id}`} className="inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-line px-5 py-2.5 text-sm font-bold text-heading">
                <Heart className="h-4 w-4" aria-hidden /> {t.signIn}
              </Link>
            )}
          </div>
        </section>
        {note && (
          <p role="status" className="rounded-xl bg-info-soft p-3 text-sm text-heading">
            {note}
          </p>
        )}

        <section className="flex flex-col gap-3" aria-labelledby="gi-try">
          <h2 id="gi-try" className="text-[32px] font-extrabold tracking-[-1px] text-[#2A1E14]">
            {t.tryIt}
          </h2>
          <AgentPlayer sandbox={sb} workspace={g.workspace} name={g.title} lang={lang} />
          <Link href={`/playground/arcade/${g.id}`} className="inline-flex items-center gap-2 self-start rounded-2xl bg-[#B5482A] px-5 py-3 font-extrabold text-white" data-testid="gallery-trick">
            🕹️ {lang === 'hi' ? 'आर्केड में इसे चकमा दो' : 'Trick it in the Arcade'}
          </Link>
        </section>

        <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-6" aria-labelledby="gi-how">
          <h2 id="gi-how" className="text-2xl font-extrabold text-[#2A1E14]">
            {t.how}
          </h2>
          <ol className="flex flex-col gap-1 rounded-2xl bg-[#FBF6EC] p-4 font-mono text-sm text-[#2A1E14]">
            {words.map((w, i) => (
              <li key={i} style={{ paddingLeft: `${w.depth * 1.5}em` }} className={w.depth === 0 ? 'font-bold' : undefined}>
                {w.text}
              </li>
            ))}
          </ol>
        </section>

        <button type="button" onClick={() => setConfirm(true)} className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted hover:text-danger">
          <Flag className="h-4 w-4" aria-hidden /> {t.report}
        </button>
      </div>
      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true" aria-labelledby="gi-report">
          <div className="pg-pop flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-card p-6 shadow-xl">
            <p id="gi-report" className="text-body-md text-heading">
              {t.reportAsk}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setConfirm(false)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirm(false);
                  void reportItem(g.id).then(() => setNote(t.reported), (e) => setNote(e.message));
                }}
                className="rounded-xl bg-danger px-4 py-2 font-bold text-white"
              >
                {t.reportYes}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
