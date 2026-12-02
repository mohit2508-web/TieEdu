import React from 'react';
import { EditionEndpaper } from '@/components/flipbook/EditionPages';
import { EditionDocument, H3, Page, h3h, lines, node, openerItem, pad, type Item, type Table } from '@/components/flipbook/EditionEngine';
import { atlas as sourceAtlas } from '@/lib/atlas/tieeduAtlas';
import { publicAtlas, stripFills } from '@/lib/atlas/validate';
import { glossary, intro, method } from '@/lib/atlas/bookContent';
import type { Audience, Feature } from '@/lib/atlas/types';
import { BOOKS } from './registry';
import { BOOK_CONTACT } from './contact';
import QR from './generated/bookQr.json';

/**
 * The TiEEdu Book 2026–27 as a designed flipbook (BOOKS_LIBRARY_PLAN.md, phase 3).
 *
 * Every page is generated from the atlas (src/lib/atlas), so the book always matches
 * /everything: features, readers, courses, companies and FAQ come from data, and the
 * story, method and glossary from bookContent.ts. Pages are 560 x 792 (A4), packed by
 * the TiEEdu Edition engine (components/flipbook/EditionEngine.tsx).
 *
 * Book rules (owner, 2026-12-02): no prices (only a "Free" chip), no GLA Fellowship
 * (hidden in the atlas), nothing internal.
 */

const A = stripFills(publicAtlas(sourceAtlas));
const QRS = QR as Record<string, string>;
const PUBLISHED_PDFS = new Set(BOOKS.map((b) => b.pdf));
const FEAT = new Map(A.features.map((f) => [f.id, f]));

export const TIEEDU_BOOK_PDF = '/books/tieedu-book-2026-27.pdf';

const ACCENT: Record<string, string> = {
  students: '#2B7660', freshers: '#2B7660', parents: '#7A1E2B', colleges: '#A5452D', teachers: '#6B2D5E',
  schools: '#C38A26', recruiters: '#0D3A2F',
};
const AUD_CHAPTER: Record<string, string> = {
  student: 'students', fresher: 'freshers', parent: 'parents', college: 'colleges', teacher: 'teachers', school: 'schools', recruiter: 'recruiters',
};
const AUD_SHORT: Record<string, string> = {
  student: 'Students', fresher: 'Freshers', parent: 'Parents', college: 'Colleges', teacher: 'Teachers', school: 'Schools', recruiter: 'Recruiters',
};
const OPENER_LINE: Record<string, string> = {
  intro: 'Placement preparation, company by company, and a clear view of it for everyone around the student.',
  method: 'Plan · Train · Test · Track: the one route every feature sits on.',
  map: 'Find the chapters written for you.',
  students: 'From first year to the offer letter.',
  freshers: 'Graduated or job-hunting: your next test, round by round.',
  courses: 'A course for every branch. Most are free; every one ends in a certificate.',
  companies: 'Know every round before you walk into it.',
  practice: 'Practise in the real pattern, under real time.',
  proof: 'Certificates and proof anyone can check.',
  parents: 'See how your child is preparing, only with their invitation.',
  colleges: 'Your batch’s placement readiness in one screen.',
  teachers: 'Know who really did the work.',
  schools: 'Every child can build an AI agent, safely.',
  recruiters: 'Hire on tested skills.',
  community: 'Study together, keep a streak, earn coins.',
  trust: 'Built so you can check us.',
  quickstart: 'One card per reader. Cut, pin, share.',
  faq: 'Short answers, and the words we use.',
};
const BRANCH_LABEL: Record<string, string> = {
  year1: 'First year', cse: 'CSE', 'ai-ds': 'AI & Data', ece: 'ECE', eee: 'EEE', mech: 'Mechanical', civil: 'Civil', career: 'Career skills',
};
const BRANCH_ORDER = ['career', 'cse', 'ai-ds', 'year1', 'ece', 'eee', 'mech', 'civil'];
const NUMBER_WORD = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

const shown = (href: string) => `tieedu.in${href === '/' ? '' : href}`;
const chNo = (id: string) => A.chapters.find((c) => c.id === id)?.number;
const updated = new Date(`${A.asOf}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/* ------------------------------------------------------------------ small parts */
const Qr = ({ href, size = 78 }: { href: string; size?: number }) =>
  QRS[href] ? <span className="tb-qr" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: QRS[href] }} /> : null;

const FreeChip = () => <span className="tb-chip tb-free">Free</span>;
function StatusChip({ f }: { f: Feature }) {
  if (f.status === 'login') return <span className="tb-chip tb-login">{f.category === 'portals' ? 'Sign-in needed' : 'Free account'}</span>;
  if (f.status === 'thin') return <span className="tb-chip tb-thin">Early</span>;
  return null;
}
const catLabel = (id: string) => A.categories.find((c) => c.id === id)?.label || id;

function FeatureCard({ f }: { f: Feature }) {
  return (
    <div className="tb-feat">
      <div className="tb-feat-main">
        <div className="tb-chips">
          <span className={`tb-chip tb-cat tb-cat-${f.category}`}>{catLabel(f.category)}</span>
          {f.pricing.kind === 'free' && <FreeChip />}
          <StatusChip f={f} />
        </div>
        <h4>{f.name}</h4>
        <p className="tb-url">{shown(f.href)}</p>
        <p className="tb-what">{f.what}</p>
        {f.detail && <p className="tb-detail">{f.detail}</p>}
        <p className="tb-for">For: {f.for.map((a) => AUD_SHORT[a]).filter(Boolean).join(', ')}</p>
        <ol className="tb-steps">{f.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </div>
      <div className="tb-feat-side">
        <Qr href={f.href} />
        <span>Scan to open</span>
      </div>
    </div>
  );
}
const featureHeight = (f: Feature) =>
  64 + 26 + 18 + lines(f.what, 52) * 19 + (f.detail ? lines(f.detail, 60) * 16 + 8 : 0) + 18 + f.steps.reduce((n, s) => n + lines(s, 46) * 21, 0) + 14;

/* ------------------------------------------------------------------ chapter content */
function audHead(a: Audience): Item[] {
  const accent = ACCENT[AUD_CHAPTER[a.id]] || '#0D3A2F';
  const downloads = a.downloadIds.map((id) => A.downloads.find((d) => d.id === id)).filter((d): d is NonNullable<typeof d> => !!d && PUBLISHED_PDFS.has(d.href));
  const h = 54 + lines(a.title, 30) * 31 + lines(a.promise, 50) * 21 + 34 + a.firstSteps.reduce((n, s) => n + lines(s, 40) * 25, 0) + 16;
  const items: Item[] = [
    node(
      Math.max(h, 250),
      <div className="tb-aud" style={{ borderColor: accent }}>
        <div>
          <p className="tb-eyebrow" style={{ color: accent }}>For {AUD_SHORT[a.id].toLowerCase()}</p>
          <p className="tb-aud-title">{a.title}</p>
          <p className="tb-aud-promise">{a.promise}</p>
          <p className="tb-aud-h">Your first 3 steps</p>
          <ol className="tb-big-steps">{a.firstSteps.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
        <div className="tb-aud-qr">
          <Qr href={`/everything?for=${a.id}`} size={104} />
          <span>Your view on the website</span>
          <b>tieedu.in/everything?for={a.id}</b>
        </div>
      </div>
    ),
  ];
  const list = a.featureIds.map((id) => FEAT.get(id)).filter((f): f is Feature => !!f);
  const compact = list.length > 10;
  const table: Table = {
    key: `glance-${a.id}`,
    cols: compact ? (
      <colgroup><col style={{ width: '46%' }} /><col style={{ width: '42%' }} /><col style={{ width: '12%' }} /></colgroup>
    ) : (
      <colgroup><col style={{ width: '27%' }} /><col style={{ width: '42%' }} /><col style={{ width: '23%' }} /><col style={{ width: '8%' }} /></colgroup>
    ),
    head: <tr><th>Feature</th>{!compact && <th>What it does</th>}<th>Where</th><th>Ch</th></tr>,
  };
  items.push(node(h3h, <H3 eyebrow="Everything for you">{list.length} features, at a glance</H3>, true));
  for (const f of list) {
    const h = compact ? 30 : Math.max(lines(f.what, 30) * 16, lines(f.name, 15) * 16 + (f.pricing.kind === 'free' ? 18 : 0), lines(shown(f.href), 20) * 15) + 16;
    items.push({
      h,
      table,
      row: (
        <tr>
          <td><b>{f.name}</b>{f.pricing.kind === 'free' && <> <FreeChip /></>}</td>
          {!compact && <td>{f.what}</td>}
          <td className="tb-mono">{shown(f.href)}</td>
          <td className="tb-mono">{pad(chNo(f.chapter))}</td>
        </tr>
      ),
    });
  }
  if (downloads.length) {
    items.push(node(34, <p className="tb-small">Short guide for you: {downloads.map((d, i) => <React.Fragment key={d.id}>{i ? ' · ' : ''}<b>{d.title}</b> ({shown(d.href)})</React.Fragment>)}</p>));
  }
  return items;
}

const cardsFor = (chapterId: string, heading?: string): Item[] => {
  const list = A.features.filter((f) => f.chapter === chapterId);
  const out: Item[] = [];
  if (list.length && heading) out.push(node(h3h, <H3 eyebrow="In detail">{heading}</H3>, true));
  for (const f of list) out.push(node(featureHeight(f), <FeatureCard f={f} />));
  return out;
};
const audienceFor = (chapterId: string) => A.audiences.find((a) => AUD_CHAPTER[a.id] === chapterId);

const BODY: Record<string, () => Item[]> = {
  intro: () => [
    node(lines(intro.lead, 44) * 26 + 14, <p className="tb-lead">{intro.lead}</p>),
    ...intro.problem.map((p) => node(lines(p, 62) * 21 + 10, <p>{p}</p>)),
    node(h3h, <H3 eyebrow="Who it is for">{NUMBER_WORD[A.audiences.length - 1] || A.audiences.length} kinds of readers, one platform</H3>, true),
    node(
      Math.ceil(A.audiences.length / 2) * 112,
      <div className="tb-grid2">
        {A.audiences.map((a) => (
          <div key={a.id} className="tb-box" style={{ borderTopColor: ACCENT[AUD_CHAPTER[a.id]] }}>
            <h4>{a.label}</h4>
            <p>{a.promise}</p>
          </div>
        ))}
      </div>
    ),
    node(h3h, <H3 eyebrow="What we hold ourselves to">Four promises</H3>, true),
    node(
      320,
      <div className="tb-grid2">
        {intro.principles.map((p) => (
          <div key={p.title} className="tb-box tb-box-gold"><h4>{p.title}</h4><p>{p.text}</p></div>
        ))}
      </div>
    ),
  ],

  method: () => {
    const stage = (id: string, i: number) => (
      <div key={id} className={`tb-stage tb-stage-${id}`}>
        <span className="tb-stage-n">0{i + 1}</span>
        <h4>{catLabel(id)}</h4>
        <p>{method.stages[id]}</p>
        <ul>{A.features.filter((f) => f.category === id).map((f) => <li key={f.id}>{f.name}</li>)}</ul>
      </div>
    );
    const stageH = (ids: string[]) => Math.max(...ids.map((id) => 120 + A.features.filter((f) => f.category === id).length * 18));
    return [
      node(lines(method.lead, 44) * 26 + 14, <p className="tb-lead">{method.lead}</p>),
      node(stageH(['plan', 'train']) + 12, <div className="tb-grid2">{['plan', 'train'].map((id, i) => stage(id, i))}</div>),
      node(stageH(['test', 'track']) + 12, <div className="tb-grid2">{['test', 'track'].map((id, i) => stage(id, i + 2))}</div>),
      node(h3h, <H3 eyebrow="Around the route">Proof, safety, community and portals</H3>, true),
      node(
        Math.max(...['prove', 'placements', 'community', 'portals'].map((id) => 90 + A.features.filter((f) => f.category === id).length * 18)) * 2 + 16,
        <div className="tb-grid2">
          {['prove', 'placements', 'community', 'portals'].map((id) => (
            <div key={id} className="tb-box">
              <h4>{catLabel(id)}</h4>
              <p className="tb-small">{A.categories.find((c) => c.id === id)?.line}</p>
              <ul className="tb-list">{A.features.filter((f) => f.category === id).map((f) => <li key={f.id}>{f.name}</li>)}</ul>
            </div>
          ))}
        </div>
      ),
    ];
  },

  map: () => {
    const table: Table = {
      key: 'map',
      cols: <colgroup><col style={{ width: '30%' }} /><col style={{ width: '16%' }} /><col style={{ width: '22%' }} /><col style={{ width: '32%' }} /></colgroup>,
      head: <tr><th>If you are</th><th>Read</th><th>Also useful</th><th>Start at</th></tr>,
    };
    return [
      node(60, <p className="tb-lead">Start with your own chapter. It lists everything for you and points to the chapters with the details.</p>),
      ...A.audiences.map((a): Item => {
        const own = chNo(AUD_CHAPTER[a.id]);
        const also = [...new Set(a.featureIds.map((id) => FEAT.get(id)?.chapter).filter(Boolean).map((c) => chNo(c as string)))]
          .filter((n): n is number => !!n && n !== own)
          .sort((x, y) => x - y);
        return {
          h: 48,
          table,
          row: (
            <tr>
              <td><b>{a.label}</b></td>
              <td className="tb-mono">ch {pad(own)}</td>
              <td className="tb-mono tb-small">{also.map(pad).join(', ')}</td>
              <td className="tb-mono">{shown(a.portal.href)}</td>
            </tr>
          ),
        };
      }),
      node(120, <div className="tb-box tb-box-gold tb-mt"><h4>Want everything on one screen?</h4><p>Open <b>tieedu.in/everything</b>. Pick who you are and the page shows your features and your first three steps. It always matches this book.</p></div>),
    ];
  },

  students: () => {
    const a = audienceFor('students');
    return [
      ...(a ? audHead(a) : []),
      node(h3h, <H3 eyebrow="Your route">From first year to offer letter</H3>, true),
      ...A.journey.map((s, i) =>
        node(
          70 + s.doThis.length * 21 + 30,
          <div className="tb-journey">
            <span className="tb-journey-dot">{i + 1}</span>
            <div className="tb-box">
              <p className="tb-eyebrow">{s.label}</p>
              <h4>{s.goal}</h4>
              <ul className="tb-list">{s.doThis.map((d) => <li key={d}>{d}</li>)}</ul>
              <p className="tb-small">Uses: {s.featureIds.map((id) => FEAT.get(id)?.name).filter(Boolean).join(' · ')}</p>
            </div>
          </div>
        )
      ),
      ...cardsFor('students', 'Student features'),
    ];
  },

  freshers: () => {
    const a = audienceFor('freshers');
    return a ? audHead(a) : [];
  },

  courses: () => {
    const free = A.courses.filter((c) => c.priceInr === null).length;
    const table: Table = {
      key: 'courses',
      cols: <colgroup><col style={{ width: '58%' }} /><col style={{ width: '17%' }} /><col style={{ width: '9%' }} /><col style={{ width: '16%' }} /></colgroup>,
      head: <tr><th>Course</th><th>Level</th><th>Hours</th><th>Certificate</th></tr>,
    };
    const rows: Item[] = [];
    for (const b of BRANCH_ORDER) {
      const list = A.courses.filter((c) => c.branch === b).sort((x, y) => (x.priceInr === null ? 0 : 1) - (y.priceInr === null ? 0 : 1) || x.title.localeCompare(y.title));
      if (!list.length) continue;
      rows.push({ h: 30, table, row: <tr className="tb-tr-group"><td colSpan={4}><b>{BRANCH_LABEL[b]}</b> · {list.length} course{list.length === 1 ? '' : 's'}</td></tr> });
      for (const c of list) {
        rows.push({
          h: lines(c.title + (c.priceInr === null ? ' Free ' : ''), 44) * 16 + 14,
          table,
          row: (
            <tr>
              <td>{c.title}{c.priceInr === null && <> <FreeChip /></>}</td>
              <td className="tb-cap">{c.level}</td>
              <td className="tb-mono">{c.hours} h</td>
              <td className="tb-cap">{c.certificate}</td>
            </tr>
          ),
        });
      }
    }
    return [
      ...cardsFor('courses'),
      node(h3h + 26, <><H3 eyebrow="The catalogue">All {A.courses.length} courses, {free} free</H3><p className="tb-small">Open any course at tieedu.in/courses. Catalogue as of {updated}.</p></>, true),
      ...rows,
    ];
  },

  companies: () => {
    const full = A.companies.filter((c) => c.depth === 'full');
    const guides = A.companies.filter((c) => c.depth === 'guide');
    const table: Table = {
      key: 'hubs',
      cols: <colgroup><col style={{ width: '30%' }} /><col style={{ width: '34%' }} /><col style={{ width: '36%' }} /></colgroup>,
      head: <tr><th>Company</th><th>What the hub has</th><th>Where</th></tr>,
    };
    return [
      ...cardsFor('companies'),
      node(h3h, <H3 eyebrow="Full prep hubs">{full.length} companies with modules and tests</H3>, true),
      ...full.map((c): Item => ({
        h: Math.max(lines(c.prep || 'Guide', 24), lines(`tieedu.in/company/${c.slug}`, 24)) * 16 + 16,
        table,
        row: <tr><td><b>{c.name}</b></td><td>{c.prep || 'Guide'}</td><td className="tb-mono">tieedu.in/company/{c.slug}</td></tr>,
      })),
      node(h3h, <H3 eyebrow="Company guides">{guides.length} more companies: CTC, rounds, eligibility</H3>, true),
      node(lines(guides.map((c) => c.name).join(' · '), 62) * 22 + 10, <p>{guides.map((c) => c.name).join(' · ')}</p>),
    ];
  },

  colleges: () => {
    const a = audienceFor('colleges');
    return [
      ...(a ? audHead(a) : []),
      node(
        170,
        <div className="tb-box tb-box-gold tb-mt">
          <h4>Rules every college portal keeps</h4>
          <ul className="tb-list">
            <li>Nudges to students go out only after the TPO Head approves them.</li>
            <li>Report PDFs carry aggregates only, with no individual student data.</li>
            <li>Campus Track shows each person only their own scope: heads see every batch, trainers their own batch, students their own scores.</li>
          </ul>
        </div>
      ),
      ...cardsFor('colleges', 'College portals'),
    ];
  },

  trust: () => [
    ...cardsFor('trust'),
    node(h3h, <H3 eyebrow="Our rules">What you can hold us to</H3>, true),
    node(
      340,
      <div className="tb-grid2">
        <div className="tb-box"><h4>Clear refunds</h4><p>Anything paid is shown before you pay, and refunds follow the written policy at tieedu.in/refund-policy.</p></div>
        <div className="tb-box"><h4>Your data</h4><p>We never sell it. Optional cookies and marketing stay off until you say yes. Details: tieedu.in/privacy.</p></div>
        <div className="tb-box"><h4>Students stay anonymous</h4><p>Only verified recruiters can search, and contact details are shared only when the student accepts.</p></div>
        <div className="tb-box"><h4>Parents by invitation</h4><p>A parent sees progress only through a private link the student creates, and the student can switch it off at any time.</p></div>
      </div>
    ),
  ],

  quickstart: () => [
    node(50, <p className="tb-lead">Cut along the dashed line and hand each card to the right person, or pin it on a notice board.</p>),
    ...A.audiences.map((a) =>
      node(
        300,
        <div className="tb-qs" style={{ borderTopColor: ACCENT[AUD_CHAPTER[a.id]] }}>
          <span className="tb-scissors" aria-hidden>✂</span>
          <p className="tb-eyebrow">{a.label}</p>
          <p className="tb-qs-title">{a.title}</p>
          <ol className="tb-big-steps">{a.firstSteps.map((s) => <li key={s}>{s}</li>)}</ol>
          <div className="tb-qs-bottom">
            <Qr href={`/everything?for=${a.id}`} size={84} />
            <div>
              <p className="tb-small">Scan for your view of TiEEdu</p>
              <p className="tb-mono">tieedu.in/everything?for={a.id}</p>
              <p className="tb-small">Then: <b>{shown(a.portal.href)}</b></p>
            </div>
          </div>
        </div>
      )
    ),
  ],

  faq: () => [
    ...A.faq.map((q) => node(40 + lines(q.a, 64) * 20 + 14, <div className="tb-faq"><h4>{q.q}</h4><p>{q.a}</p></div>)),
    node(h3h, <H3 eyebrow="Glossary">Words used in this book</H3>, true),
    ...glossary.map(([k, v]) => node(Math.max(lines(v, 50), 1) * 19 + 10, <div className="tb-gloss"><b>{k}</b><span>{v}</span></div>)),
  ],
};
for (const id of ['parents', 'teachers', 'schools', 'recruiters']) {
  BODY[id] = () => {
    const a = audienceFor(id);
    return [...(a ? audHead(a) : []), ...cardsFor(id, 'How each one works')];
  };
}
for (const id of ['practice', 'proof', 'community']) BODY[id] = () => cardsFor(id);

/* ------------------------------------------------------------------ assemble */
const RING = (
  <svg viewBox="0 0 300 300" aria-hidden className="tb-ring">
    <g transform="rotate(-90 150 150)" fill="none" strokeWidth="18" strokeLinecap="round">
      {[0, 1, 2, 3].map((i) => {
        const r = 118;
        const c = 2 * Math.PI * r;
        const seg = c / 4 - 16;
        return <circle key={i} cx="150" cy="150" r={r} stroke={i === 0 ? '#E9CF86' : `rgba(233,207,134,${0.18 + i * 0.1})`} strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-(i * c) / 4 - 8} />;
      })}
    </g>
    <text x="150" y="150" textAnchor="middle" fill="#FFF8E6" fontFamily="Georgia, serif" fontSize="66">3T</text>
    <text x="150" y="180" textAnchor="middle" fill="#E9CF86" fontSize="12" fontWeight="700" letterSpacing="1">PLAN · TRAIN · TEST · TRACK</text>
  </svg>
);
const RUN = 'The TiEEdu Book 2026–27';

const cover = (
  <div key="cover" className="tb-pg tb-cover">
    <div className="tb-frame" />
    <div className="tb-cover-in">
      <div><span className="tb-wm">TiEEdu</span><span className="tb-tag">THE TIEEDU BOOK</span></div>
      <div className="tb-cover-ring">{RING}</div>
      <div>
        <h1 className="tb-cover-h">The TiEEdu Book <em>2026–27</em></h1>
        <p className="tb-cover-sub">Everything TiEEdu does, who each part is for, and exactly what to do next.</p>
        <div className="tb-cover-who">{A.audiences.map((a) => <span key={a.id}>{AUD_SHORT[a.id]}</span>)}</div>
        <p className="tb-cover-foot"><span>tieedu.in</span><span>Updated {updated}</span></p>
      </div>
    </div>
  </div>
);

const titlePage = (
  <Page key="title" n={3} run={RUN}>
    <div className="tb-title">
      <span className="tb-wm" style={{ fontSize: 30 }}>TiEEdu</span>
      <span className="tb-rule" />
      <h1>The TiEEdu Book<br /><em>2026–27</em></h1>
      <p className="tb-lead" style={{ textAlign: 'center', maxWidth: 400 }}>Everything TiEEdu does, who each part is for, and exactly what to do next.</p>
      <span className="tb-rule" />
      <div className="tb-box tb-box-gold tb-howto">
        <h4>How to read this book</h4>
        <ul className="tb-list">{intro.howToRead.map((s) => <li key={s}>{s}</li>)}</ul>
      </div>
      <p className="tb-title-tag">{A.brand.tagline}</p>
    </div>
  </Page>
);

const contentsPage = (startOf: Record<string, number>) => (
  <Page key="contents" n={4} run={RUN} head="Contents">
    <p className="tb-eyebrow">Inside</p>
    <h2 className="tb-h2">Contents</h2>
    <ol className="tb-toc">
      {A.chapters.map((c) => (
        <li key={c.id}>
          <b>{pad(c.number)}</b>
          <span>{c.title}</span>
          <i>{(startOf[c.id] ?? 0) + 1}</i>
        </li>
      ))}
    </ol>
  </Page>
);

const backCover = (
  <div key="back" className="tb-pg tb-cover">
    <div className="tb-frame" />
    <div className="tb-cover-in tb-back-in">
      <h2 className="tb-back-h">Everything TiEEdu, <em>always up to date.</em></h2>
      <div className="tb-back-qr">
        <Qr href="/everything" size={150} />
        <p>Scan to open tieedu.in/everything. Pick who you are and see your first three steps.</p>
      </div>
      <div className="tb-back-contact">
        <div><span>Email</span>{BOOK_CONTACT.email}</div>
        <div><span>Phone</span>{BOOK_CONTACT.phone}</div>
        <div><span>Website</span>{BOOK_CONTACT.site}</div>
        <div><span>Books and guides</span>{BOOK_CONTACT.booksUrl}</div>
      </div>
      <p className="tb-cover-foot"><span>{A.brand.tagline}</span><span>The TiEEdu Book 2026–27</span></p>
    </div>
  </div>
);

const CREAM = new Set(['intro', 'map', 'courses', 'proof', 'trust', 'faq']);

/** The whole book as one stream: each chapter opens on a new page with its opener band. */
const ITEMS: Item[] = A.chapters.flatMap((c) => [
  openerItem({ id: c.id, number: c.number, title: c.title, tone: CREAM.has(c.id) ? 'cream' : 'paper', line: OPENER_LINE[c.id], accent: ACCENT[c.id] }),
  ...(BODY[c.id] || (() => []))(),
]);
const FRONT = (startOf: Record<string, number>) => [cover, <EditionEndpaper key="end1" />, titlePage, contentsPage(startOf)];
const BACK = [<EditionEndpaper key="end2" />, backCover];
const FRONT_CONTENTS = [{ label: 'Contents', page: 3 }];

export default function TiEEduBook({ mode = 'book' }: { mode?: 'book' | 'print' }) {
  return (
    <EditionDocument
      title="The TiEEdu Book 2026–27"
      run={RUN}
      items={ITEMS}
      front={FRONT}
      back={BACK}
      frontContents={FRONT_CONTENTS}
      pdf={TIEEDU_BOOK_PDF}
      downloadName="TiEEdu-Book-2026-27.pdf"
      mode={mode}
    />
  );
}
