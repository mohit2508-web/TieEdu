import React from 'react';
import type { GetStaticProps } from 'next';
import Link from 'next/link';
import { Award, Bug, Crown, Eye, Map, Puzzle, Swords, Trophy, Users, Wand2, Workflow, FlaskConical } from 'lucide-react';
import { HeroDemo } from '@/components/playground/HeroDemo';
import { CtaBand, MorePages, PageHero, SchoolsShell, Ticks, eyebrow, h2, lead, wrap } from '@/components/schools/SchoolsShell';
import type { LadderStep, SchoolStat, WorldInfo } from '@/lib/schools/stats';
import { cn } from '@/lib/cn';

/** /schools/agent-lab — inside the Agent Lab, for the principal and the computer teacher (plan §4). */

const MODES = [
  { icon: Puzzle, title: 'Build', text: 'Snap blocks together: when something happens, check, act, say. Run it in the world and earn up to three stars.' },
  { icon: Bug, title: 'Find the bug', text: 'An agent is broken. Read its blocks, find the mistake, fix it.' },
  { icon: Eye, title: 'Predict', text: 'Guess what the agent will do before you press Run. Thinking before doing.' },
  { icon: Crown, title: 'Boss levels', text: 'A busy day with surprises. The agent is tested on days it has never seen.' },
  { icon: Users, title: 'Team missions', text: 'Several agents share the work and hand jobs to each other.' },
  { icon: FlaskConical, title: 'Test Bench', text: 'Older students write their own tests before they call an agent done.' },
];

const PLAY = [
  { icon: Wand2, title: 'Agent Arcade', text: 'Try to trick an agent into breaking a rule. Find its weak spot, then fix it. AI safety, learned by doing.' },
  { icon: Swords, title: 'Weekly Arena', text: 'Every week a new challenge, scored on secret test days. A natural house-vs-house contest.' },
  { icon: Trophy, title: 'Team Arena and Agent Jam', text: 'Squads enter teams of agents into weekly and monthly contests.' },
  { icon: Map, title: 'Agent City', text: 'A 3D map of every world. It switches to a simple 2D map on older computers.' },
  { icon: Workflow, title: 'Flow view', text: 'From Class 9, the same agent shown as a flow diagram — the bridge to real code.' },
  { icon: Award, title: 'Passport, badges and certificates', text: 'Every win goes into the child’s Agent Passport. The Maker Certificate is signed and QR-verified.' },
];

export default function AgentLabPage({ stats, ladder, worlds }: { stats: SchoolStat[]; ladder: LadderStep[]; worlds: WorldInfo[] }) {
  return (
    <SchoolsShell title="The Agent Lab for schools — Class 3–12 | TiEEdu" description="Inside the TiEEdu Agent Lab: worlds, missions, safety lessons, contests and certificates for Class 3 to 12. Runs in any browser." path="/schools/agent-lab">
      <PageHero
        kicker="Agent Lab"
        src="agent-lab"
        title={
          <>
            Children don’t just use AI. <i className="text-[#0E4D3C]">They build it.</i>
          </>
        }
        text="An AI agent is a helper that notices something, decides and acts. In the Agent Lab, children build agents for a pretend home, street, school and canteen — and learn to make them safe, fair and honest."
        aside={
          <div className="flex flex-col gap-3">
            <HeroDemo lang="en" />
            <p className="text-[14px] text-[#4F5A54]">A real Class 3 mission. Press a button and watch the agent decide.</p>
          </div>
        }
      />

      {/* numbers */}
      <section className="border-b border-[#E7DDCB] bg-[#FFFDF8]">
        <dl className={cn(wrap, 'grid grid-cols-2 gap-6 py-10 sm:grid-cols-4')}>
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col">
              <dt className="order-2 text-[14px] text-[#4F5A54]">{s.label}</dt>
              <dd className="al-serif order-1 text-[52px] leading-none text-[#0E4D3C]">{s.n}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* worlds */}
      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>The worlds</span>
              <h2 className={h2}>Worlds children already know.</h2>
            </div>
            <p className={lead}>A home, a street, a school library, a canteen — and for older students a school help desk, an inbox, a scheme finder, a study planner and a trip shopper. Each world has its own goals and its own safety rules.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="worlds">
            {worlds.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-4 rounded-[20px] border border-[#E7DDCB] bg-[#FFFDF8] px-5 py-5">
                <span className="flex flex-col gap-1">
                  <span className="al-serif text-[28px] leading-none">{w.title}</span>
                  <span className="text-[13px] font-semibold uppercase tracking-wider text-[#7A5A12]">{w.band} level</span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="al-serif text-[34px] leading-none text-[#0E4D3C]">{w.missions}</span>
                  <span className="text-[12px] text-[#4F5A54]">missions</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ladder */}
      <section className="border-b border-[#E7DDCB] bg-[#F3ECDF]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>Levels</span>
            <h2 className={h2}>From blocks to real code.</h2>
          </div>
          <ol className="flex flex-col">
            {ladder.map((b) => (
              <li key={b.id} className="grid gap-3 border-t border-[#DDD1BC] py-6 md:grid-cols-[220px_1fr_260px] md:gap-8">
                <span className="flex flex-col">
                  <span className="al-serif text-[36px] leading-none">{b.label}</span>
                  <span className="text-[14px] font-semibold text-[#7A5A12]">{b.who}</span>
                </span>
                <span className="text-[16px] leading-relaxed text-[#2E3833]">{b.builds}</span>
                <span className="text-[14px] font-semibold text-[#0E4D3C]">{b.skills}</span>
              </li>
            ))}
          </ol>
          <p className="text-[15px] text-[#4F5A54]">A short placement check puts every child at the right level on day one.</p>
        </div>
      </section>

      {/* modes */}
      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>Ways to learn</span>
            <h2 className={h2}>Not just building. Thinking.</h2>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODES.map((m) => (
              <li key={m.title} className="flex flex-col gap-3 rounded-[22px] border border-[#E7DDCB] bg-[#FFFDF8] p-6">
                <m.icon className="h-8 w-8 text-[#0E4D3C]" strokeWidth={1.5} aria-hidden />
                <span className="text-[19px] font-semibold">{m.title}</span>
                <span className="text-[15px] leading-relaxed text-[#4F5A54]">{m.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* play */}
      <section className="border-b border-[#E7DDCB] bg-[#0E4D3C] text-[#FAF6EE]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#E2BF6E]')}>Why children keep coming back</span>
              <h2 className="al-serif text-[42px] leading-[1.02] tracking-[-0.5px] sm:text-[60px]">It feels like a game. It teaches like a lab.</h2>
            </div>
            <p className="text-[18px] leading-relaxed text-[#D6E4DC]">Contests, a city map, badges and a robot avatar keep children practising — while every point is earned by building an agent that works and stays safe.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PLAY.map((m) => (
              <li key={m.title} className="flex flex-col gap-3 rounded-[22px] border border-[#2C6B57] bg-[#125A46] p-6">
                <m.icon className="h-8 w-8 text-[#E2BF6E]" strokeWidth={1.5} aria-hidden />
                <span className="text-[19px] font-semibold">{m.title}</span>
                <span className="text-[15px] leading-relaxed text-[#CFE0D7]">{m.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* tech */}
      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'grid gap-10 py-20 sm:py-24 lg:grid-cols-2')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>What you need</span>
            <h2 className={h2}>Your existing computer lab is enough.</h2>
          </div>
          <div className="flex flex-col gap-6">
            <Ticks
              items={[
                'Runs in any modern browser — nothing to install',
                'Works on lab PCs, laptops and tablets',
                'Simple 2D map on older computers',
                'Children log in with a class code and three pictures',
                'Explorer and Builder missions can be switched to Hindi',
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <Link href="/playground/start" className="text-[15px] font-semibold text-[#0E4D3C] underline underline-offset-4">
                Try the first mission yourself
              </Link>
              {/* Static pages (public/agents), so plain links. */}
              <a href="/agents/demo" className="text-[15px] font-semibold text-[#0E4D3C] underline underline-offset-4">
                Play the voiced demo
              </a>
              <a href="/agents" className="text-[15px] font-semibold text-[#0E4D3C] underline underline-offset-4">
                Full Agent Lab tour, Class 3 to college
              </a>
            </div>
          </div>
        </div>
      </section>

      <CtaBand title="See your own students build their first agent." text="Book a free demo for your principal and computer teacher — online or at your school." src="agent-lab" />
      <MorePages current="/schools/agent-lab" />
    </SchoolsShell>
  );
}

export const getStaticProps: GetStaticProps = async () => {
  const { schoolStats, ladder, worlds } = await import('@/lib/schools/stats');
  return { props: { stats: schoolStats(), ladder: ladder(), worlds: worlds() } };
};
