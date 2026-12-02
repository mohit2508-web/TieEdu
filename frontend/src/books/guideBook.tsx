import React from 'react';
import { EditionBack, EditionCover, EditionEndpaper } from '@/components/flipbook/EditionPages';
import { EditionDocument, Page, lines, node, pad, type Item, type Table } from '@/components/flipbook/EditionEngine';
import { atlas as sourceAtlas } from '@/lib/atlas/tieeduAtlas';
import { publicAtlas, stripFills } from '@/lib/atlas/validate';
import type { AudienceId, Feature } from '@/lib/atlas/types';
import { findBook, formatUpdated, groupOf, type BookEntry } from './registry';
import studentGuide from './generated/guides/student-guide.json';
import parentGuide from './generated/guides/parent-guide.json';
import recruiterGuide from './generated/guides/recruiter-guide.json';
import tpoHandbook from './generated/guides/tpo-handbook.json';

/**
 * The help guides as designed flipbooks (BOOKS_LIBRARY_PLAN.md, phase 4).
 *
 * Each guide keeps its own words: docs/helpbooks/<id>.html is turned into structured
 * blocks by scripts/build-guide-content.mjs. The book adds the TiEEdu Edition cover,
 * contents and back cover, and closes with "Everything for you", a list of the reader's
 * features drawn live from the atlas, so it never goes out of date. Sections flow one
 * after another (no forced page breaks), packed by the Edition engine.
 */

type Block =
  | { t: 'p'; html: string; cls?: string; hi?: boolean }
  | { t: 'h3' | 'h4'; html: string }
  | { t: 'ul' | 'ol'; items: string[]; steps?: boolean }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'tip' | 'note'; label?: string; html: string }
  | { t: 'two'; cols: { hi?: boolean; card?: boolean; blocks: Block[] }[] }
  | { t: 'card'; hi?: boolean; blocks: Block[] };
type GuideDoc = { id: string; title: string; subtitle: string; who: string; version: string; chapters: { number: number; title: string; blocks: Block[] }[] };

const A = stripFills(publicAtlas(sourceAtlas));
const FEAT = new Map(A.features.map((f) => [f.id, f]));
const shown = (href: string) => `tieedu.in${href === '/' ? '' : href}`;
const plain = (html: string) => html.replace(/<[^>]+>/g, '');
const Html = ({ as: Tag = 'div', html, className }: { as?: keyof JSX.IntrinsicElements; html: string; className?: string }) => (
  <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />
);

/** A block rendered as static markup (inside columns and cards). */
function StaticBlock({ b }: { b: Block }) {
  switch (b.t) {
    case 'p':
      return <Html as="p" html={b.html} className={b.cls === 'lead' ? 'tb-lead' : b.cls === 'small' ? 'tb-small' : undefined} />;
    case 'h3':
      return <Html as="h3" html={b.html} className="tb-gh3" />;
    case 'h4':
      return <Html as="h4" html={b.html} className="tb-gh4" />;
    case 'ul':
      return <ul className="tb-glist">{b.items.map((x, i) => <Html as="li" key={i} html={x} />)}</ul>;
    case 'ol':
      // numbered steps are a grid (number + text): keep each step's text in one cell
      return <ol className={b.steps ? 'tb-big-steps' : 'tb-glist tb-olist'}>{b.items.map((x, i) => (b.steps ? <li key={i}><Html as="span" html={x} /></li> : <Html as="li" key={i} html={x} />))}</ol>;
    case 'tip':
    case 'note':
      return (
        <div className={`tb-callout tb-${b.t}`}>
          {b.label && <Html as="b" html={b.label} className="tb-callout-label" />}
          <Html as="p" html={b.html} />
        </div>
      );
    case 'card':
      return <div className={`tb-box tb-gcard${b.hi ? ' tb-gcard-hi' : ''}`}>{b.blocks.map((x, i) => <StaticBlock key={i} b={x} />)}</div>;
    case 'two':
      return (
        <div className="tb-grid2">
          {b.cols.map((c, i) => (
            <div key={i} className={c.card ? 'tb-box tb-gcard' : c.hi ? 'tb-gcol tb-gcol-hi' : 'tb-gcol'}>
              {c.blocks.map((x, j) => <StaticBlock key={j} b={x} />)}
            </div>
          ))}
        </div>
      );
    default:
      return null;
  }
}

/** Rough height of a block, used only until the engine measures the real one. */
function estimate(b: Block): number {
  switch (b.t) {
    case 'p':
      return lines(plain(b.html), b.cls === 'lead' ? 52 : 64) * 21 + 10;
    case 'h3':
      return 40;
    case 'h4':
      return 26;
    case 'ul':
    case 'ol':
      return b.items.reduce((n, x) => n + lines(plain(x), 58) * 20 + 4, 0) + 10;
    case 'tip':
    case 'note':
      return lines(plain(b.html), 60) * 19 + 46;
    case 'card':
      return b.blocks.reduce((n, x) => n + estimate(x), 0) + 26;
    case 'two':
      return Math.max(...b.cols.map((c) => c.blocks.reduce((n, x) => n + estimate(x) * 1.9, 0))) + 30;
    default:
      return 40;
  }
}

function blockItems(b: Block, key: string): Item[] {
  if (b.t === 'table') {
    // column widths follow how much text each column holds
    const weight = b.head.map((h, i) => Math.max(plain(h).length, ...b.rows.map((row) => plain(row[i] || '').length)) + 8);
    const total = weight.reduce((n, w) => n + w, 0);
    const pct = weight.map((w) => Math.min(60, Math.max(16, (w / total) * 100)));
    const sum = pct.reduce((n, p) => n + p, 0);
    const cols = <colgroup>{pct.map((p, i) => <col key={i} style={{ width: `${((p / sum) * 100).toFixed(1)}%` }} />)}</colgroup>;
    const table: Table = { key, cols, head: <tr>{b.head.map((h, i) => <Html as="th" key={i} html={h} />)}</tr> };
    return b.rows.map((r) => ({
      h: Math.max(...r.map((c) => lines(plain(c), Math.max(12, Math.floor(70 / r.length)) * 1)) ) * 17 + 14,
      table,
      row: <tr>{r.map((c, i) => <Html as="td" key={i} html={c} />)}</tr>,
    }));
  }
  return [node(estimate(b), <StaticBlock b={b} />, b.t === 'h3' || b.t === 'h4')];
}

const sectionItem = (number: number, title: string, accent: string, id: string): Item => ({
  h: 64,
  keep: true,
  chapter: { id, number, title },
  node: (
    <div className="tb-sec" style={{ ['--acc' as string]: accent }}>
      <span className="tb-sec-n">{pad(number)}</span>
      <h2>{title}</h2>
    </div>
  ),
});

function everythingFor(audience: AudienceId, number: number, accent: string): Item[] {
  const a = A.audiences.find((x) => x.id === audience);
  if (!a) return [];
  const list = a.featureIds.map((id) => FEAT.get(id)).filter((f): f is Feature => !!f);
  const table: Table = {
    key: 'everything',
    cols: <colgroup><col style={{ width: '30%' }} /><col style={{ width: '44%' }} /><col style={{ width: '26%' }} /></colgroup>,
    head: <tr><th>Feature</th><th>What it does</th><th>Where</th></tr>,
  };
  return [
    sectionItem(number, 'Everything for you on TiEEdu', accent, 'everything'),
    node(48, <p className="tb-small">This list is drawn from TiEEdu’s live feature map, so it always matches the website. Scan tieedu.in/everything?for={audience} for your own view.</p>),
    ...list.map((f): Item => ({
      h: Math.max(lines(f.what, 34) * 16, lines(f.name, 18) * 16 + (f.pricing.kind === 'free' ? 18 : 0)) + 14,
      table,
      row: (
        <tr>
          <td><b>{f.name}</b>{f.pricing.kind === 'free' && <> <span className="tb-chip tb-free">Free</span></>}</td>
          <td>{f.what}</td>
          <td className="tb-mono">{shown(f.href)}</td>
        </tr>
      ),
    })),
  ];
}

function makeGuide(doc: GuideDoc, book: BookEntry, audience: AudienceId) {
  const accent = groupOf(book.group).accent;
  const run = book.title;
  const items: Item[] = [];
  doc.chapters.forEach((c, ci) => {
    items.push(sectionItem(c.number, c.title, accent, `ch${ci}`));
    c.blocks.forEach((b, bi) => items.push(...blockItems(b, `t${ci}-${bi}`)));
  });
  items.push(...everythingFor(audience, doc.chapters.length + 1, accent));

  const chapters = [...doc.chapters.map((c, i) => ({ id: `ch${i}`, number: c.number, title: c.title })), { id: 'everything', number: doc.chapters.length + 1, title: 'Everything for you on TiEEdu' }];
  const front = (startOf: Record<string, number>) => [
    <EditionCover key="cover" title={book.title} subtitle={book.subtitle} audience={book.audience} accent={accent} />,
    <EditionEndpaper key="end1" />,
    <Page key="contents" n={3} run={run} head="Contents">
      <p className="tb-eyebrow">Inside</p>
      <h2 className="tb-h2">Contents</h2>
      <ol className="tb-toc">
        {chapters.map((c) => (
          <li key={c.id}>
            <b>{pad(c.number)}</b>
            <span>{c.title}</span>
            <i>{(startOf[c.id] ?? 0) + 1}</i>
          </li>
        ))}
      </ol>
      <p className="tb-small tb-mt">{doc.version.replace(/^TiEEdu · /, 'Guide text: ')} The feature list in the last section is kept up to date automatically.</p>
    </Page>,
  ];
  const back = [<EditionEndpaper key="end2" />, <EditionBack key="back" title={book.title} updated={formatUpdated(book.updated)} edition={book.edition} />];
  const frontContents = [{ label: 'Contents', page: 2 }];

  return function GuideBook({ mode = 'book' }: { mode?: 'book' | 'print' }) {
    return (
      <>
        <EditionDocument title={book.title} run={run} items={items} front={front} back={back} frontContents={frontContents} pdf={book.pdf} downloadName={book.downloadName} mode={mode} />
        <style jsx global>{`
          .tb-sec{display:grid;grid-template-columns:40px 1fr;gap:12px;align-items:center;padding:10px 0 8px;border-bottom:2px solid var(--acc);margin-top:6px}
          .tb-sec-n{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:#0D3A2F;color:#E9CF86;font:italic 400 19px var(--bk-serif),Georgia,serif}
          .tb-sec h2{font:400 25px/1.15 var(--bk-serif),Georgia,serif;margin:0;color:#1F1B15}
          .tb-gh3{font:700 15px/1.25 var(--font-display,sans-serif);color:#0D3A2F;margin:6px 0 0}
          .tb-gh4{font:700 14px/1.25 var(--font-display,sans-serif);color:#0D3A2F;margin:0 0 6px}
          .tb-glist{margin:0;padding-left:18px;display:grid;gap:5px;font-size:13px;line-height:1.5;list-style:disc}
          .tb-olist{padding-left:20px;list-style:decimal}
          .tb-glist li::marker{color:#C9A24A}
          .tb-path{font-family:var(--font-mono,ui-monospace),monospace;font-size:11px;background:#F2E4BE;color:#6A4708;border-radius:5px;padding:0 4px}
          .tb-hi{color:#3D3528}
          .tb-gcol-hi{font-size:13px}
          .tb-callout{border-radius:12px;padding:10px 14px;border-left:4px solid #C9A24A;background:#FFF9EC}
          .tb-callout p{margin:0;font-size:12.5px;color:#3D3528}
          .tb-note{border-left-color:#2B7660;background:#EEF6F1}
          .tb-callout-label{display:block;font:700 10.5px/1.2 var(--font-display,sans-serif);letter-spacing:.08em;text-transform:uppercase;color:#8A661C;margin-bottom:3px}
          .tb-note .tb-callout-label{color:#2B7660}
          .tb-gcard p{font-size:12.5px;color:#3D3528}
          .tb-gcard-hi p{font-style:italic}
          .tb-big-steps li .tb-hi{display:block}
        `}</style>
      </>
    );
  };
}

const bookOf = (slug: string) => {
  const b = findBook(slug);
  if (!b) throw new Error(`no book ${slug} in the registry`);
  return b;
};

export const StudentGuide = makeGuide(studentGuide as GuideDoc, bookOf('student-guide'), 'student');
export const ParentGuide = makeGuide(parentGuide as GuideDoc, bookOf('parent-guide'), 'parent');
export const RecruiterGuide = makeGuide(recruiterGuide as GuideDoc, bookOf('recruiter-guide'), 'recruiter');
export const TpoHandbook = makeGuide(tpoHandbook as GuideDoc, bookOf('tpo-handbook'), 'college');
