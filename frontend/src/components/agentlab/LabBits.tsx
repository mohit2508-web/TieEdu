import React, { useState } from 'react';
import { BookOpen, Bot, Bug, Eye, Flag, Flame, Home, Lock, Route, Shield, Soup, Star, Zap } from 'lucide-react';
import type { BadgeDef } from '@/lib/agentkit';
import { askGuardian, TINT_BG, type LabMe, type LabQuestView } from '@/lib/agentlab/account';
import { cn } from '@/lib/cn';

/** Small pieces shared by the Passport, the onboarding and the playground home (W1). */

export function Avatar({ avatar, size = 64 }: { avatar: LabMe['profile']['avatar']; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full border-4 border-[#FFFFFF] shadow-[0_8px_20px_-10px_rgba(42,30,20,.5)]" style={{ width: size, height: size, background: TINT_BG[avatar?.tint || 'sun'] || '#FFE3A3', fontSize: size * 0.5 }} aria-hidden>
      {avatar?.emoji || '🤖'}
    </span>
  );
}

export function LevelBar({ level, xp, lang = 'en', dark = false }: { level: LabMe['level']; xp: number; lang?: 'en' | 'hi'; dark?: boolean }) {
  const pct = Math.round((level.into / Math.max(1, level.need)) * 100);
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className={cn('flex items-baseline justify-between text-sm font-bold', dark ? 'text-white' : 'text-[#2A1E14]')}>
        <span>
          {lang === 'hi' ? 'लेवल' : 'Level'} {level.level}
        </span>
        <span className={cn('font-semibold', dark ? 'text-[#E9E1FA]' : 'text-[#6B5B4B]')}>
          {level.into} / {level.need} XP
        </span>
      </div>
      <div className={cn('h-3 overflow-hidden rounded-full', dark ? 'bg-white/20' : 'bg-[#F3E8D6]')} role="progressbar" aria-valuemin={0} aria-valuemax={level.need} aria-valuenow={level.into} aria-label={`${xp} XP in total`}>
        <div className="h-full rounded-full bg-[#FFA41B] transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function QuestRow({ q, label, lang = 'en' }: { q: LabQuestView; label: string; lang?: 'en' | 'hi' }) {
  const pct = Math.round((q.progress / Math.max(1, q.goal)) * 100);
  return (
    <div className={cn('flex items-center gap-4 rounded-[22px] border-2 p-4', q.done ? 'border-[#B9DFA8] bg-[#EEF8E8]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-testid={`quest-${q.qkey.slice(0, 1)}`}>
      <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-2xl', q.done ? 'bg-[#146C45] text-white' : 'bg-[#FFF1D6] text-[#8A5A10]')} aria-hidden>
        <Flag className="h-6 w-6" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[12px] font-extrabold uppercase tracking-wide text-[#6B5B4B]">{label}</span>
        <b className="text-[16px] leading-snug text-[#2A1E14]">{lang === 'hi' ? q.hi : q.text}</b>
        <div className="h-2 overflow-hidden rounded-full bg-[#F3E8D6]" aria-hidden>
          <div className={cn('h-full rounded-full', q.done ? 'bg-[#146C45]' : 'bg-[#5B3F9E]')} style={{ width: `${pct}%` }} />
        </div>
      </div>
      <span className="shrink-0 text-right text-sm font-bold text-[#2A1E14]">
        {q.done ? (lang === 'hi' ? 'पूरा ✓' : 'Done ✓') : `${q.progress}/${q.goal}`}
        <span className="block text-[12px] font-semibold text-[#6B5B4B]">+{q.xp} XP</span>
      </span>
    </div>
  );
}

const BADGE_ICON = { star: Star, shield: Shield, bolt: Zap, home: Home, road: Route, book: BookOpen, bowl: Soup, flame: Flame, flag: Flag, bot: Bot, bug: Bug, eye: Eye } as const;
const BADGE_TINT: Record<BadgeDef['icon'], string> = { star: '#FFA41B', shield: '#5B3F9E', bolt: '#2B3FB3', home: '#B5482A', road: '#0B4F4A', book: '#2C3A85', bowl: '#8A5A10', flame: '#D2380F', flag: '#146C45', bot: '#5B3F9E', bug: '#9A2A12', eye: '#3E2A70' };

export function BadgeTile({ b, earned, fresh }: { b: BadgeDef; earned: boolean; fresh?: boolean }) {
  const Icon = BADGE_ICON[b.icon] || Star;
  return (
    <li className={cn('relative flex flex-col items-center gap-2 rounded-[22px] border-2 p-3 text-center', earned ? 'border-[#EADFCC] bg-[#FFFFFF]' : 'border-dashed border-[#E2D6C2] bg-[#FBF6EC]', fresh && 'pg-pop')} data-earned={earned ? '1' : '0'}>
      <span className="grid h-14 w-14 place-items-center rounded-full" style={{ background: earned ? BADGE_TINT[b.icon] : '#EDE4D5' }} aria-hidden>
        {earned ? <Icon className="h-7 w-7 text-white" strokeWidth={2.2} /> : <Lock className="h-6 w-6 text-[#A89880]" />}
      </span>
      <b className={cn('text-[14px] leading-tight', earned ? 'text-[#2A1E14]' : 'text-[#6B5B4B]')}>{b.name}</b>
      <span className="text-[12px] leading-snug text-[#6B5B4B]">{b.hint}</span>
      {fresh && <span className="absolute -top-2 right-2 rounded-full bg-[#D2380F] px-2 py-0.5 text-[11px] font-extrabold text-white">NEW</span>}
      <span className="sr-only">{earned ? 'Earned' : 'Not earned yet'}</span>
    </li>
  );
}

/** Ask a grown-up to say yes to sharing. Used on the Passport and the last onboarding step. */
export function GuardianForm({ me, onSent, lang = 'en' }: { me: LabMe; onSent?: () => void; lang?: 'en' | 'hi' }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pending = me.profile.consent === 'pending';
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await askGuardian(email);
      setMsg({ ok: true, text: r.sent ? (lang === 'hi' ? 'ईमेल भेज दिया! अपने बड़े से इनबॉक्स देखने को कहो।' : 'Sent! Ask your grown-up to check their inbox.') : lang === 'hi' ? 'ईमेल अभी नहीं गया। थोड़ी देर में फिर कोशिश करो।' : 'The email did not go out yet. Try again in a little while.' });
      onSent?.();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={send} className="flex flex-col gap-3" data-testid="guardian-form">
      {pending && me.profile.guardian_email_hint && (
        <p className="rounded-2xl bg-[#FFF1D6] px-4 py-3 text-[15px] text-[#2A1E14]">
          {lang === 'hi' ? 'हमने ईमेल भेजा है: ' : 'We sent a link to '}
          <b>{me.profile.guardian_email_hint}</b>. {lang === 'hi' ? 'उनके हाँ कहने का इंतज़ार है।' : 'Waiting for them to say yes.'}
        </p>
      )}
      <label className="flex flex-col gap-1.5 text-[15px] font-bold text-[#2A1E14]">
        {pending ? (lang === 'hi' ? 'दूसरा ईमेल भेजना है?' : 'Send it again, or to someone else') : lang === 'hi' ? 'माता-पिता या टीचर का ईमेल' : 'A parent’s or guardian’s email'}
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="parent@example.com" autoComplete="off" className="h-12 rounded-2xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-4 text-[16px] font-medium text-[#2A1E14] outline-none focus:border-[#5B3F9E]" />
      </label>
      <button type="submit" disabled={busy} className="h-12 rounded-2xl bg-[#5B3F9E] px-5 text-[16px] font-extrabold text-white shadow-[0_4px_0_#3E2A70] transition active:translate-y-0.5 active:shadow-none disabled:opacity-60">
        {busy ? '…' : lang === 'hi' ? 'लिंक भेजो' : 'Send the link'}
      </button>
      {msg && (
        <p role="status" className={cn('text-[14px] font-semibold', msg.ok ? 'text-[#146C45]' : 'text-[#B42318]')}>
          {msg.text}
        </p>
      )}
    </form>
  );
}
