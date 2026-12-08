import React from 'react';

/**
 * AIQ India 2027 link-preview cards (AIQ_NEXT_LEVEL_PLAN.md §0.1, §0.2, §4.3),
 * in the AIQ look: electric blue, thin TASA Orbiter display type, Inter Tight
 * labels. Plain JSX with inline styles so the OG renderer (satori, via
 * `next/og`) can draw it: every element with more than one child is
 * `display: flex`, and only CSS satori supports is used.
 *
 * `/aiq/og.png` draws these per link (`?inst=`, `?ref=`, `?r=`). With no query
 * it draws the default card, which is also saved as `public/aiq/og-card.png`
 * (the plain /aiq preview and the fallback). After changing this file, save a
 * fresh copy of `/aiq/og.png` over that PNG.
 *
 * Fonts the renderer must be given: 'Tasa' (400) and 'InterTight' (500, 600),
 * plus 'InterTightExt' (600, for the ₹ sign).
 */

export const AIQ_OG_SIZE = { width: 1200, height: 630 } as const;

const NAVY = '#021C29';
const BLUE = '#305EFF';
const BODY = '#40566D';
const MUTED = '#5B6B7F';

/** Keeps a line on one row of the card. */
export function clipInvite(s: string, max = 46): string {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

const LogoChip: React.FC<{ src: string }> = ({ src }) => (
  <div style={{ display: 'flex', alignItems: 'center', padding: '10px 18px', borderRadius: 14, backgroundColor: '#FFFFFF' }}>
    {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
    <img src={src} width={94} height={60} />
  </div>
);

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
        padding: '44px 60px',
        backgroundColor: BLUE,
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.16) 2px, transparent 2px)',
        backgroundSize: '26px 26px',
        color: '#FFFFFF',
        fontFamily: 'InterTight, InterTightExt',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <LogoChip src={logoSrc} />
        <div style={{ display: 'flex', fontSize: 22, fontWeight: 600, letterSpacing: 2, color: 'rgba(255,255,255,0.85)' }}>
          /INDIA&apos;S NATIONAL AI QUIZ · NEW YEAR&apos;S DAY 2027
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {invite ? (
            <div style={{ display: 'flex', alignSelf: 'flex-start', marginBottom: 14, padding: '8px 20px', borderRadius: 999, backgroundColor: '#FFFFFF', color: NAVY, fontSize: 26, fontWeight: 600 }}>
              {invite}
            </div>
          ) : null}
          <div style={{ display: 'flex', fontFamily: 'Tasa', fontSize: 78, lineHeight: 1, letterSpacing: -3 }}>What&apos;s your</div>
          <div style={{ display: 'flex', fontFamily: 'Tasa', fontSize: 236, lineHeight: 0.86, letterSpacing: -12 }}>AIQ?</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', width: 360, padding: '22px 26px', borderRadius: 22, backgroundColor: '#FFFFFF', color: NAVY, marginBottom: 10 }}>
          {[
            ['FRI · 1 JAN 2027', 'New Year’s Day'],
            ['25 MIN', '25 questions, from your phone'],
            ['FREE', 'Class 8 to college'],
          ].map(([a, b], i) => (
            <div key={a} style={{ display: 'flex', flexDirection: 'column', paddingTop: i ? 12 : 0, marginTop: i ? 12 : 0, borderTop: i ? '1px solid #E2E8F0' : 'none' }}>
              <div style={{ display: 'flex', fontFamily: 'Tasa', fontSize: 34, letterSpacing: -1, color: i === 0 ? BLUE : NAVY }}>{a}</div>
              <div style={{ display: 'flex', fontSize: 19, fontWeight: 500, color: MUTED }}>{b}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 24, fontWeight: 600 }}>
        <div style={{ display: 'flex' }}>tieedu.in/aiq</div>
        <div style={{ display: 'flex', color: 'rgba(255,255,255,0.85)' }}>₹1 Lakh+ in prizes · Knowledge Partner: APD Academy</div>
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

/** The link preview of a public result page (§4.3). */
export function AiqResultOgCard(p: AiqResultCardProps) {
  const stat = (big: string, small: string) => (
    <div style={{ display: 'flex', flexDirection: 'column', padding: '14px 22px', borderRadius: 16, backgroundColor: '#F4F7FB', minWidth: 200 }}>
      <div style={{ display: 'flex', fontFamily: 'Tasa', fontSize: 40, letterSpacing: -1, color: NAVY }}>{big}</div>
      <div style={{ display: 'flex', fontSize: 19, fontWeight: 500, color: MUTED }}>{small}</div>
    </div>
  );
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '44px 60px', backgroundColor: '#FFFFFF', color: NAVY, fontFamily: 'InterTight, InterTightExt', borderTop: `14px solid ${BLUE}` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <LogoChip src={p.logoSrc} />
        <div style={{ display: 'flex', fontSize: 22, fontWeight: 600, letterSpacing: 2, color: BLUE }}>/AIQ INDIA 2027 · RESULT</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 640 }}>
          <div style={{ display: 'flex', fontFamily: 'Tasa', fontSize: 64, lineHeight: 1.02, letterSpacing: -2 }}>{clipInvite(p.name, 26)}</div>
          <div style={{ display: 'flex', fontSize: 26, fontWeight: 500, color: BODY, marginTop: 10 }}>{clipInvite(p.institution, 44)}</div>
          <div style={{ display: 'flex', fontFamily: 'Tasa', fontSize: 50, letterSpacing: -1.5, color: p.bandColor, marginTop: 24 }}>{`I'm an ${p.bandName}`}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ display: 'flex', fontFamily: 'Tasa', fontSize: 200, lineHeight: 0.9, letterSpacing: -10, color: BLUE }}>{String(p.score)}</div>
          <div style={{ display: 'flex', fontSize: 24, fontWeight: 600, color: MUTED }}>{`AIQ out of ${p.maxScore}`}</div>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', gap: 14 }}>
          {p.rankNational ? stat(`#${p.rankNational.toLocaleString('en-IN')}`, 'in India') : null}
          {p.topPercent !== null ? stat(`Top ${p.topPercent}%`, 'of the track') : null}
        </div>
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 600 }}>What&apos;s your AIQ? tieedu.in/aiq</div>
      </div>
    </div>
  );
}
