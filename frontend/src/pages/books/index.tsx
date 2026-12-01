import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { BOOKS } from '@/books/registry';
import { serif } from '@/lib/agentlab/fonts';

/** /books: the shelf of TiEEdu brochures, each opening as a flipbook. */
export default function BooksShelf() {
  return (
    <div className={`${serif.variable} shelf`}>
      <Head>
        <title>Books and brochures | TiEEdu</title>
        <meta name="description" content="TiEEdu books and brochures you can open and read like a real book, right in your browser." />
      </Head>
      <main className="shelf-in">
        <Link href="/" className="shelf-wm">TiEEdu</Link>
        <h1>Books and <em>brochures</em></h1>
        <p className="shelf-lead">Open a book and turn its pages, just like a printed one.</p>
        <ul className="shelf-list">
          {BOOKS.map((b) => (
            <li key={b.slug}>
              <Link href={`/books/${b.slug}`} className="shelf-book">
                <span className="shelf-cover" style={{ background: b.cover.bg, color: b.cover.ink }}>
                  <span className="shelf-frame" style={{ borderColor: b.cover.accent }} />
                  <span className="shelf-ctitle">{b.title}</span>
                  <span className="shelf-cbrand">TiEEdu</span>
                </span>
                <span className="shelf-meta">
                  <b>{b.title}</b>
                  <span>{b.audience}</span>
                  <span className="shelf-open">Open the book · {b.pages} pages</span>
                </span>
              </Link>
              {b.pdf && (
                <a className="shelf-dl" href={b.pdf} download={`TiEEdu-${b.title.replace(/\s+/g, '-')}.pdf`}>Download PDF</a>
              )}
            </li>
          ))}
        </ul>
      </main>
      <style jsx>{`
        .shelf{min-height:100dvh;background:radial-gradient(120% 90% at 50% 0,#3A2A1C,#24180F 55%,#160E08);color:#F6EFDD}
        .shelf-in{max-width:1100px;margin:0 auto;padding:40px max(5vw,16px) 80px}
        :global(.shelf-wm){font-weight:800;font-size:22px;color:#F84109;text-decoration:none;letter-spacing:-.02em}
        h1{font:400 clamp(40px,6vw,64px)/1.05 ${serif.style.fontFamily};margin:30px 0 10px;color:#FFF8E6}
        h1 em{color:#E9CF86}
        .shelf-lead{font-size:18px;color:#D9CCB0;margin:0}
        .shelf-list{list-style:none;padding:0;margin:40px 0 0;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:28px}
        :global(.shelf-book){display:grid;gap:14px;text-decoration:none;color:inherit}
        .shelf-cover{position:relative;aspect-ratio:560/792;border-radius:4px 10px 10px 4px;box-shadow:inset 8px 0 14px -8px rgba(0,0,0,.6),0 30px 50px -20px rgba(0,0,0,.8);display:flex;flex-direction:column;justify-content:space-between;padding:28px 24px;transition:transform .3s}
        :global(.shelf-book:hover) .shelf-cover{transform:translateY(-6px) rotate(-1deg)}
        .shelf-frame{position:absolute;inset:10px;border:1.5px solid;border-radius:6px;opacity:.6}
        .shelf-ctitle{position:relative;font:400 30px/1.05 ${serif.style.fontFamily}}
        .shelf-cbrand{position:relative;font-weight:800;color:#F84109;font-size:18px}
        .shelf-meta{display:grid;gap:4px}
        .shelf-meta b{font-size:18px;color:#FFF8E6}
        .shelf-meta span{color:#D9CCB0;font-size:15px}
        .shelf-open{color:#E9CF86!important;font-weight:700}
        .shelf-dl{display:inline-flex;margin-top:12px;padding:10px 16px;border-radius:12px;background:#C9A24A;color:#20160A;font-weight:700;text-decoration:none}
        .shelf-dl:hover{background:#D9B45C}
      `}</style>
    </div>
  );
}
