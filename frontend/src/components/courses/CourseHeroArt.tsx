import React from 'react';
import Image from 'next/image';
import { apiAssetUrl, isApiAssetUrl } from '@/lib/api';

/**
 * The picture side of the course hero (COURSE_AREA_AUDIT.md, course page v2).
 *
 * The picture is not a card beside the title: it melts into the page. On a
 * phone it sits on top and fades downward; from `lg` it fills the right side
 * of the hero and fades leftward under the title (see `.course-hero-art` in
 * globals.css). An admin-uploaded `hero_image_url` is used when present;
 * otherwise a drawn scene in the brand colours stands in, so every course has
 * a finished hero without needing a picture first.
 */
export const CourseHeroArt: React.FC<{ heroImageUrl?: string; title: string }> = ({ heroImageUrl, title }) => {
  const src = heroImageUrl ? apiAssetUrl(heroImageUrl) : '';
  return (
    <div className="course-hero-art" aria-hidden={src ? undefined : true}>
      {src && isApiAssetUrl(src) ? (
        <Image src={src} alt={`Illustration for ${title}`} fill priority sizes="(min-width: 1024px) 62vw, 100vw" className="object-cover" />
      ) : (
        <DrawnScene />
      )}
    </div>
  );
};

/** Sticky notes, a sun and a dotted path: "ideas becoming a plan". */
const DrawnScene: React.FC = () => (
  <svg viewBox="0 0 900 640" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ display: 'block' }}>
    <rect width="900" height="640" fill="#F6E7CF" />
    <circle cx="610" cy="250" r="230" fill="#FFC861" />
    <circle cx="610" cy="250" r="160" fill="#FFB238" />
    <Note x={420} y={120} r={-6} band="#F2A9A0" />
    <Note x={560} y={70} r={5} band="#0B4F4A" />
    <Note x={700} y={170} r={-3} band="#FFA41B" />
    <path d="M380 420 C 470 330 560 440 650 360 S 800 330 860 300" fill="none" stroke="#2A1E14" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
    {[[400, 402], [520, 392], [640, 366], [760, 326], [856, 302]].map(([cx, cy], i) => (
      <circle key={i} cx={cx} cy={cy} r="13" fill={i === 2 ? '#FFA41B' : '#FFF8EE'} stroke="#2A1E14" strokeWidth="2.5" />
    ))}
    <g transform="translate(600 470)">
      <circle r="40" fill="#FFF8EE" />
      <path d="M-14 -8 a 16 16 0 1 1 28 0 c -4 6 -6 10 -6 16 h -16 c 0 -6 -2 -10 -6 -16 z" fill="#FFA41B" stroke="#2A1E14" strokeWidth="2.5" />
      <rect x="-8" y="10" width="16" height="6" rx="2" fill="#2A1E14" />
    </g>
  </svg>
);

const Note: React.FC<{ x: number; y: number; r: number; band: string }> = ({ x, y, r, band }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <rect width="112" height="104" rx="4" fill="#FFF8EE" />
    <rect width="112" height="16" fill={band} />
    <rect x="14" y="34" width="70" height="6" rx="3" fill="#2A1E14" fillOpacity=".5" />
    <rect x="14" y="50" width="56" height="6" rx="3" fill="#2A1E14" fillOpacity=".3" />
  </g>
);
