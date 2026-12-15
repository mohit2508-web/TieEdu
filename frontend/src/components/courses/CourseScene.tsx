/**
 * Small animated cover scenes for the /courses bookshelf and compact cards.
 *
 * A course without an uploaded cover gets one of seven drawn motifs, picked
 * from its title and tags, on one of six deep colours picked from its slug.
 * The motion lives in globals.css (`.scene-*` classes) and stops under
 * prefers-reduced-motion. Purely decorative: always aria-hidden.
 */
import React from 'react';

export type SceneMotif = 'puzzle' | 'notes' | 'nodes' | 'chat' | 'type' | 'bars' | 'spark';

const PALETTE: { bg: string; ac: string }[] = [
  { bg: '#0B4F4A', ac: '#FFA41B' },
  { bg: '#B4570A', ac: '#FFE3A6' },
  { bg: '#3B2F86', ac: '#FFA41B' },
  { bg: '#1F5B3A', ac: '#FFD27A' },
  { bg: '#7A2E52', ac: '#FFC77A' },
  { bg: '#8A3B12', ac: '#FFE08A' },
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Colours for a course; pass `index` to give neighbours on a shelf distinct colours. */
export function sceneColors(slug: string, index?: number): { bg: string; ac: string } {
  return PALETTE[(index ?? hash(slug)) % PALETTE.length];
}

export function sceneMotif(title: string, tags: string[] = []): SceneMotif {
  const t = `${title} ${tags.join(' ')}`.toLowerCase();
  if (/instructional|pedagog|teaching|learner experience|lxd/.test(t)) return 'puzzle';
  if (/design thinking|agile|scrum|innovation/.test(t)) return 'notes';
  if (/prompt/.test(t)) return 'type';
  if (/\bllm|language model|chatbot|apps? with/.test(t)) return 'chat';
  if (/aptitude|reasoning|quant|math|statistic|placement/.test(t)) return 'bars';
  if (/\bai\b|artificial|machine learning|deep learning|neural|data/.test(t)) return 'nodes';
  return 'spark';
}

/** True when the cover is the server-generated SVG rather than an uploaded picture. */
export function isGeneratedCover(url?: string | null): boolean {
  return !url || url.startsWith('/api/covers/');
}

const W = 'rgba(255,255,255,';

function motif(m: SceneMotif, bg: string, ac: string): React.ReactNode {
  switch (m) {
    case 'puzzle':
      return (
        <>
          <circle cx="300" cy="90" r="50" fill="none" stroke={`${W}.3)`} strokeWidth="2" className="scene-dash" />
          <path className="scene-pop" style={{ ['--r' as string]: '-6deg' }} d="M110 120h40a12 12 0 1 1 24 0h40v40a12 12 0 1 0 0 24v40h-104z" fill={ac} />
          <path className="scene-pop scene-d2" style={{ ['--r' as string]: '4deg' }} d="M222 120h70v104h-70v-40a12 12 0 1 1 0-24z" fill={`${W}.92)`} />
          <g className="scene-float">
            <circle className="scene-pulse" cx="300" cy="90" r="34" fill={ac} opacity=".3" />
            <circle cx="300" cy="90" r="22" fill="#fff6d8" />
            <rect x="292" y="112" width="16" height="12" rx="3" fill={`${W}.8)`} />
          </g>
        </>
      );
    case 'notes':
      return (
        <>
          <path d="M50 240 C 140 120, 240 300, 350 150" fill="none" stroke={`${W}.5)`} strokeWidth="3" className="scene-dash" />
          <rect className="scene-pop" style={{ ['--r' as string]: '-7deg' }} x="70" y="70" width="74" height="74" rx="8" fill={ac} />
          <rect className="scene-pop scene-d2" style={{ ['--r' as string]: '5deg' }} x="166" y="104" width="74" height="74" rx="8" fill="#fff" />
          <rect className="scene-pop scene-d3" style={{ ['--r' as string]: '-3deg' }} x="262" y="62" width="74" height="74" rx="8" fill="#FFD27A" />
          <circle className="scene-float scene-d2" cx="330" cy="205" r="20" fill="#fff6d8" />
        </>
      );
    case 'nodes': {
      const P = [[90, 90], [180, 60], [285, 100], [130, 195], [235, 180], [320, 215], [200, 255]];
      const L = [[0, 1], [1, 2], [0, 3], [1, 4], [2, 5], [3, 4], [4, 5], [3, 6], [4, 6]];
      return (
        <>
          {L.map(([i, j]) => (
            <line key={`${i}-${j}`} x1={P[i][0]} y1={P[i][1]} x2={P[j][0]} y2={P[j][1]} stroke={`${W}.45)`} strokeWidth="2" className="scene-dash" />
          ))}
          {P.map((p, i) => (
            <circle key={i} className="scene-pulse" style={{ animationDelay: `${i * 0.3}s` }} cx={p[0]} cy={p[1]} r={i % 3 ? 9 : 14} fill={i % 2 ? ac : '#fff'} />
          ))}
        </>
      );
    }
    case 'chat':
      return (
        <>
          <g className="scene-float">
            <rect x="56" y="70" width="180" height="56" rx="20" fill="#fff" />
            <rect x="78" y="88" width="116" height="9" rx="4" fill={bg} opacity=".5" />
            <rect x="78" y="104" width="74" height="9" rx="4" fill={bg} opacity=".3" />
          </g>
          <g className="scene-float scene-d2">
            <rect x="164" y="152" width="180" height="56" rx="20" fill={ac} />
            {[0, 1, 2].map((i) => (
              <circle key={i} className="scene-pulse" style={{ animationDelay: `${i * 0.3}s` }} cx={208 + i * 26} cy="180" r="6" fill={bg} />
            ))}
          </g>
        </>
      );
    case 'type':
      return (
        <>
          <rect x="64" y="66" width="272" height="168" rx="18" fill={`${W}.12)`} />
          {[180, 140, 200, 110].map((len, i) => (
            <rect key={i} className={`scene-pop scene-d${i + 1}`} x="92" y={98 + i * 30} width={len} height="12" rx="6" fill={i === 2 ? ac : '#fff'} />
          ))}
        </>
      );
    case 'bars':
      return (
        <>
          {[60, 110, 80, 150, 120].map((h, i) => (
            <rect key={i} className={`scene-pop scene-d${(i % 4) + 1}`} x={86 + i * 50} y={232 - h} width="32" height={h} rx="7" fill={i === 3 ? ac : '#fff'} />
          ))}
          <path d="M90 200 L150 150 L200 170 L262 100 L312 120" fill="none" stroke={ac} strokeWidth="3" className="scene-dash" />
        </>
      );
    default:
      return (
        <>
          <g className="scene-float">
            <path d="M120 90h80v130h-80a14 14 0 0 1-14-14V104a14 14 0 0 1 14-14z" fill="#fff" />
            <path d="M200 90h80a14 14 0 0 1 14 14v102a14 14 0 0 1-14 14h-80z" fill={`${W}.85)`} />
          </g>
          <circle className="scene-pulse" cx="300" cy="80" r="18" fill={ac} />
          <circle className="scene-pulse scene-d2" cx="90" cy="230" r="10" fill={ac} />
        </>
      );
  }
}

export const CourseScene: React.FC<{ slug: string; title: string; tags?: string[]; className?: string; colorIndex?: number }> = ({
  slug,
  title,
  tags = [],
  className = '',
  colorIndex,
}) => {
  const { bg, ac } = sceneColors(slug, colorIndex);
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" className={className}>
      <rect width="400" height="300" fill={bg} />
      <circle cx="335" cy="55" r="95" fill={`${W}.07)`} />
      <circle cx="55" cy="275" r="75" fill={`${W}.06)`} />
      {motif(sceneMotif(title, tags), bg, ac)}
    </svg>
  );
};
