import React, { useEffect, useMemo, useState } from 'react';
import FlipBook from './FlipBook';
import { EditionBack, EditionCover, EditionEndpaper, EditionStyles } from './EditionPages';
import { formatUpdated, groupOf, type BookEntry } from '@/books/registry';
import { serif } from '@/lib/agentlab/fonts';

/**
 * A "pdf" book (BOOKS_LIBRARY_PLAN.md §3.3): an existing PDF shown as a
 * flipbook inside a TiEEdu Edition cover, endpaper and back cover. Pages are
 * drawn with pdf.js one by one, in reading order; each page also carries its
 * text for screen readers. The download is the PDF itself.
 */

type Rendered = { src: string; text: string } | null;

/**
 * pdf.js is loaded straight from /pdfjs/pdf.min.mjs (copied there by
 * scripts/copy-pdf-worker.js on install), not through webpack: bundling the
 * v5 module fails with "Object.defineProperty called on non-object".
 */
let pdfjsPromise: Promise<any> | null = null;
const pdfjs = () => {
  if (!pdfjsPromise) {
    pdfjsPromise = import(/* webpackIgnore: true */ '/pdfjs/pdf.min.mjs' as string).then((mod: any) => {
      const lib = mod.GlobalWorkerOptions ? mod : mod.default;
      lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      return lib;
    });
    pdfjsPromise.catch(() => {
      pdfjsPromise = null;
    });
  }
  return pdfjsPromise;
};

export default function PdfBook({ book }: { book: BookEntry }) {
  const [pagesOut, setPagesOut] = useState<Rendered[]>(() => Array(book.pages).fill(null));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    (async () => {
      try {
        const lib = await pdfjs();
        const doc = await lib.getDocument({ url: book.pdf }).promise;
        const n = doc.numPages;
        if (!cancelled && n !== book.pages) setPagesOut(Array(n).fill(null));
        for (let i = 1; i <= n && !cancelled; i++) {
          const page = await doc.getPage(i);
          const base = page.getViewport({ scale: 1 });
          // about 2x the flipbook page width, so text stays sharp on retina and when zoomed
          const viewport = page.getViewport({ scale: 1120 / base.width });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
          let text = '';
          try {
            const tc = await page.getTextContent();
            text = tc.items.map((it: any) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
          } catch {
            /* text is a nicety */
          }
          if (!blob || cancelled) continue;
          const src = URL.createObjectURL(blob);
          urls.push(src);
          setPagesOut((prev) => {
            const next = prev.length >= n ? [...prev] : [...prev, ...Array(n - prev.length).fill(null)];
            next[i - 1] = { src, text };
            return next;
          });
        }
      } catch (err) {
        console.warn('[PdfBook] could not draw the PDF', err);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [book.pdf, book.pages]);

  const accent = groupOf(book.group).accent;
  const pages = useMemo(() => {
    const inner = pagesOut.map((pg, i) => (
      <div key={`p${i}`} className="ed-pdfpage">
        {pg ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pg.src} alt={`${book.title}, page ${i + 1}`} draggable={false} />
            {pg.text && <span className="ed-sr">{pg.text}</span>}
          </>
        ) : (
          <span className="ed-loading">{failed ? 'This page could not load. Use Download PDF.' : `Loading page ${i + 1}…`}</span>
        )}
      </div>
    ));
    const all: React.ReactNode[] = [
      <EditionCover key="cover" title={book.title} subtitle={book.subtitle} audience={book.audience} accent={accent} />,
      <EditionEndpaper key="end1" />,
      ...inner,
    ];
    // a book needs an even number of pages: cover … back cover
    if ((all.length + 1) % 2 === 1) all.push(<EditionEndpaper key="end2" />);
    all.push(<EditionBack key="back" title={book.title} updated={formatUpdated(book.updated)} edition={book.edition} />);
    return all;
  }, [pagesOut, failed, book, accent]);

  return (
    <div className={serif.variable} style={{ ['--bk-serif' as string]: serif.style.fontFamily }}>
      <FlipBook
        title={book.title}
        pages={pages}
        contents={[{ label: 'Cover', page: 0 }, { label: 'First page', page: 2 }, { label: 'Back cover', page: pages.length - 1 }]}
        downloadHref={book.pdf}
        downloadName={book.downloadName}
      />
      <EditionStyles />
    </div>
  );
}
