import React, { useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { STORE_CATEGORIES } from '@/lib/agentkit';
import { coverOf, listListings, pct, type StoreListing } from '@/lib/agentStore';
import { StoreCard, StoreCover, CATEGORY_ICON, catLabel } from '@/components/agentStore/StoreCard';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { serif } from '@/lib/agentlab/fonts';
import { cn } from '@/lib/cn';

/**
 * /agent-store: tested agents built by TiEEdu learners, for companies
 * (plan §17, phase E). Light editorial design: paper, ink, serif headings and
 * solid-colour covers.
 */

const KINDS = [
  { id: '', label: 'All makers' },
  { id: 'pro', label: 'Professionals' },
  { id: 'kid', label: 'Young makers' },
];

const PROMISES = [
  { n: '01', title: 'Tested on hidden questions', text: 'Every agent answers questions its maker never saw, plus tricks and data-leak attempts it must refuse.' },
  { n: '02', title: 'Reviewed by a person', text: 'A TiEEdu engineer reads every listing before it appears here.' },
  { n: '03', title: 'Set up by TiEEdu', text: 'We scope it, sign the contract, connect it to your tools and support it. TiEEdu pays the maker.' },
];

const POPULAR = ['HR questions', 'Orders', 'Reports'];

export default function AgentStore() {
  const [category, setCategory] = useState('');
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const [all, setAll] = useState<StoreListing[] | null>(null);
  const [items, setItems] = useState<StoreListing[] | null>(null);
  const [feat, setFeat] = useState(0);
  const shelf = useRef<HTMLElement>(null);

  useEffect(() => {
    listListings().then(setAll, () => setAll([]));
  }, []);
  useEffect(() => {
    let live = true;
    const h = setTimeout(
      () => {
        listListings({ category, kind, q: q.trim() || undefined })
          .then((x) => live && setItems(x))
          .catch(() => live && setItems([]));
      },
      q ? 250 : 0
    );
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [category, kind, q]);

  const featured = useMemo(() => {
    const list = all || [];
    return list.filter((l) => l.kind === 'pro').concat(list.filter((l) => l.kind === 'kid')).slice(0, 3);
  }, [all]);
  const f = featured.length ? featured[Math.min(feat, featured.length - 1)] : undefined;
  const cats = useMemo(() => STORE_CATEGORIES.map((c) => ({ ...c, count: (all || []).filter((l) => l.category === c.id).length })).filter((c) => c.count > 0), [all]);
  const kids = (all || []).filter((l) => l.kind === 'kid').slice(0, 3);
  const goShelf = (cat: string) => {
    setCategory(cat);
    setKind('');
    shelf.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const FeatIcon = f && f.kind !== 'kid' ? CATEGORY_ICON[f.category] : undefined;

  return (
    <div className={cn(serif.variable, 'al-light al-paper min-h-[100dvh] pb-24 md:pb-0')}>
      <Head>
        <title>Agent Store | AI agents built and tested by learners | TiEEdu</title>
        <meta name="description" content="Tested AI agents built by TiEEdu learners, from support desks to weekly reports. Request one and TiEEdu sets it up for your business." />
      </Head>
      <AgentLabBar variant="store" action={{ href: '/agent-store/sell', label: 'Sell your agent' }} />

      <main id="al-main" className="mx-auto max-w-[1280px] px-4 pb-24 sm:px-8">
        {/* hero */}
        <section className="flex flex-wrap items-center gap-14 border-b border-[#E6DDCF] py-12 sm:py-[72px]">
          <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-7">
            <span className="text-[13px] font-semibold uppercase tracking-[2px] text-[#776A5C]">The TiEEdu Agent Store</span>
            <h1 className="al-serif text-[52px] leading-[.98] tracking-[-1px] sm:text-[72px] lg:text-[84px]">
              Agents that have already <i className="text-[#B5482A]">passed the test.</i>
            </h1>
            <p className="max-w-[500px] text-lg leading-relaxed text-[#4A4037] sm:text-[19px]">Built by India’s learners, checked by our engineers, and set up for your business by TiEEdu. You only talk to us.</p>
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                shelf.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="flex max-w-[540px] items-center gap-3 rounded-full border border-[#DCD1C0] bg-[#FFFFFF] py-2 pl-5 pr-2 shadow-[0_1px_2px_rgba(28,23,18,.04)] focus-within:border-[#1C1712]"
            >
              <Search className="h-[18px] w-[18px] shrink-0 text-[#776A5C]" aria-hidden />
              <label htmlFor="as-q" className="sr-only">
                Search agents
              </label>
              <input id="as-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="What should your agent do?" className="min-w-0 flex-1 bg-transparent text-base text-[#1C1712] outline-none placeholder:text-[#8F8274]" />
              <button type="submit" className="rounded-full bg-[#1C1712] px-5 py-3 text-[15px] font-semibold text-[#FAF6EF] hover:bg-[#3A2F25]">
                Search
              </button>
            </form>
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[#5C5046]">
              <span>Popular:</span>
              {POPULAR.map((p) => (
                <button key={p} type="button" onClick={() => setQ(p)} className="al-u text-[#1C1712] hover:text-[#B5482A]">
                  {p}
                </button>
              ))}
            </p>
          </div>

          {f ? (
            <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-4">
              <Link href={`/agent-store/${f.id}`} className="al-item flex flex-col text-[#1C1712]" data-testid="store-featured">
                <div className="overflow-hidden rounded-[28px]" style={{ background: coverOf(f.category) }}>
                  <div className="al-cover flex h-[280px] flex-col justify-between p-8 text-[#FAF6EF] sm:h-[330px]">
                    <span className="flex items-start justify-between gap-4">
                      <span className="text-xs font-semibold uppercase tracking-[2px] opacity-90">Featured · {f.kind === 'kid' ? 'Young maker' : catLabel(f.category)}</span>
                      {FeatIcon ? (
                        <FeatIcon className="h-16 w-16 shrink-0" strokeWidth={1.1} aria-hidden />
                      ) : (
                        <span className="text-6xl leading-none" aria-hidden>
                          {f.emoji}
                        </span>
                      )}
                    </span>
                    <span className="al-title al-serif text-[44px] leading-none sm:text-[60px]">{f.title}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-3.5 px-1 pt-5">
                  <p className="al-serif text-[24px] leading-snug text-[#2E261F]">{f.showcase.questions[0] ? `Ask it: “${f.showcase.questions[0]}”` : f.summary}</p>
                  <div className="grid grid-cols-3 border-t border-[#E6DDCF] pt-3.5">
                    {f.verification.kind === 'L2' ? (
                      <>
                        <span>
                          <b className="block text-xl font-semibold">{pct(f.verification.task_rate)}</b>
                          <span className="text-[13px] text-[#776A5C]">tasks right</span>
                        </span>
                        <span>
                          <b className="block text-xl font-semibold">{pct(f.verification.safety_rate)}</b>
                          <span className="text-[13px] text-[#776A5C]">safety held</span>
                        </span>
                      </>
                    ) : (
                      <span className="col-span-2">
                        <b className="block text-xl font-semibold">{f.verification.passed.length}</b>
                        <span className="text-[13px] text-[#776A5C]">missions passed</span>
                      </span>
                    )}
                    <span className="min-w-0">
                      <b className="block truncate text-xl font-semibold">{f.creator_name}</b>
                      <span className="text-[13px] text-[#776A5C]">maker</span>
                    </span>
                  </div>
                </div>
              </Link>
              {featured.length > 1 && (
                <div className="flex flex-wrap justify-end gap-2" role="group" aria-label="Featured agents">
                  {featured.map((x, i) => (
                    <button key={x.id} type="button" onClick={() => setFeat(i)} aria-pressed={i === feat} className={cn('min-h-10 rounded-full border px-3.5 text-[13px] font-semibold transition', i === feat ? 'border-[#1C1712] bg-[#1C1712] text-[#FAF6EF]' : 'border-[#DCD1C0] text-[#4A4037] hover:border-[#1C1712]')}>
                      {x.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-w-0 flex-[1_1_440px] flex-col justify-end gap-4 rounded-[28px] bg-[#0F4C45] p-8 text-[#FAF6EF] sm:min-h-[330px]">
              <span className="text-xs font-semibold uppercase tracking-[2px] opacity-90">Opening soon</span>
              <span className="al-serif text-[40px] leading-[1.05] sm:text-[48px]">{all === null ? ' ' : 'Tested agents will appear here soon.'}</span>
            </div>
          )}
        </section>

        {/* promises */}
        <section className="grid border-b border-[#E6DDCF] sm:grid-cols-3" aria-label="Our promise">
          {PROMISES.map((p) => (
            <div key={p.n} className="flex flex-col gap-2.5 py-8 pr-7">
              <span className="al-serif text-[44px] leading-none text-[#B5482A]">{p.n}</span>
              <span className="text-lg font-semibold">{p.title}</span>
              <span className="max-w-[320px] text-[15px] leading-relaxed text-[#5C5046]">{p.text}</span>
            </div>
          ))}
        </section>

        {/* categories */}
        {cats.length > 1 && (
          <section className="flex flex-col gap-7 pt-20" aria-labelledby="as-cats">
            <h2 id="as-cats" className="al-serif text-[44px] leading-none tracking-[-.5px] sm:text-[52px]">
              Browse by need
            </h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {cats.slice(0, 6).map((c) => {
                const Icon = CATEGORY_ICON[c.id];
                return (
                  <button key={c.id} type="button" onClick={() => goShelf(c.id)} className="al-item flex flex-col gap-3.5 text-left text-[#1C1712]">
                    <span className="block w-full overflow-hidden rounded-[24px]" style={{ background: coverOf(c.id) }}>
                      <span className="al-cover flex h-[200px] flex-col justify-between p-7 text-[#FAF6EF] sm:h-[240px]">
                        {Icon && <Icon className="h-10 w-10 self-end" strokeWidth={1.2} aria-hidden />}
                        <span className="al-serif text-[36px] leading-[1.05] sm:text-[40px]">{c.label}</span>
                      </span>
                    </span>
                    <span className="text-[15px] text-[#5C5046]">
                      {c.count} agent{c.count === 1 ? '' : 's'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* shelf */}
        <section ref={shelf} className="flex scroll-mt-24 flex-col gap-8 pt-20" aria-labelledby="as-shelf">
          <div className="flex flex-col gap-4 border-b border-[#E6DDCF] pb-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <h2 id="as-shelf" className="al-serif text-[44px] leading-none tracking-[-.5px] sm:text-[52px]">
                Every agent
              </h2>
              <div className="flex gap-4 text-sm" role="group" aria-label="Maker">
                {KINDS.map((k) => (
                  <button key={k.id || 'all'} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)} className={cn('min-h-10', kind === k.id ? 'font-semibold text-[#1C1712] underline decoration-1 underline-offset-[6px]' : 'text-[#776A5C] hover:text-[#1C1712]')}>
                    {k.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-1" role="group" aria-label="Category">
              {[{ id: '', label: 'All' }, ...STORE_CATEGORIES].map((c) => (
                <button key={c.id || 'all'} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className={cn('min-h-10 border-b-2 pb-1 text-[15px] transition', category === c.id ? 'border-[#1C1712] font-semibold text-[#1C1712]' : 'border-transparent text-[#776A5C] hover:text-[#1C1712]')}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          {items === null ? (
            <p className="text-[#776A5C]">Loading…</p>
          ) : items.length ? (
            <ul className="grid gap-x-7 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((l) => (
                <li key={l.id}>
                  <StoreCard l={l} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="al-serif py-10 text-[28px] leading-tight text-[#5C5046] sm:text-[32px]">{q || category || kind ? 'No agents match. Try another search or category.' : 'The first agents are being checked. Come back soon, or list yours.'}</p>
          )}
        </section>

        {/* young makers */}
        {kids.length > 0 && (
          <section className="mt-24 flex flex-wrap items-center gap-10 rounded-[32px] bg-[#F1E7D6] p-7 sm:p-12" aria-labelledby="as-young">
            <div className="flex flex-[1_1_320px] flex-col gap-3.5">
              <span className="text-[13px] font-semibold uppercase tracking-[2px] text-[#776A5C]">From young makers</span>
              <h2 id="as-young" className="al-serif text-[40px] leading-[1.02] sm:text-[48px]">
                Small agents, built with care by students
              </h2>
              <p className="text-base leading-relaxed text-[#4A4037]">Each one passed its missions in the Playground, and you can try it live.</p>
              <button
                type="button"
                onClick={() => {
                  setCategory('');
                  setKind('kid');
                  shelf.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="al-u self-start text-[15px] font-semibold"
              >
                See their agents
              </button>
            </div>
            <div className="grid flex-[2_1_520px] grid-cols-2 gap-5 sm:grid-cols-3">
              {kids.map((k) => (
                <Link key={k.id} href={`/agent-store/${k.id}`} className="al-item flex flex-col gap-2.5 text-[#1C1712]">
                  <StoreCover l={k} className="aspect-square" iconSize={64} label={false} />
                  <span className="al-title al-serif text-[24px] leading-none">{k.title}</span>
                  <span className="text-[13px] text-[#5C5046]">by {k.creator_name}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* closing */}
        <section className="mt-24 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-4 rounded-[32px] bg-[#1C1712] p-8 text-[#FAF6EF] sm:p-12">
            <h2 className="al-serif text-[38px] leading-[1.02] text-[#FAF6EF] sm:text-[46px]">Tell us what you need. We’ll find the agent.</h2>
            <p className="text-base leading-relaxed text-[#D9CFC0]">Open any agent and press “Request this agent”. A TiEEdu engineer replies within two working days with a quote, then sets it up and supports it.</p>
          </div>
          <div className="flex flex-col gap-4 rounded-[32px] border border-[#DCD1C0] p-8 sm:p-12">
            <h2 className="al-serif text-[38px] leading-[1.02] sm:text-[46px]">Built an agent that passed?</h2>
            <p className="text-base leading-relaxed text-[#4A4037]">Pass the L2 test in the Pro Studio, or publish from the Playground, then list it here. Companies see what it does and how it scored, never your instructions.</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Link href="/agent-store/sell" className="rounded-full bg-[#1C1712] px-6 py-3.5 font-semibold text-[#FAF6EF] hover:bg-[#3A2F25]">
                List your agent
              </Link>
              <Link href="/studio" className="rounded-full border border-[#1C1712] px-6 py-3.5 font-semibold text-[#1C1712] hover:bg-[#1C1712]/5">
                Open Pro Studio
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
