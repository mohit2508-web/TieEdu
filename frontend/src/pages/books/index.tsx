import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { BOOKS, BOOK_GROUPS, formatUpdated } from '@/books/registry';
import { serif } from '@/lib/agentlab/fonts';

/** /books: the TiEEdu library. Every book opens as a flipbook and downloads as a PDF. */
export default function BooksShelf() {
  const groups = BOOK_GROUPS.map((g) => ({ ...g, books: BOOKS.filter((b) => b.group === g.id) })).filter((g) => g.books.length);
  return (
    <div className={`${serif.variable} shelf`}>
      <Head>
        <title>Books and guides | TiEEdu</title>
        <meta name="description" content="TiEEdu books, brochures and help guides for schools, colleges, students, parents, teachers and recruiters. Read each one like a book, or download the PDF." />
      </Head>
      <main className="shelf-in">
        <Link href="/" className="shelf-wm">TiEEdu</Link>
        <h1>Books and <em>guides</em></h1>
        <p className="shelf-lead">Read each one like a printed book, or download the PDF to keep, print or share.</p>
        <nav className="shelf-jump" aria-label="Readers">
          {groups.map((g) => (
            <a key={g.id} href={`#${g.id}`}>
              <i style={{ background: g.accent }} />
              {g.label}
            </a>
          ))}
        </nav>
        {groups.map((g) => (
          <section key={g.id} id={g.id} className="shelf-group">
            <h2><i style={{ background: g.accent }} />{g.label}</h2>
            <ul className="shelf-list">
              {g.books.map((b) => (
                <li key={b.slug}>
                  <Link href={`/books/${b.slug}`} className="shelf-book" aria-label={`Open ${b.title}`}>
                    <span className="shelf-cover">
                      <span className="shelf-frame" />
                      <span className="shelf-top">
                        <span className="shelf-cbrand">TiEEdu</span>
                        <span className="shelf-band" style={{ background: g.accent }} />
                      </span>
                      <span className="shelf-ctitle">{b.title}</span>
                      <span className="shelf-csub">{b.subtitle}</span>
                    </span>
                  </Link>
                  <div className="shelf-meta">
                    <b>{b.title}</b>
                    <span>{b.description}</span>
                    <small>{b.pages} pages · {b.edition} · Updated {formatUpdated(b.updated)}</small>
                    <div className="shelf-actions">
                      <Link href={`/books/${b.slug}`} className="shelf-open">Open the book</Link>
                      <a className="shelf-dl" href={b.pdf} download={b.downloadName}>Download PDF</a>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
      <style jsx>{`
        .shelf{min-height:100dvh;background:radial-gradient(120% 60% at 50% 0,#3A2A1C,#24180F 55%,#160E08);color:#F6EFDD}
        .shelf-in{max-width:1180px;margin:0 auto;padding:40px max(5vw,16px) 90px}
        :global(.shelf-wm){font-weight:800;font-size:22px;color:#F84109;text-decoration:none;letter-spacing:-.02em}
        h1{font:400 clamp(42px,6vw,68px)/1.04 ${serif.style.fontFamily};margin:30px 0 10px;color:#FFF8E6}
        h1 em{color:#E9CF86}
        .shelf-lead{font-size:18px;color:#D9CCB0;margin:0;max-width:60ch}
        .shelf-jump{display:flex;flex-wrap:wrap;gap:8px;margin-top:26px}
        .shelf-jump a{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 14px;border-radius:99px;border:1px solid rgba(233,207,134,.3);color:#F6EFDD;text-decoration:none;font-weight:600;font-size:14px}
        .shelf-jump a:hover{background:rgba(255,255,255,.06)}
        .shelf-jump i,.shelf-group h2 i{width:10px;height:10px;border-radius:50%;display:inline-block}
        .shelf-group{margin-top:54px;scroll-margin-top:20px}
        .shelf-group h2{display:flex;align-items:center;gap:12px;font:400 32px/1.1 ${serif.style.fontFamily};color:#FFF8E6;margin:0 0 22px;padding-bottom:14px;border-bottom:1px solid rgba(233,207,134,.2)}
        .shelf-list{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,500px),1fr));gap:30px}
        .shelf-list li{display:grid;grid-template-columns:170px minmax(0,1fr);gap:22px;align-items:start}
        :global(.shelf-book){display:block;text-decoration:none}
        .shelf-cover{position:relative;display:flex;flex-direction:column;aspect-ratio:560/792;border-radius:3px 8px 8px 3px;background:radial-gradient(120% 90% at 70% 30%,#165845,#0D3A2F 55%,#082920);box-shadow:inset 7px 0 12px -7px rgba(0,0,0,.6),0 24px 40px -18px rgba(0,0,0,.8);padding:18px 16px;transition:transform .3s}
        :global(.shelf-book:hover) .shelf-cover{transform:translateY(-6px) rotate(-1.2deg)}
        .shelf-frame{position:absolute;inset:7px;border:1px solid rgba(233,207,134,.55);border-radius:5px}
        .shelf-top{position:relative;display:flex;flex-direction:column;gap:7px}
        .shelf-cbrand{font-weight:800;color:#F84109;font-size:13px}
        .shelf-band{width:30px;height:3px;border-radius:2px}
        .shelf-ctitle{position:relative;margin-top:auto;font:400 21px/1.05 ${serif.style.fontFamily};color:#FFF8E6}
        .shelf-csub{position:relative;margin-top:6px;font:italic 400 11.5px/1.3 ${serif.style.fontFamily};color:#E9CF86}
        .shelf-meta{display:grid;gap:7px;min-width:0}
        .shelf-meta b{font-size:19px;color:#FFF8E6}
        .shelf-meta span{color:#D9CCB0;font-size:15px;line-height:1.5}
        .shelf-meta small{color:#A8987C;font-size:13px}
        .shelf-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px}
        :global(.shelf-open),.shelf-dl{display:inline-flex;align-items:center;min-height:42px;padding:0 16px;border-radius:12px;font-weight:700;font-size:14px;text-decoration:none}
        :global(.shelf-open){border:1px solid rgba(233,207,134,.5);color:#E9CF86}
        :global(.shelf-open:hover){background:rgba(233,207,134,.1)}
        .shelf-dl{background:#C9A24A;color:#20160A}
        .shelf-dl:hover{background:#D9B45C}
        @media (max-width:520px){.shelf-list li{grid-template-columns:110px minmax(0,1fr);gap:14px}.shelf-ctitle{font-size:15px}.shelf-csub{display:none}.shelf-meta span{font-size:14px}}
      `}</style>
    </div>
  );
}
