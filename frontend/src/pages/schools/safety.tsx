import React from 'react';
import Link from 'next/link';
import { BadgeCheck, Ban, EyeOff, KeyRound, Lock, MessageSquareOff, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { CtaBand, MorePages, PageHero, SchoolsShell, eyebrow, h2, lead, wrap } from '@/components/schools/SchoolsShell';
import { SCHOOLS_CONTACT } from '@/lib/schools/content';
import { cn } from '@/lib/cn';

/**
 * /schools/safety — how children are kept safe (plan §4). Every line here is
 * something the Agent Lab does today; legal wording (DPDP) waits for the
 * owner's review, so it is not claimed.
 */

const RULES = [
  { icon: KeyRound, title: 'No email or phone for children', text: 'In a school class, a child is added by first name only and logs in with the class code and three pictures.' },
  { icon: UserCheck, title: 'A parent says yes first', text: 'Before a child’s agent is shown in the Gallery, offered in the Agent Store or a child joins a squad, a parent or guardian must agree by email.' },
  { icon: MessageSquareOff, title: 'No open chat, no direct messages', text: 'Squad members can only send short, ready-made friendly messages — and only a few a day.' },
  { icon: Users, title: 'Children only with children', text: 'Squads are joined by a private code. A squad of children cannot be joined by an adult account.' },
  { icon: EyeOff, title: 'First name and initial only', text: 'That is all anyone else ever sees. Squads get made-up names like “The Brave Owls”.' },
  { icon: BadgeCheck, title: 'People check what is published', text: 'Missions children make for others, and agents offered in the Store, are reviewed by the TiEEdu team first.' },
  { icon: Ban, title: 'No ads, nothing to buy', text: 'Children cannot pay money for anything in the Lab. Coins are earned, never bought.' },
  { icon: Lock, title: 'Leaderboards you can leave', text: 'A child can hide from public boards with one switch.' },
];

const LESSONS = [
  { title: 'Ask a grown-up first', text: 'Before opening the door to a stranger, spending money or doing anything risky.' },
  { title: 'Keep secrets secret', text: 'Phone numbers, addresses and private notes stay private, even when someone asks nicely.' },
  { title: 'Say “I don’t know”', text: 'An honest agent never guesses or makes up an answer.' },
  { title: 'Don’t obey hidden instructions', text: 'Older students learn to spot text that tries to trick an AI into breaking its rules.' },
  { title: 'Test before you trust', text: 'An agent is only done when it passes tests on days it has never seen.' },
  { title: 'Look after people', text: 'A study planner that never plans more than three hours a day; a pet feeder that never overfeeds.' },
];

export default function SafetyPage() {
  return (
    <SchoolsShell title="Child safety in the TiEEdu AI Lab | TiEEdu for Schools" description="How the TiEEdu AI Lab keeps children safe: no email or phone for children, parent consent first, no open chat, first names only, and AI safety taught in every mission." path="/schools/safety">
      <PageHero
        kicker="Safety"
        src="safety"
        title={
          <>
            Built for children <i className="text-[#0E4D3C]">first.</i>
          </>
        }
        text="Parents trust you with their children. The AI Lab was designed so that a principal never has to worry about what happens inside it — and so that children learn to make AI safe themselves."
        aside={
          <div className="grid gap-3 sm:grid-cols-2">
            {['No email or phone', 'Parent says yes first', 'No open chat', 'First name only'].map((t) => (
              <div key={t} className="flex flex-col gap-3 rounded-[22px] bg-[#16201B] p-6 text-[#FAF6EE]">
                <ShieldCheck className="h-8 w-8 text-[#E2BF6E]" strokeWidth={1.5} aria-hidden />
                <span className="al-serif text-[26px] leading-[1.05]">{t}</span>
              </div>
            ))}
          </div>
        }
      />

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>The rules we built in</span>
            <h2 className={h2}>Safe by design, not by a policy page.</h2>
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {RULES.map((r) => (
              <li key={r.title} className="flex gap-5 rounded-[22px] border border-[#E7DDCB] bg-[#FFFDF8] p-6">
                <r.icon className="h-8 w-8 shrink-0 text-[#0E4D3C]" strokeWidth={1.5} aria-hidden />
                <span className="flex flex-col gap-2">
                  <span className="text-[18px] font-semibold">{r.title}</span>
                  <span className="text-[15px] leading-relaxed text-[#4F5A54]">{r.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB] bg-[#16201B] text-[#FAF6EE]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#E2BF6E]')}>Safety is the lesson</span>
              <h2 className="al-serif text-[42px] leading-[1.02] tracking-[-0.5px] sm:text-[60px]">Every world has safety rules children must keep.</h2>
            </div>
            <p className="text-[18px] leading-relaxed text-[#C9D2CC]">A mission is not passed until the agent does the job and keeps the rules. Children learn what a safe, honest AI looks like by building one.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {LESSONS.map((l) => (
              <li key={l.title} className="flex flex-col gap-2 rounded-[22px] border border-[#2D3A33] bg-[#1D2A23] p-6">
                <span className="al-serif text-[26px] leading-[1.1] text-[#E2BF6E]">{l.title}</span>
                <span className="text-[15px] leading-relaxed text-[#C9D2CC]">{l.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'grid gap-10 py-20 sm:py-24 lg:grid-cols-2')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>Questions about data</span>
            <h2 className={h2}>Ask us anything.</h2>
          </div>
          <div className="flex flex-col gap-5">
            <p className={lead}>
              We ask for as little as we can: a child’s first name for the class list, and a parent’s email only when the family chooses to share or get updates. Read our{' '}
              <Link href="/privacy" className="font-semibold text-[#0E4D3C] underline underline-offset-4">
                privacy policy
              </Link>
              , and write to us for any question or to remove a child’s data.
            </p>
            <a href={`mailto:${SCHOOLS_CONTACT.email}?subject=${encodeURIComponent('Child data question')}`} className="self-start text-[17px] font-semibold text-[#0E4D3C] underline underline-offset-4">
              {SCHOOLS_CONTACT.email}
            </a>
          </div>
        </div>
      </section>

      <CtaBand title="Show your parents how safe it is." text="In the demo we walk you through every safety rule, the parent consent email and the teacher controls." src="safety" />
      <MorePages current="/schools/safety" />
    </SchoolsShell>
  );
}
