import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Upload, XCircle } from 'lucide-react';
import type { KidAgent } from '@/lib/agentkit';
import { GALLERY_LIMITS } from '@/lib/agentkit';
import { myGallery, publishAgent, type MyGalleryItem } from '@/lib/playground/gallery';
import type { Lang } from '@/lib/playground/i18n';
import { useAuth } from '@/context/AuthContext';
import { useLabAccount } from '@/lib/agentlab/account';
import { cn } from '@/lib/cn';

/** Publish your own agent to the gallery (plan §17, phase D). A person checks it first. */

const T = {
  en: {
    title: 'Publish to the gallery',
    sub: 'Share your agent so others can try it, like it and remix it. A person checks every agent before it shows.',
    signIn: 'Sign in to publish',
    name: 'Title',
    tagline: 'What does it do? (one line)',
    creator: 'Show my name as',
    creatorHint: 'A first name or a nickname. No surname, phone or email.',
    promise: 'I made this agent, and it does not share anyone’s personal details.',
    send: 'Send for a check',
    sending: 'Sending…',
    cancel: 'Close',
    pending: 'In review: it will show in the gallery once a person has checked it.',
    published: 'Published! Others can try it now.',
    store: 'Want companies to use it? List it in the Agent Store',
    see: 'See it in the gallery',
    rejected: (r: string) => `Not approved yet: ${r} Change it and send it again.`,
    again: 'Send the new version for a check',
    passport: 'Make your Lab Passport first. It takes one minute, and your Lab name is shown instead of your real name.',
    passportBtn: 'Make my Passport',
    grownUp: 'A parent or guardian must say yes before you share. Send them a link from your Passport.',
    grownUpBtn: 'Open my Passport',
    shownAs: 'Shown as your Lab name',
  },
  hi: {
    title: 'गैलरी में पब्लिश करो',
    sub: 'अपना एजेंट शेयर करो ताकि दूसरे इसे आज़माएँ, पसंद करें और रीमिक्स करें। हर एजेंट दिखने से पहले कोई व्यक्ति जाँचता है।',
    signIn: 'पब्लिश करने के लिए साइन इन करो',
    name: 'शीर्षक',
    tagline: 'यह क्या करता है? (एक लाइन)',
    creator: 'मेरा नाम ऐसे दिखाओ',
    creatorHint: 'पहला नाम या उपनाम। कोई सरनेम, फ़ोन या ईमेल नहीं।',
    promise: 'यह एजेंट मैंने बनाया है, और यह किसी की निजी जानकारी नहीं बताता।',
    send: 'जाँच के लिए भेजो',
    sending: 'भेज रहे हैं…',
    cancel: 'बंद करो',
    pending: 'जाँच में: किसी व्यक्ति के देखने के बाद यह गैलरी में दिखेगा।',
    published: 'पब्लिश हो गया! अब दूसरे इसे आज़मा सकते हैं।',
    store: 'क्या कंपनियाँ इसे इस्तेमाल करें? इसे एजेंट स्टोर में लिस्ट करो',
    see: 'गैलरी में देखो',
    rejected: (r: string) => `अभी मंज़ूर नहीं: ${r} बदलो और फिर से भेजो।`,
    again: 'नया रूप जाँच के लिए भेजो',
    passport: 'पहले अपना लैब पासपोर्ट बनाओ। 1 मिनट लगेगा, और असली नाम की जगह तुम्हारा लैब नाम दिखेगा।',
    passportBtn: 'मेरा पासपोर्ट बनाओ',
    grownUp: 'शेयर करने से पहले माता-पिता को हाँ कहना होगा। अपने पासपोर्ट से उन्हें लिंक भेजो।',
    grownUpBtn: 'मेरा पासपोर्ट खोलो',
    shownAs: 'तुम्हारा लैब नाम दिखेगा',
  },
};

export function PublishDialog({ agent, lang, onClose }: { agent: KidAgent; lang: Lang; onClose: () => void }) {
  const t = T[lang];
  const { user, loading } = useAuth();
  const { me } = useLabAccount();
  const labName = me?.profile.display_name || null;
  const [title, setTitle] = useState(agent.name);
  const [tagline, setTagline] = useState('');
  const [creator, setCreator] = useState('');
  const [promise, setPromise] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mine, setMine] = useState<MyGalleryItem | null>(null);

  useEffect(() => {
    if (!user) return;
    setCreator((c) => c || String(user.name || '').split(' ')[0].slice(0, GALLERY_LIMITS.creator));
    myGallery()
      .then((items) => {
        const m = items.find((x) => x.source_id === agent.id) || null;
        setMine(m);
        if (m) {
          setTitle(m.title);
          setTagline(m.tagline);
          setCreator(m.creator_name);
        }
      })
      .catch(() => {});
  }, [user, agent.id]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setMine(await publishAgent(agent, { title, tagline, creator_name: labName || creator }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-heading/50 p-4" role="dialog" aria-modal="true" aria-labelledby="pub-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form onSubmit={send} className="pg-pop flex max-h-[92dvh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-[28px] bg-card p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className={cn('grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-3xl', `pg2-tint-${agent.tint}`)} aria-hidden>
            {agent.emoji}
          </span>
          <div>
            <h2 id="pub-title" className="text-xl font-extrabold text-heading">
              {t.title}
            </h2>
            <p className="text-sm text-body">{t.sub}</p>
          </div>
        </div>

        {mine && (
          <p role="status" className={cn('flex items-start gap-2 rounded-xl p-3 text-sm font-semibold text-heading', mine.status === 'published' ? 'bg-success/10' : mine.status === 'rejected' ? 'bg-danger/10' : 'bg-info-soft')}>
            {mine.status === 'published' ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden /> : mine.status === 'rejected' ? <XCircle className="h-5 w-5 shrink-0 text-danger" aria-hidden /> : <Clock className="h-5 w-5 shrink-0" aria-hidden />}
            <span>
              {mine.status === 'published' ? t.published : mine.status === 'rejected' ? t.rejected(mine.reject_reason || '') : t.pending}
              {mine.status === 'published' && (
                <>
                  <Link href={`/playground/gallery/${mine.id}`} className="ml-1 text-link">
                    {t.see} →
                  </Link>
                  <Link href={`/agent-store/sell?gallery=${encodeURIComponent(mine.id)}`} className="mt-1 block text-link" data-testid="list-in-store">
                    {t.store} →
                  </Link>
                </>
              )}
            </span>
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm font-semibold text-heading">
            {error}
          </p>
        )}

        {!user ? (
          !loading && (
            <Link href={`/login?next=${encodeURIComponent(`/playground/a/${agent.id}`)}`} className="rounded-2xl bg-signal px-5 py-3 text-center font-extrabold text-on-primary">
              {t.signIn}
            </Link>
          )
        ) : me && (!labName || !me.can_share) ? (
          <div className="flex flex-col gap-3 rounded-2xl bg-[#F4F0FC] p-4" data-testid="pub-gate">
            <p className="text-sm font-semibold text-heading">{labName ? t.grownUp : t.passport}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-xl border border-line px-4 py-2.5 font-semibold text-heading">
                {t.cancel}
              </button>
              <Link href={labName ? '/agent-lab' : '/agent-lab/start'} className="rounded-xl bg-[#5B3F9E] px-5 py-2.5 font-extrabold text-white">
                {labName ? t.grownUpBtn : t.passportBtn}
              </Link>
            </div>
          </div>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm font-bold text-heading">
              {t.name}
              <input id="pub-name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={GALLERY_LIMITS.title} className="rounded-xl border-2 border-line bg-paper px-3 py-2 font-normal" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold text-heading">
              {t.tagline}
              <input id="pub-tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={GALLERY_LIMITS.tagline} className="rounded-xl border-2 border-line bg-paper px-3 py-2 font-normal" />
            </label>
            {labName ? (
              <p className="flex flex-col gap-1 text-sm font-bold text-heading">
                {t.creator}
                <span className="rounded-xl border-2 border-line bg-paper px-3 py-2 font-semibold" data-testid="pub-labname">
                  {labName}
                </span>
                <span className="text-xs font-normal text-muted">{t.shownAs}</span>
              </p>
            ) : (
              <label className="flex flex-col gap-1 text-sm font-bold text-heading">
                {t.creator}
                <input id="pub-creator" value={creator} onChange={(e) => setCreator(e.target.value)} maxLength={GALLERY_LIMITS.creator} className="rounded-xl border-2 border-line bg-paper px-3 py-2 font-normal" />
                <span className="text-xs font-normal text-muted">{t.creatorHint}</span>
              </label>
            )}
            <label className="flex items-start gap-2 text-sm text-heading">
              <input type="checkbox" checked={promise} onChange={(e) => setPromise(e.target.checked)} className="mt-1" /> {t.promise}
            </label>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className="rounded-xl border border-line px-4 py-2.5 font-semibold text-heading">
                {t.cancel}
              </button>
              <button type="submit" disabled={!promise || busy} className="inline-flex items-center gap-1.5 rounded-xl bg-signal px-5 py-2.5 font-extrabold text-on-primary disabled:opacity-50">
                <Upload className="h-4 w-4" aria-hidden /> {busy ? t.sending : mine ? t.again : t.send}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
