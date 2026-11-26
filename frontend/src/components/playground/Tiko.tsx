import React, { useId } from 'react';

export type TikoMood = 'idle' | 'think' | 'act' | 'win' | 'oops';

/**
 * Tiko, the tiffin robot: the playground mascot (chosen 2026-11-26).
 * One SVG, five moods; animation lives in styles/playground.css under `.tiko`.
 */
export function Tiko({ mood = 'idle', size = 120, tool = 'ladle', title = 'Tiko' }: { mood?: TikoMood; size?: number; tool?: 'ladle' | 'none'; title?: string }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (n: string) => `tk${raw}${n}`;
  const url = (n: string) => `url(#${id(n)})`;
  return (
    <svg className="tiko" data-mood={mood} width={size} height={size} viewBox="0 0 240 240" role="img" aria-label={title}>
      <defs>
        <linearGradient id={id('steel')} x1="0" x2="1">
          <stop offset="0" stopColor="#8C949D" />
          <stop offset=".22" stopColor="#D5DAE0" />
          <stop offset=".42" stopColor="#FFFFFF" />
          <stop offset=".62" stopColor="#E1E5E9" />
          <stop offset="1" stopColor="#8C949D" />
        </linearGradient>
        <linearGradient id={id('lid')} x1="0" x2="1">
          <stop offset="0" stopColor="#7B838C" />
          <stop offset=".45" stopColor="#F4F6F8" />
          <stop offset="1" stopColor="#7B838C" />
        </linearGradient>
        <linearGradient id={id('amber')} x1="0" x2="1">
          <stop offset="0" stopColor="#D9800A" />
          <stop offset=".5" stopColor="#FFC25C" />
          <stop offset="1" stopColor="#D9800A" />
        </linearGradient>
        <linearGradient id={id('leaf')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5CC489" />
          <stop offset="1" stopColor="#146C45" />
        </linearGradient>
      </defs>
      <ellipse className="tk-shadow" cx="120" cy="222" rx="56" ry="7" />
      <g className="tk-confetti">
        <rect x="30" y="52" width="10" height="5" rx="2" fill="#FFA41B" transform="rotate(25 35 54)" />
        <circle cx="206" cy="64" r="5" fill="#0B4F4A" />
        <rect x="196" y="112" width="9" height="5" rx="2" fill="#E0567A" transform="rotate(-30 200 114)" />
        <circle cx="40" cy="120" r="4" fill="#146C45" />
        <path d="M56 26l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#FFA41B" />
        <path d="M184 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#2B3FB3" />
      </g>
      <g className="tk-rig" stroke="#2A1E14" strokeLinejoin="round" strokeLinecap="round">
        <path d="M68 74 C68 20 172 20 172 74" fill="none" strokeWidth="10" />
        <path d="M68 74 C68 20 172 20 172 74" fill="none" stroke={url('amber')} strokeWidth="5" />
        <path d="M120 44 Q117 34 124 26" fill="none" stroke="#146C45" strokeWidth="3.5" />
        <path d="M123 27 C130 13 150 14 151 15 C149 30 134 34 123 27 Z" fill={url('leaf')} strokeWidth="2.5" />
        <path d="M66 152 Q44 152 36 168" fill="none" strokeWidth="13" />
        <path d="M66 152 Q44 152 36 168" fill="none" stroke={url('steel')} strokeWidth="7" />
        <circle cx="34" cy="172" r="10" fill={url('steel')} strokeWidth="3" />
        <g className="tk-arm">
          <path d="M174 152 Q196 150 204 136" fill="none" strokeWidth="13" />
          <path d="M174 152 Q196 150 204 136" fill="none" stroke={url('steel')} strokeWidth="7" />
          {tool === 'ladle' && (
            <g className="tk-tool">
              <path d="M207 132 L216 88" fill="none" strokeWidth="7" />
              <path d="M207 132 L216 88" fill="none" stroke="#B8862F" strokeWidth="3.5" />
              <ellipse cx="218" cy="82" rx="13" ry="9" fill={url('steel')} strokeWidth="3" />
            </g>
          )}
          <circle cx="206" cy="132" r="10" fill={url('steel')} strokeWidth="3" />
        </g>
        <ellipse cx="100" cy="214" rx="14" ry="7.5" fill="#7B838C" strokeWidth="3" />
        <ellipse cx="140" cy="214" rx="14" ry="7.5" fill="#7B838C" strokeWidth="3" />
        <rect x="76" y="180" width="88" height="30" rx="12" fill={url('steel')} strokeWidth="4" />
        <rect x="70" y="140" width="100" height="40" rx="13" fill={url('steel')} strokeWidth="4" />
        <rect x="62" y="64" width="116" height="78" rx="18" fill={url('steel')} strokeWidth="4" />
        <ellipse cx="120" cy="64" rx="60" ry="12" fill={url('lid')} strokeWidth="4" />
        <rect x="108" y="40" width="24" height="14" rx="7" fill={url('lid')} strokeWidth="3" />
        <g stroke="none" fill="#fff">
          <rect x="72" y="76" width="8" height="48" rx="4" opacity=".75" />
          <rect x="78" y="148" width="6" height="24" rx="3" opacity=".7" />
          <rect x="84" y="186" width="5" height="17" rx="2.5" opacity=".7" />
        </g>
        <rect x="54" y="70" width="12" height="134" rx="6" fill={url('amber')} strokeWidth="3" />
        <rect x="174" y="70" width="12" height="134" rx="6" fill={url('amber')} strokeWidth="3" />
        <g fill="#B86A00" strokeWidth="2.5">
          <rect x="50" y="134" width="20" height="9" rx="4" />
          <rect x="170" y="134" width="20" height="9" rx="4" />
          <rect x="50" y="174" width="20" height="9" rx="4" />
          <rect x="170" y="174" width="20" height="9" rx="4" />
        </g>
        <g className="tk-eyes" stroke="none">
          <g className="tk-pupils">
            <ellipse cx="99" cy="100" rx="10" ry="13" fill="#2A1E14" />
            <ellipse cx="141" cy="100" rx="10" ry="13" fill="#2A1E14" />
            <circle cx="102.5" cy="94.5" r="4" fill="#fff" />
            <circle cx="144.5" cy="94.5" r="4" fill="#fff" />
            <circle cx="96" cy="105" r="1.8" fill="#fff" />
            <circle cx="138" cy="105" r="1.8" fill="#fff" />
          </g>
        </g>
        <g className="tk-happy" fill="none" strokeWidth="5.5">
          <path d="M88 104 Q99 90 110 104" />
          <path d="M130 104 Q141 90 152 104" />
        </g>
        <g className="tk-brows" fill="none" strokeWidth="4.5">
          <path d="M88 84 L106 78" />
          <path d="M152 84 L134 78" />
        </g>
        <g stroke="none" fill="#F48FAE" opacity=".8">
          <ellipse cx="80" cy="118" rx="9" ry="5.5" />
          <ellipse cx="160" cy="118" rx="9" ry="5.5" />
        </g>
        <path className="tk-smile" d="M109 116 Q120 128 131 116 Z" fill="#7A2E1E" strokeWidth="3.5" />
        <path className="tk-worry" d="M110 122 Q115 116 120 121 Q125 126 130 120" fill="none" strokeWidth="4" />
        <path className="tk-sweat" d="M170 82 C163 93 165 102 171 102 C177 102 179 93 170 82 Z" fill="#8FD3F5" strokeWidth="2.5" />
      </g>
    </svg>
  );
}
