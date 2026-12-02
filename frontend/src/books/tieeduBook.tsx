import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FlipBook, { type FlipBookContentsItem } from '@/components/flipbook/FlipBook';
import { EditionEndpaper, EditionStyles } from '@/components/flipbook/EditionPages';
import { serif } from '@/lib/agentlab/fonts';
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
 * story, method and glossary from bookContent.ts. Pages are 560 x 792 (A4); content is
 * packed onto pages by estimated height and checked by the browser test for overflow.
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
const pad = (n: number | undefined) => String(n ?? 0).padStart(2, '0');
const chNo = (id: string) => A.chapters.find((c) => c.id === id)?.number;
/** Rough line count for a text at a given number of characters per line. */
const lines = (text: string | undefined, cpl: number) => (text ? Math.max(1, Math.ceil(text.length / cpl)) : 0);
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

/* ------------------------------------------------------------------ layout items */
type Table = { key: string; head: React.ReactNode; cols?: React.ReactNode };
type Item = { h: number; node?: React.ReactNode; row?: React.ReactNode; table?: Table; keep?: boolean };
const node = (h: number, n: React.ReactNode, keep = false): Item => ({ h, node: n, keep });
const TABLE_HEAD = 36;

/** Packs items onto pages: first page has room for the chapter opener. */
function paginate(items: Item[], firstCap: number, cap: number): Item[][] {
  const pages: Item[][] = [[]];
  let room = firstCap;
  let lastTable: string | null = null;
  const cost = (it: Item, tableOnPage: string | null) => it.h + (it.table && it.table.key !== tableOnPage ? TABLE_HEAD : 0);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    let need = cost(it, lastTable);
    if (it.keep && items[i + 1]) need += cost(items[i + 1], it.table ? it.table.key : null);
    if (need > room && pages[pages.length - 1].length) {
      pages.push([]);
      room = cap;
      lastTable = null;
    }
    const c = cost(it, lastTable);
    pages[pages.length - 1].push(it);
    room -= c;
    lastTable = it.table ? it.table.key : null;
  }
  return pages;
}

/** Renders a page's items, joining consecutive rows of one table into a <table>. */
function renderItems(items: Item[]) {
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < items.length) {
    const it = items[i];
    if (it.table) {
      const key = it.table.key;
      const rows: React.ReactNode[] = [];
      const t = it.table;
      while (i < items.length && items[i].table?.key === key) {
        rows.push(<React.Fragment key={i}>{items[i].row}</React.Fragment>);
        i++;
      }
      out.push(
        <table key={`t${i}`} className="tb-table">
          {t.cols}
          <thead>{t.head}</thead>
          <tbody>{rows}</tbody>
        </table>
      );
    } else {
      out.push(<React.Fragment key={i}>{it.node}</React.Fragment>);
      i++;
    }
  }
  return out;
}

const H3 = ({ eyebrow, children }: { eyebrow: string; children: React.ReactNode }) => (
  <h3 className="tb-h3"><span className="tb-eyebrow">{eyebrow}</span>{children}</h3>
);
const h3h = 58;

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
/**
 * Pagination. On first render the pages are packed by estimated heights (so the book
 * renders on the server too); in the browser every block is then measured for real,
 * after the fonts load, and the book is packed again by measured height, so pages fill
 * properly and nothing runs past a page. The print view (and so the PDF) uses the same
 * measured layout; `data-ready` on the root tells scripts when it is final.
 */
const BODY_H = 702; // 792 page − 46 top − 44 bottom padding
const SAFETY = 10;
const GAP = 10; // .tb-body gap
const ESTIMATE = { cap: 676, firstCap: 520 };

type Measured = { items: Record<string, number[]>; openers: Record<string, number>; heads: Record<string, number> };
type ChapterItems = { id: string; title: string; number: number; items: Item[] };

const chapterItems = (): ChapterItems[] => A.chapters.map((c) => ({ id: c.id, title: c.title, number: c.number, items: (BODY[c.id] || (() => []))() }));

/** Packs by measured heights: rows of a table pay for the table head when the table starts on a page. */
function paginateMeasured(items: Item[], heights: number[], heads: Record<string, number>, firstCap: number, cap: number): Item[][] {
  const pages: Item[][] = [[]];
  let room = firstCap;
  let lastTable: string | null = null;
  const cost = (i: number, tableOnPage: string | null) => {
    const it = items[i];
    return heights[i] + (it.table && it.table.key !== tableOnPage ? (heads[it.table.key] || TABLE_HEAD) + GAP : 0);
  };
  for (let i = 0; i < items.length; i++) {
    let need = cost(i, lastTable);
    if (items[i].keep && i + 1 < items.length) need += cost(i + 1, items[i].table ? items[i].table!.key : null);
    if (need > room && pages[pages.length - 1].length) {
      pages.push([]);
      room = cap;
      lastTable = null;
    }
    room -= cost(i, lastTable);
    pages[pages.length - 1].push(items[i]);
    lastTable = items[i].table ? items[i].table!.key : null;
  }
  return pages;
}

function Page({ n, head, children, tone = 'paper' }: { n: number; head?: string; children: React.ReactNode; tone?: 'paper' | 'cream' }) {
  return (
    <div className={`tb-pg tb-${tone}`}>
      <div className="tb-run"><span>The TiEEdu Book 2026–27</span><span>{head}</span></div>
      <div className="tb-body">{children}</div>
      <div className="tb-folio">{n}</div>
    </div>
  );
}

function Opener({ id }: { id: string }) {
  const c = A.chapters.find((x) => x.id === id)!;
  return (
    <div className="tb-opener" style={{ ['--acc' as string]: ACCENT[id] || '#C9A24A' }}>
      <span className="tb-opener-n">Chapter {pad(c.number)}</span>
      <h2>{c.title}</h2>
      <p className="tb-opener-line">{OPENER_LINE[id] || ''}</p>
    </div>
  );
}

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
  <Page key="title" n={3}>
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

const FRONT = 4; // cover, endpaper, title page, contents
const CREAM = new Set(['intro', 'map', 'courses', 'proof', 'trust', 'faq']);

/** Builds every page: from estimates (no measure yet) or from measured heights. */
function buildBook(measured: Measured | null) {
  const specs: { chapter: string; head: string; opener: boolean; items: Item[] }[] = [];
  for (const c of chapterItems()) {
    const pagesOf = measured
      ? paginateMeasured(c.items, measured.items[c.id], measured.heads, BODY_H - SAFETY - (measured.openers[c.id] || 150), BODY_H - SAFETY)
      : paginate(c.items, ESTIMATE.firstCap, ESTIMATE.cap);
    pagesOf.forEach((p, i) => specs.push({ chapter: c.id, head: `${pad(c.number)} ${c.title}`, opener: i === 0, items: p }));
  }
  const startOf: Record<string, number> = {};
  specs.forEach((s, i) => {
    if (s.opener && startOf[s.chapter] === undefined) startOf[s.chapter] = FRONT + i;
  });
  const contentsPage = (
    <Page key="contents" n={4} head="Contents">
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
  const chapterPages = specs.map((s, i) => (
    <Page key={`c${i}`} n={FRONT + i + 1} head={s.head} tone={CREAM.has(s.chapter) ? 'cream' : 'paper'}>
      {s.opener && <Opener id={s.chapter} />}
      {renderItems(s.items)}
    </Page>
  ));
  const body: React.ReactNode[] = [cover, <EditionEndpaper key="end1" />, titlePage, contentsPage, ...chapterPages];
  // a book has an even number of pages: a notes page fills the gap before the endpaper and back cover
  if ((body.length + 2) % 2 === 1) {
    body.push(
      <Page key="notes" n={body.length + 1} head="Notes">
        <h2 className="tb-h2">Notes</h2>
        <div className="tb-notes">{Array.from({ length: 22 }, (_, i) => <span key={i} />)}</div>
      </Page>
    );
  }
  const pages: React.ReactNode[] = [...body, <EditionEndpaper key="end2" />, backCover];
  const contents: FlipBookContentsItem[] = [
    { label: 'Cover', page: 0 },
    { label: 'Contents', page: 3 },
    ...A.chapters.filter((c) => startOf[c.id] !== undefined).map((c) => ({ label: `${pad(c.number)} ${c.title}`, page: startOf[c.id] })),
    { label: 'Back cover', page: pages.length - 1 },
  ];
  return { pages, contents };
}

/** Renders every block off screen at page width and reports real heights. */
function Measurer({ onDone }: { onDone: (m: Measured) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const chapters = useMemo(chapterItems, []);
  useEffect(() => {
    let live = true;
    const run = () => {
      const root = ref.current;
      if (!root || !live) return;
      const m: Measured = { items: {}, openers: {}, heads: {} };
      root.querySelectorAll<HTMLElement>('[data-ch]').forEach((page) => {
        const id = page.dataset.ch!;
        const opener = page.querySelector<HTMLElement>('[data-opener]');
        m.openers[id] = (opener?.offsetHeight || 140) + GAP;
        const hs: number[] = [];
        page.querySelectorAll<HTMLElement>('[data-i]').forEach((el) => {
          if (el.tagName === 'TABLE') {
            const head = el.querySelector('thead') as HTMLElement | null;
            const tbody = el.querySelector('tbody') as HTMLElement | null;
            if (head && el.dataset.t && !m.heads[el.dataset.t]) m.heads[el.dataset.t] = head.offsetHeight;
            hs[Number(el.dataset.i)] = tbody ? tbody.offsetHeight : 30;
          } else {
            hs[Number(el.dataset.i)] = el.offsetHeight + GAP;
          }
        });
        m.items[id] = hs;
      });
      onDone(m);
    };
    const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
    if (fonts?.ready) fonts.ready.then(() => requestAnimationFrame(run));
    else requestAnimationFrame(run);
    return () => {
      live = false;
    };
  }, [onDone]);
  return (
    <div ref={ref} className="tb-measure" aria-hidden>
      {chapters.map((c) => (
        <div key={c.id} data-ch={c.id} className="tb-pg tb-measure-page">
          <div className="tb-measure-body">
            <div data-opener="1" className="tb-measure-item"><Opener id={c.id} /></div>
            {c.items.map((it, i) =>
              it.table ? (
                <table key={i} data-i={i} data-t={it.table.key} className="tb-table">
                  {it.table.cols}
                  <thead>{it.table.head}</thead>
                  <tbody>{it.row}</tbody>
                </table>
              ) : (
                <div key={i} data-i={i} className="tb-measure-item">{it.node}</div>
              )
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TiEEduBook({ mode = 'book' }: { mode?: 'book' | 'print' }) {
  const [measured, setMeasured] = useState<Measured | null>(null);
  const onDone = useCallback((m: Measured) => setMeasured(m), []);
  const { pages, contents } = useMemo(() => buildBook(measured), [measured]);
  return (
    <div className={serif.variable} style={{ ['--bk-serif' as string]: serif.style.fontFamily }} data-ready={measured ? '1' : undefined} data-pages={pages.length}>
      {!measured && <Measurer onDone={onDone} />}
      {mode === 'print' ? (
        <div className="tb-print">{pages.map((p, i) => <div key={i} className="tb-sheet">{p}</div>)}</div>
      ) : (
        <FlipBook title="The TiEEdu Book 2026–27" pages={pages} contents={contents} downloadHref={TIEEDU_BOOK_PDF} downloadName="TiEEdu-Book-2026-27.pdf" />
      )}
      <EditionStyles />
      <style jsx global>{`
        @page{size:560px 792px;margin:0}
        .tb-print{display:grid;justify-content:center;gap:24px;padding:24px 0;background:#3A2A1C;min-height:100vh}
        .tb-sheet{width:560px;height:792px;overflow:hidden;break-after:page;box-shadow:0 20px 40px -20px rgba(0,0,0,.6)}
        .tb-sheet:last-child{break-after:auto}
        .tb-print *{animation:none!important}
        body:has(.tb-print) .consent-bar{display:none!important}
        @media print{.consent-bar{display:none!important}html,body{margin:0;background:none}.tb-print{display:block;padding:0;background:none}.tb-sheet{box-shadow:none}}

        .tb-pg{position:relative;width:100%;height:100%;box-sizing:border-box;padding:46px 40px 44px;background:#FBF7EF;color:#1F1B15;font-family:var(--font-body,system-ui),sans-serif;font-size:13px;line-height:1.5;overflow:hidden}
        .tb-pg *{box-sizing:border-box}
        .tb-pg p{margin:0 0 8px}
        .tb-pg :where(p:not([class])){font-size:13.5px;line-height:1.55;color:#2E271E}
        .tb-measure{position:absolute;left:-20000px;top:0;width:560px;visibility:hidden;pointer-events:none}
        .tb-measure-page{width:560px!important;height:auto!important;overflow:visible!important}
        .tb-measure-body{display:flex;flex-direction:column}
        .tb-measure-item{display:flow-root}
        .tb-howto{text-align:left;max-width:420px;margin:0 auto 18px}
        .tb-cream{background:#F4ECDC}
        .tb-body{display:flex;flex-direction:column;gap:10px;height:100%}
        .tb-run{position:absolute;top:18px;left:40px;right:40px;display:flex;justify-content:space-between;font-size:9.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#9C8F78}
        .tb-folio{position:absolute;bottom:16px;left:0;right:0;text-align:center;font:italic 13px var(--bk-serif),Georgia,serif;color:#9C8F78}
        .tb-wm{font-family:var(--font-display,sans-serif);font-weight:800;color:#F84109;letter-spacing:-.02em;font-size:22px}
        .tb-tag{display:inline-block;margin-left:10px;background:linear-gradient(100deg,#A67B2C,#EBD08A 30%,#B98B35 55%,#F3DF9F 75%,#A97E2E);color:#2A1E05;font:800 9.5px/1 var(--font-display,sans-serif);padding:6px 8px;border-radius:6px;vertical-align:4px;letter-spacing:.06em}
        .tb-eyebrow{display:block;font:700 10.5px/1.2 var(--font-display,sans-serif);letter-spacing:.08em;text-transform:uppercase;color:#8A661C;margin:0 0 4px}
        .tb-h2{font:400 38px/1.05 var(--bk-serif),Georgia,serif;margin:0 0 12px}
        .tb-h3{font:600 17px/1.25 var(--font-display,sans-serif);margin:8px 0 2px;color:#0D3A2F}
        .tb-lead{font-size:15px;line-height:1.55;color:#3D3528}
        .tb-small{font-size:11.5px;color:#62594A}
        .tb-mono{font-family:var(--font-mono,ui-monospace),monospace;font-size:10.5px;color:#0D3A2F;word-break:break-word}
        .tb-cap{text-transform:capitalize}
        .tb-mt{margin-top:6px}
        .tb-rule{display:block;width:80px;height:2px;margin:22px auto;background:linear-gradient(100deg,#A67B2C,#EBD08A 30%,#B98B35 55%,#F3DF9F 75%,#A97E2E)}
        .tb-chip{display:inline-flex;align-items:center;font-size:10px;font-weight:700;border-radius:99px;padding:2px 8px;white-space:nowrap;vertical-align:1px}
        .tb-free{background:#DCEDE5;color:#2B7660}
        .tb-login{background:#F2E4BE;color:#8A661C}
        .tb-thin{background:#EDE6F2;color:#6B2D5E}
        .tb-cat{background:#EFE7D6;color:#5A4E3C}
        .tb-cat-plan{background:#F6E3BC;color:#6A4708}.tb-cat-train{background:#CFE8DE;color:#174D3E}.tb-cat-test{background:#F3D3C8;color:#6E2414}.tb-cat-track{background:#EAD7E5;color:#5A2350}
        .tb-cat-prove{background:#F2E4BE;color:#6A4708}.tb-cat-placements{background:#F3D3C8;color:#6E2414}.tb-cat-community{background:#CFE8DE;color:#174D3E}.tb-cat-portals{background:#DDE2DA;color:#0D3A2F}
        .tb-qr{display:inline-block}
        .tb-qr svg{width:100%;height:100%;display:block}
        /* opener */
        .tb-opener{position:relative;border-radius:16px;padding:20px 22px;background:radial-gradient(120% 140% at 85% 10%,#165845,#0D3A2F 60%);color:#fff;margin-bottom:6px;overflow:hidden}
        .tb-opener::after{content:"";position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--acc)}
        .tb-opener-n{display:block;font:700 10.5px/1 var(--font-display,sans-serif);letter-spacing:.14em;text-transform:uppercase;color:#E9CF86}
        .tb-opener h2{font:400 34px/1.05 var(--bk-serif),Georgia,serif;color:#FFF8E6;margin:8px 0 6px}
        .tb-opener .tb-opener-line{margin:0;color:#CFE0D6;font-size:13px}
        /* boxes */
        .tb-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .tb-box{background:#FFFDF8;border:1px solid #E5D9C3;border-top:3px solid #E5D9C3;border-radius:12px;padding:11px 13px}
        .tb-box-gold{border-top-color:#C9A24A;background:#FFF9EC}
        .tb-box h4,.tb-feat h4,.tb-faq h4{font:700 14px/1.25 var(--font-display,sans-serif);margin:0 0 4px;color:#0D3A2F}
        .tb-box p{font-size:12px;color:#4A4236;margin:0}
        .tb-list{margin:4px 0 0;padding-left:16px;font-size:12px;display:grid;gap:2px}
        /* audience */
        .tb-aud{display:grid;grid-template-columns:1fr 132px;gap:14px;border-left:4px solid;padding:4px 0 4px 14px}
        .tb-aud-title{font:400 26px/1.1 var(--bk-serif),Georgia,serif;margin:0 0 6px}
        .tb-aud-promise{font-size:13.5px;color:#3D3528}
        .tb-aud-h{font:700 13px/1 var(--font-display,sans-serif);margin:6px 0 6px!important;color:#0D3A2F}
        .tb-big-steps{margin:0;padding:0;list-style:none;counter-reset:s;display:grid;gap:6px}
        .tb-big-steps li{counter-increment:s;display:grid;grid-template-columns:24px 1fr;gap:8px;align-items:start;font-size:13px}
        .tb-big-steps li::before{content:counter(s);display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#C9A24A;color:#20160A;font:800 11px var(--font-display,sans-serif)}
        .tb-aud-qr{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;background:#FFFDF8;border:1px solid #E5D9C3;border-radius:12px;padding:12px 8px;align-self:start}
        .tb-aud-qr span{font-size:10px;color:#62594A}
        .tb-aud-qr b{font-family:var(--font-mono,ui-monospace),monospace;font-size:8.5px;color:#0D3A2F;word-break:break-all;font-weight:600}
        /* tables */
        .tb-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11.5px;background:#FFFDF8;border:1px solid #E5D9C3;border-radius:10px;overflow:hidden}
        .tb-table th{background:#0D3A2F;color:#F6EFDD;text-align:left;font:700 10.5px/1.2 var(--font-display,sans-serif);padding:8px 8px}
        .tb-table td{padding:6px 8px;border-bottom:1px solid #EFE6D4;vertical-align:top;line-height:1.35}
        .tb-table tr:last-child td{border-bottom:0}
        .tb-tr-group td{background:#F4ECDC;font-size:11px;color:#5A4E3C}
        /* feature card */
        .tb-feat{display:grid;grid-template-columns:1fr 92px;gap:12px;background:#FFFDF8;border:1px solid #E5D9C3;border-radius:14px;padding:12px 14px}
        .tb-chips{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px}
        .tb-feat h4{font-size:16px}
        .tb-url{font-family:var(--font-mono,ui-monospace),monospace;font-size:10.5px;color:#2B7660;margin:0 0 4px!important}
        .tb-what{font-size:13px;color:#1F1B15}
        .tb-detail{font-size:11.5px;color:#62594A}
        .tb-for{font-size:11px;color:#7A705F;margin:0 0 4px!important}
        .tb-steps{margin:0;padding:0;list-style:none;counter-reset:s;display:grid;gap:3px}
        .tb-steps li{counter-increment:s;display:grid;grid-template-columns:20px 1fr;gap:6px;font-size:12px;align-items:start}
        .tb-steps li::before{content:counter(s);display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#F2E4BE;color:#6A4708;font:800 10px var(--font-display,sans-serif)}
        .tb-feat-side{display:flex;flex-direction:column;align-items:center;gap:4px;padding-top:4px}
        .tb-feat-side span{font-size:9.5px;color:#7A705F}
        /* method */
        .tb-stage{background:#FFFDF8;border:1px solid #E5D9C3;border-radius:12px;padding:12px 13px;position:relative}
        .tb-stage-n{font:italic 400 28px/1 var(--bk-serif),Georgia,serif;color:#C9A24A}
        .tb-stage h4{font:700 16px/1.2 var(--font-display,sans-serif);margin:4px 0}
        .tb-stage p{font-size:12px;color:#4A4236}
        .tb-stage ul{margin:6px 0 0;padding:6px 0 0 16px;border-top:1px solid #EFE6D4;font-size:11.5px;display:grid;gap:1px}
        .tb-stage-plan h4{color:#8A5A08}.tb-stage-train h4{color:#2B7660}.tb-stage-test h4{color:#A5452D}.tb-stage-track h4{color:#6B2D5E}
        /* journey */
        .tb-journey{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:start}
        .tb-journey-dot{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#0D3A2F;color:#E9CF86;font:italic 400 17px var(--bk-serif),Georgia,serif}
        /* contents */
        .tb-toc{list-style:none;margin:0;padding:0}
        .tb-toc li{display:grid;grid-template-columns:30px 1fr auto;gap:10px;align-items:baseline;padding:3.5px 0;border-bottom:1px solid #E5D9C3;font-size:13px;font-weight:600}
        .tb-toc b{font:italic 400 16px var(--bk-serif),Georgia,serif;color:#8A661C}
        .tb-toc i{font-style:normal;color:#7A705F;font-weight:600}
        /* title */
        .tb-title{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
        .tb-title h1{font:400 54px/1.02 var(--bk-serif),Georgia,serif;margin:0 0 18px}
        .tb-title h1 em{color:#8A661C}
        .tb-title-tag{font:italic 400 16px var(--bk-serif),Georgia,serif;color:#8A661C}
        /* quick-start */
        .tb-qs{position:relative;border:1.5px dashed #C9B48A;border-top:5px solid;border-radius:14px;padding:16px 18px;background:#FFFDF8}
        .tb-scissors{position:absolute;top:-14px;left:16px;background:#FBF7EF;padding:0 4px;color:#8A661C;font-size:14px}
        .tb-qs-title{font:400 24px/1.1 var(--bk-serif),Georgia,serif;margin:0 0 10px}
        .tb-qs-bottom{display:grid;grid-template-columns:84px 1fr;gap:12px;align-items:center;margin-top:12px}
        /* faq + glossary */
        .tb-faq{border-bottom:1px solid #E5D9C3;padding-bottom:8px}
        .tb-faq p{font-size:12.5px;color:#3D3528;margin:0}
        .tb-gloss{display:grid;grid-template-columns:112px 1fr;gap:10px;font-size:11.5px;line-height:1.4;padding:1px 0 3px;border-bottom:1px solid #EFE6D4}
        .tb-gloss b{color:#0D3A2F}
        /* notes */
        .tb-notes{display:grid;gap:22px;margin-top:8px}
        .tb-notes span{display:block;border-bottom:1px solid #E5D9C3;height:4px}
        /* covers */
        .tb-cover{background:radial-gradient(120% 90% at 70% 30%,#165845,#0D3A2F 55%,#082920);color:#fff;padding:0}
        .tb-frame{position:absolute;inset:16px;border:1.5px solid rgba(233,207,134,.6);border-radius:8px;box-shadow:inset 0 0 0 6px #0D3A2F,inset 0 0 0 7px rgba(233,207,134,.3)}
        .tb-cover-in{position:absolute;inset:46px 42px 40px;display:flex;flex-direction:column;justify-content:space-between}
        .tb-cover-ring{display:grid;place-items:center}
        .tb-ring{width:250px;height:250px}
        .tb-cover-h{font:400 52px/1.02 var(--bk-serif),Georgia,serif;color:#FFF8E6;margin:0}
        .tb-cover-h em{color:#E9CF86}
        .tb-cover-sub{color:#D5E6DC;font-size:14.5px;margin:12px 0 14px!important;max-width:400px}
        .tb-cover-who{display:flex;flex-wrap:wrap;gap:6px}
        .tb-cover-who span{border:1px solid rgba(233,207,134,.45);border-radius:99px;padding:3px 10px;font-size:10.5px;color:#F6EFDD}
        .tb-cover-foot{display:flex;justify-content:space-between;margin:16px 0 0!important;padding-top:10px;border-top:1px solid rgba(233,207,134,.3);font-size:10.5px;color:#B9CFC4;letter-spacing:.04em}
        .tb-back-in{justify-content:flex-start;gap:26px}
        .tb-back-h{font:400 40px/1.05 var(--bk-serif),Georgia,serif;color:#FFF8E6;margin:0}
        .tb-back-h em{color:#E9CF86}
        .tb-back-qr{display:grid;grid-template-columns:170px 1fr;gap:18px;align-items:center}
        .tb-back-qr .tb-qr{background:#FBF7EF;padding:10px;border-radius:14px;box-sizing:content-box}
        .tb-back-qr p{color:#D5E6DC;font-size:13.5px;margin:0}
        .tb-back-contact{display:grid;grid-template-columns:1fr 1fr;gap:12px 18px;margin-top:auto}
        .tb-back-contact div{font-size:13.5px;color:#FFF8E6}
        .tb-back-contact span{display:block;font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#E9CF86;margin-bottom:2px}
      `}</style>
    </div>
  );
}
