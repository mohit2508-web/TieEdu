import React from 'react';
import { BOOK_CONTACT } from '@/books/contact';

/**
 * TiEEdu Edition parts (BOOKS_LIBRARY_PLAN.md §4): the cover, endpaper and
 * back cover every book shares, so the whole shelf reads as one series.
 * Sized for 560 x 792 flipbook pages. Styles live in EditionStyles.
 */

export function EditionCover({ title, subtitle, audience, accent }: { title: string; subtitle: string; audience: string; accent: string }) {
  return (
    <div className="ed-pg ed-cover">
      <div className="ed-frame" />
      <div className="ed-cover-in">
        <div>
          <span className="ed-wm">TiEEdu</span>
          <span className="ed-band" style={{ background: accent }} />
        </div>
        <div>
          <h1 className="ed-title">{title}</h1>
          <p className="ed-sub">{subtitle}</p>
        </div>
        <div className="ed-seal" aria-hidden>
          <svg viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="56" fill="none" stroke="#E9CF86" strokeWidth="1.5" opacity=".7" />
            <circle cx="60" cy="60" r="48" fill="none" stroke="#E9CF86" strokeWidth="1" strokeDasharray="2 6" opacity=".6" />
            <path d="M40 66l14 14 28-34" fill="none" stroke="#E9CF86" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <p className="ed-aud">{audience}</p>
      </div>
    </div>
  );
}

export function EditionEndpaper() {
  return (
    <div className="ed-pg ed-endpaper">
      <div className="ed-endmark">
        <span className="ed-wm">TiEEdu</span>
        <span>Technology × Intelligence × Education</span>
      </div>
    </div>
  );
}

export function EditionBack({ title, updated, edition }: { title: string; updated: string; edition: string }) {
  return (
    <div className="ed-pg ed-cover">
      <div className="ed-frame" />
      <div className="ed-cover-in ed-back-in">
        <span className="ed-wm" style={{ fontSize: 34 }}>TiEEdu</span>
        <p className="ed-sub" style={{ marginTop: 14 }}>{title}</p>
        <span className="ed-rule" />
        <p className="ed-contact">{BOOK_CONTACT.email}<br />{BOOK_CONTACT.phone}</p>
        <p className="ed-site">{BOOK_CONTACT.booksUrl}</p>
        <p className="ed-ed">{edition} · Updated {updated}</p>
      </div>
    </div>
  );
}

export function EditionStyles() {
  return (
    <style jsx global>{`
      .ed-pg{position:relative;width:100%;height:100%;box-sizing:border-box;overflow:hidden;font-family:var(--font-body,system-ui),sans-serif}
      .ed-cover{background:radial-gradient(120% 90% at 70% 30%,#165845,#0D3A2F 55%,#082920);color:#fff}
      .ed-frame{position:absolute;inset:16px;border:1.5px solid rgba(233,207,134,.6);border-radius:8px;box-shadow:inset 0 0 0 6px #0D3A2F,inset 0 0 0 7px rgba(233,207,134,.3)}
      .ed-cover-in{position:absolute;inset:48px 44px 44px;display:flex;flex-direction:column;justify-content:space-between}
      .ed-wm{font-family:var(--font-display,sans-serif);font-weight:800;font-size:26px;color:#F84109;letter-spacing:-.02em}
      .ed-band{display:block;width:64px;height:4px;border-radius:2px;margin-top:14px}
      .ed-title{font:400 54px/1.02 var(--bk-serif,Georgia),Georgia,serif;color:#FFF8E6;margin:0;letter-spacing:-.01em}
      .ed-sub{font:italic 400 20px/1.3 var(--bk-serif,Georgia),Georgia,serif;color:#E9CF86;margin:14px 0 0}
      .ed-seal{width:110px;height:110px}
      .ed-seal svg{width:100%;height:100%}
      .ed-aud{font-size:14px;color:#CFE0D6;margin:0;max-width:380px;line-height:1.5}
      .ed-back-in{align-items:center;justify-content:center;text-align:center}
      .ed-rule{display:block;width:80px;height:2px;margin:26px auto;background:linear-gradient(100deg,#A67B2C,#EBD08A 30%,#B98B35 55%,#F3DF9F 75%,#A97E2E)}
      .ed-contact{color:#D5E6DC;font-size:15px;line-height:1.7;margin:0}
      .ed-site{color:#E9CF86;font-weight:700;font-size:16px;margin:10px 0 0}
      .ed-ed{position:absolute;bottom:0;left:0;right:0;font-size:11px;color:#9FBDB0;margin:0}
      .ed-endpaper{background:#0D3A2F;background-image:radial-gradient(circle at 10px 10px,rgba(233,207,134,.18) 2px,transparent 2.5px),radial-gradient(circle at 30px 30px,rgba(233,207,134,.1) 2px,transparent 2.5px);background-size:40px 40px;display:grid;place-items:center}
      .ed-endmark{display:flex;flex-direction:column;align-items:center;gap:8px;padding:26px 30px;border:1px solid rgba(233,207,134,.45);border-radius:8px;background:#0D3A2F}
      .ed-endmark span:last-child{font:italic 400 15px var(--bk-serif,Georgia),Georgia,serif;color:#E9CF86}
      .ed-pdfpage{width:100%;height:100%;background:#fff;display:grid;place-items:center;position:relative}
      .ed-pdfpage img{width:100%;height:100%;display:block;object-fit:contain}
      .ed-loading{font-size:14px;font-weight:600;color:#9C8F78}
      .ed-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
    `}</style>
  );
}
