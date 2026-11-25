import React from 'react';

/**
 * AIQ India 2026: the link-preview card (AIQ_NEXT_LEVEL_PLAN.md §0.1, §0.2).
 *
 * Plain JSX with inline styles so the OG renderer (satori, via `next/og`) can
 * draw it: every element with more than one child is `display: flex`, and only
 * the CSS satori supports is used. `/aiq/og.png` draws it per link (`?inst=`,
 * `?ref=`). With no query it draws the default card, which is also saved as
 * `public/aiq/og-card.png`: the plain /aiq preview, and the fallback when a
 * render fails. After changing this file, save a fresh copy of
 * `/aiq/og.png` over that PNG.
 */

export const AIQ_OG_SIZE = { width: 1200, height: 630 } as const;

const INK = '#0B0D14';
const TEXT = '#F5F3EE';
const MUTED = '#A3A8B8';
const ORANGE = '#F84109';
const GOLD = '#F2C14E';

/** Keeps an invite line on one row of the card. */
export function clipInvite(s: string, max = 46): string {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export interface AiqOgCardProps {
  /** `public/logo.svg` as a data URI. */
  logoSrc: string;
  /** "Invited by Delhi Public School" or "Arjun invited you". Empty for the default card. */
  invite?: string;
}

export function AiqOgCard({ logoSrc, invite }: AiqOgCardProps) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '48px 64px',
        backgroundColor: INK,
        backgroundImage: `radial-gradient(circle at 88% 30%, rgba(248,65,9,0.30) 0%, rgba(248,65,9,0) 46%)`,
        color: TEXT,
        fontFamily: 'Poppins, PoppinsRupee',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={logoSrc} width={125} height={80} />
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 600, letterSpacing: 3, color: GOLD }}>
          INDIA&apos;S NATIONAL AI QUIZ · 2026
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {invite ? (
            <div
              style={{
                display: 'flex',
                alignSelf: 'flex-start',
                marginTop: 12,
                marginBottom: 18,
                padding: '8px 22px',
                border: `2px solid ${GOLD}`,
                borderRadius: 999,
                color: GOLD,
                fontSize: 28,
                fontWeight: 600,
              }}
            >
              {invite}
            </div>
          ) : null}
          <div style={{ display: 'flex', fontSize: 72, fontWeight: 800, lineHeight: 1 }}>What&apos;s your</div>
          <div style={{ display: 'flex', fontSize: 200, fontWeight: 800, lineHeight: 0.92, color: ORANGE, letterSpacing: -6 }}>AIQ?</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 14 }}>
          {[
            ['20 DEC', 'Sunday, 2026'],
            ['25 MIN', '25 questions'],
            ['FREE', 'Class 8 to College'],
          ].map(([a, b]) => (
            <div
              key={a}
              style={{
                display: 'flex',
                alignItems: 'baseline',
                gap: 16,
                width: 390,
                padding: '14px 22px',
                borderRadius: 18,
                backgroundColor: 'rgba(245,243,238,0.07)',
                border: '1px solid rgba(245,243,238,0.16)',
              }}
            >
              <div style={{ display: 'flex', fontSize: 34, fontWeight: 800 }}>{a}</div>
              <div style={{ display: 'flex', fontSize: 22, fontWeight: 600, color: MUTED }}>{b}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 26, fontWeight: 600 }}>
        <div style={{ display: 'flex', color: TEXT }}>tieedu.in/aiq</div>
        <div style={{ display: 'flex', color: MUTED }}>₹1 Lakh+ in prizes · Knowledge Partner: APD Academy</div>
      </div>
    </div>
  );
}

export interface AiqResultCardProps {
  logoSrc: string;
  name: string;
  institution: string;
  score: number;
  maxScore: number;
  bandName: string;
  bandColor: string;
  rankNational: number | null;
  topPercent: number | null;
}

/** The link preview of a public result page (AIQ_NEXT_LEVEL_PLAN.md §4.3). */
export function AiqResultOgCard(p: AiqResultCardProps) {
  const stat = (big: string, small: string) => (
    <div style={{ display: 'flex', flexDirection: 'column', padding: '14px 22px', borderRadius: 18, backgroundColor: 'rgba(245,243,238,0.07)', border: '1px solid rgba(245,243,238,0.16)', minWidth: 200 }}>
      <div style={{ display: 'flex', fontSize: 40, fontWeight: 800 }}>{big}</div>
      <div style={{ display: 'flex', fontSize: 20, fontWeight: 600, color: MUTED }}>{small}</div>
    </div>
  );
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '48px 64px', backgroundColor: INK, backgroundImage: 'radial-gradient(circle at 85% 35%, rgba(248,65,9,0.28) 0%, rgba(248,65,9,0) 45%)', color: TEXT, fontFamily: 'Poppins, PoppinsRupee' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={p.logoSrc} width={125} height={80} />
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 600, letterSpacing: 3, color: GOLD }}>AIQ INDIA 2026 · RESULT</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 640 }}>
          <div style={{ display: 'flex', fontSize: 52, fontWeight: 800, lineHeight: 1.1 }}>{clipInvite(p.name, 28)}</div>
          <div style={{ display: 'flex', fontSize: 26, fontWeight: 600, color: MUTED, marginTop: 8 }}>{clipInvite(p.institution, 44)}</div>
          <div style={{ display: 'flex', fontSize: 44, fontWeight: 800, color: p.bandColor, marginTop: 26 }}>{`${p.bandName}`}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ display: 'flex', fontSize: 180, fontWeight: 800, lineHeight: 1, color: ORANGE }}>{String(p.score)}</div>
          <div style={{ display: 'flex', fontSize: 26, fontWeight: 600, color: MUTED }}>{`AIQ out of ${p.maxScore}`}</div>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', gap: 16 }}>
          {p.rankNational ? stat(`#${p.rankNational.toLocaleString('en-IN')}`, 'in India') : null}
          {p.topPercent !== null ? stat(`Top ${p.topPercent}%`, 'of the track') : null}
        </div>
        <div style={{ display: 'flex', fontSize: 26, fontWeight: 600 }}>What&apos;s your AIQ? tieedu.in/aiq</div>
      </div>
    </div>
  );
}
