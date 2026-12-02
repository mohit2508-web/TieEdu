import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FlipBook, { type FlipBookContentsItem } from './FlipBook';
import { EditionStyles } from './EditionPages';
import { serif } from '@/lib/agentlab/fonts';

/**
 * TiEEdu Edition engine (BOOKS_LIBRARY_PLAN.md §4): turns a flat list of content items
 * into finished A4-shaped pages for the flipbook and for print/PDF.
 *
 * A book is: front pages (cover, endpaper, title, contents…), a stream of items, and
 * back pages. Items are blocks (a heading, a card, a paragraph) or table rows. A chapter
 * starts with an opener item that carries a chapter mark (and `breakBefore` when the
 * chapter must start on a new page). The engine packs items onto pages — first by
 * estimated height so the book renders on the server, then, in the browser, by heights
 * measured after the fonts load — so pages fill properly and nothing overflows. The root
 * gets `data-ready="1"` and `data-pages` once the measured layout is final.
 */

export type Table = { key: string; head: React.ReactNode; cols?: React.ReactNode };
export type ChapterMark = { id: string; number: number; title: string; tone?: 'paper' | 'cream' };
export type Item = {
  /** Estimated height in px (used until real heights are measured). */
  h: number;
  node?: React.ReactNode;
  row?: React.ReactNode;
  table?: Table;
  /** Keep on the same page as the next item. */
  keep?: boolean;
  /** Start a new page before this item. */
  breakBefore?: boolean;
  /** This item opens a chapter (shown in the running head and the contents). */
  chapter?: ChapterMark;
};

export const node = (h: number, n: React.ReactNode, keep = false): Item => ({ h, node: n, keep });
/** Rough line count for a text at a given number of characters per line. */
export const lines = (text: string | undefined, cpl: number) => (text ? Math.max(1, Math.ceil(text.length / cpl)) : 0);
export const pad = (n: number | undefined) => String(n ?? 0).padStart(2, '0');
export const H3 = ({ eyebrow, children }: { eyebrow: string; children: React.ReactNode }) => (
  <h3 className="tb-h3"><span className="tb-eyebrow">{eyebrow}</span>{children}</h3>
);
export const h3h = 58;

export function Opener({ number, title, line, accent }: { number: number; title: string; line?: string; accent?: string }) {
  return (
    <div className="tb-opener" style={{ ['--acc' as string]: accent || '#C9A24A' }}>
      <span className="tb-opener-n">Chapter {pad(number)}</span>
      <h2>{title}</h2>
      {line && <p className="tb-opener-line">{line}</p>}
    </div>
  );
}
/** A chapter opener as an item: a full band that starts a page (book) or a section in the flow (guide). */
export const openerItem = (c: ChapterMark & { line?: string; accent?: string }, breakBefore = true): Item => ({
  h: 150,
  keep: true,
  breakBefore,
  chapter: { id: c.id, number: c.number, title: c.title, tone: c.tone },
  node: <Opener number={c.number} title={c.title} line={c.line} accent={c.accent} />,
});

export function Page({ n, head, run, children, tone = 'paper' }: { n: number; head?: string; run: string; children: React.ReactNode; tone?: 'paper' | 'cream' }) {
  return (
    <div className={`tb-pg tb-${tone}`}>
      <div className="tb-run"><span>{run}</span><span>{head}</span></div>
      <div className="tb-body">{children}</div>
      <div className="tb-folio">{n}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ packing */
const TABLE_HEAD = 36;
const BODY_H = 702; // 792 page − 46 top − 44 bottom padding
const SAFETY = 10;
const GAP = 10; // .tb-body gap
const ESTIMATE_CAP = 650;

type Measured = { heights: number[]; heads: Record<string, number> };

/** Packs items onto pages, by measured heights when known, else by estimates. */
function paginate(items: Item[], measured: Measured | null): Item[][] {
  const cap = measured ? BODY_H - SAFETY : ESTIMATE_CAP;
  const height = (i: number) => (measured ? measured.heights[i] ?? items[i].h : items[i].h);
  const head = (key: string) => (measured ? (measured.heads[key] || TABLE_HEAD) + GAP : TABLE_HEAD);
  const pages: Item[][] = [[]];
  let room = cap;
  let lastTable: string | null = null;
  const cost = (i: number, tableOnPage: string | null) => height(i) + (items[i].table && items[i].table!.key !== tableOnPage ? head(items[i].table!.key) : 0);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const here = pages[pages.length - 1];
    if (it.breakBefore && here.length) {
      pages.push([]);
      room = cap;
      lastTable = null;
    }
    let need = cost(i, lastTable);
    if (it.keep && i + 1 < items.length && !items[i + 1].breakBefore) need += cost(i + 1, it.table ? it.table.key : null);
    if (need > room && pages[pages.length - 1].length) {
      pages.push([]);
      room = cap;
      lastTable = null;
    }
    room -= cost(i, lastTable);
    pages[pages.length - 1].push(it);
    lastTable = it.table ? it.table.key : null;
  }
  return pages.filter((p) => p.length);
}

/** Renders a page's items, joining consecutive rows of one table into a <table>. */
function renderItems(items: Item[]) {
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < items.length) {
    const it = items[i];
    if (it.table) {
      const t = it.table;
      const rows: React.ReactNode[] = [];
      while (i < items.length && items[i].table?.key === t.key) {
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

/** Renders every item off screen at page width and reports real heights. */
function Measurer({ items, onDone }: { items: Item[]; onDone: (m: Measured) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    const run = () => {
      const root = ref.current;
      if (!root || !live) return;
      const m: Measured = { heights: [], heads: {} };
      root.querySelectorAll<HTMLElement>('[data-i]').forEach((el) => {
        const i = Number(el.dataset.i);
        if (el.tagName === 'TABLE') {
          const thead = el.querySelector('thead') as HTMLElement | null;
          const tbody = el.querySelector('tbody') as HTMLElement | null;
          if (thead && el.dataset.t && !m.heads[el.dataset.t]) m.heads[el.dataset.t] = thead.offsetHeight;
          m.heights[i] = tbody ? tbody.offsetHeight : 30;
        } else {
          m.heights[i] = el.offsetHeight + GAP;
        }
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
      <div className="tb-pg tb-measure-page">
        <div className="tb-measure-body">
          {items.map((it, i) =>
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
    </div>
  );
}

export interface EditionDocumentProps {
  /** Book title (toolbar, running head). */
  title: string;
  /** Short title for the running head on every page. */
  run: string;
  /** The content stream; chapter openers carry `chapter`. */
  items: Item[];
  /**
   * Front pages, given the page index (0-based) where each chapter starts. Must return
   * the same number of pages every time. Page numbers start at 1 on the cover.
   */
  front: (startOf: Record<string, number>) => React.ReactNode[];
  /** Back pages (endpaper, back cover). */
  back: React.ReactNode[];
  /** Extra entries at the top of the contents menu (label → page index). */
  frontContents?: FlipBookContentsItem[];
  pdf: string;
  downloadName: string;
  mode?: 'book' | 'print';
}

export function EditionDocument({ title, run, items, front, back, frontContents = [], pdf, downloadName, mode = 'book' }: EditionDocumentProps) {
  const [measured, setMeasured] = useState<Measured | null>(null);
  const onDone = useCallback((m: Measured) => setMeasured(m), []);
  const { pages, contents } = useMemo(() => {
    const packed = paginate(items, measured);
    const frontCount = front({}).length;
    const startOf: Record<string, number> = {};
    let current: ChapterMark | undefined;
    const body = packed.map((p, i) => {
      // the running head names the chapter in effect at the top of the page
      const ch = p[0]?.chapter || current || p.find((it) => it.chapter)?.chapter;
      for (const it of p) {
        if (it.chapter) {
          current = it.chapter;
          if (startOf[it.chapter.id] === undefined) startOf[it.chapter.id] = frontCount + i;
        }
      }
      return (
        <Page key={`b${i}`} n={frontCount + i + 1} run={run} head={ch ? `${pad(ch.number)} ${ch.title}` : ''} tone={ch?.tone || 'paper'}>
          {renderItems(p)}
        </Page>
      );
    });
    const all: React.ReactNode[] = [...front(startOf), ...body];
    // a book has an even number of pages: a notes page fills the gap before the back pages
    if ((all.length + back.length) % 2 === 1) {
      all.push(
        <Page key="notes" n={all.length + 1} run={run} head="Notes">
          <h2 className="tb-h2">Notes</h2>
          <div className="tb-notes">{Array.from({ length: 22 }, (_, i) => <span key={i} />)}</div>
        </Page>
      );
    }
    const done = [...all, ...back];
    const chapters: FlipBookContentsItem[] = [];
    for (const it of items) if (it.chapter && startOf[it.chapter.id] !== undefined) chapters.push({ label: `${pad(it.chapter.number)} ${it.chapter.title}`, page: startOf[it.chapter.id] });
    return {
      pages: done,
      contents: [{ label: 'Cover', page: 0 }, ...frontContents, ...chapters, { label: 'Back cover', page: done.length - 1 }],
    };
  }, [items, measured, front, back, frontContents, run]);

  return (
    <div className={serif.variable} style={{ ['--bk-serif' as string]: serif.style.fontFamily }} data-ready={measured ? '1' : undefined} data-pages={pages.length}>
      {!measured && <Measurer items={items} onDone={onDone} />}
      {mode === 'print' ? (
        <div className="tb-print">{pages.map((p, i) => <div key={i} className="tb-sheet">{p}</div>)}</div>
      ) : (
        <FlipBook title={title} pages={pages} contents={contents} downloadHref={pdf} downloadName={downloadName} />
      )}
      <EditionStyles />
      <EditionEngineStyles />
    </div>
  );
}

export function EditionEngineStyles() {
  return (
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
        .tb-list{margin:4px 0 0;padding-left:16px;font-size:12px;display:grid;gap:2px;list-style:disc}
        .tb-list li::marker{color:#C9A24A}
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
  );
}
