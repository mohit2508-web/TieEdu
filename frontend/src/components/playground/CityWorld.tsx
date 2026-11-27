import React from 'react';
import type { CityState } from '@/lib/agentkit/worlds/city';
import type { Lang } from '@/lib/playground/i18n';
import { Tiko } from './Tiko';

/**
 * Tiko's Street (plan §17, phase C): the zebra crossing outside school, the
 * traffic light, children waiting and crossed, the WALK/WAIT sign, lost
 * things, the three boxes and the bus-stop bell. Drawn from the state at the
 * moment shown, so stepping back and forth replays it.
 */

const T = {
  en: { school: 'School', walk: 'WALK', wait: 'WAIT', bags: 'Bags', bottles: 'Bottles', toys: 'Toys', bus: 'Bus stop' },
  hi: { school: 'स्कूल', walk: 'चलो', wait: 'रुको', bags: 'बैग', bottles: 'बोतलें', toys: 'खिलौने', bus: 'बस स्टॉप' },
};

const KID_COLORS = ['#F2A7BE', '#A9B5F5', '#7FD3A8', '#FFB547', '#C8B6F2', '#8FD1C9'];
const colorOf = (name: string) => KID_COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % KID_COLORS.length];

function Kid({ x, y, name }: { x: number; y: number; name: string }) {
  return (
    <g className="pg-pop" transform={`translate(${x} ${y})`}>
      <circle r="11" fill={colorOf(name)} stroke="#2A1E14" strokeWidth="1.5" />
      <text y="4" textAnchor="middle" fontSize="11" fontWeight="800" fill="#2A1E14">
        {name[0]}
      </text>
      <text y="22" textAnchor="middle" fontSize="8" fill="#2A1E14">
        {name}
      </text>
    </g>
  );
}

export function CityWorld({ state, lang }: { state: CityState; lang: Lang }) {
  const t = T[lang];
  const red = state.car_light === 'red';
  const signColor = state.sign === 'walk' ? '#146C45' : state.sign === 'wait' ? '#B42318' : '#8a8178';
  return (
    <div className="pg-world relative">
      <svg viewBox="0 0 400 266" className="block w-full" role="img" aria-label={`Street: cars ${red ? 'stopped' : 'moving'}, sign ${state.sign}, ${state.waiting.length} waiting, ${state.crossed.length} crossed`}>
        {/* sky and school */}
        <rect width="400" height="70" fill="#d6e4ff" />
        <rect x="20" y="18" width="110" height="46" rx="4" fill="#f4e7cf" stroke="#2A1E14" strokeWidth="1.5" />
        <polygon points="14,20 75,2 136,20" fill="#B42318" stroke="#2A1E14" strokeWidth="1.5" />
        <text x="75" y="46" textAnchor="middle" fontSize="12" fontWeight="800" fill="#2A1E14">
          🏫 {t.school}
        </text>
        <rect x="150" y="36" width="40" height="28" fill="#e3daf8" stroke="#2A1E14" strokeWidth="1" />
        <rect x="290" y="26" width="34" height="38" fill="#cdeedb" stroke="#2A1E14" strokeWidth="1" />
        {/* far pavement */}
        <rect y="64" width="400" height="26" fill="#e9dcc4" />
        {state.crossed.map((n, i) => (
          <Kid key={n} x={180 + i * 30} y={74} name={n} />
        ))}
        {/* road */}
        <rect y="90" width="400" height="80" fill="#5b5f66" />
        <line x1="0" y1="130" x2="400" y2="130" stroke="#f4e7cf" strokeWidth="2" strokeDasharray="14 10" />
        {Array.from({ length: 7 }, (_, i) => (
          <rect key={i} x="176" y={94 + i * 11} width="50" height="6" fill="#fff" opacity=".9" />
        ))}
        {/* cars */}
        <g className={red ? undefined : 'pg-drive'} style={{ transition: 'transform .6s' }}>
          <text x={red ? 120 : 40} y="122" fontSize="26">
            🚗
          </text>
          <text x={red ? 70 : 280} y="160" fontSize="26" transform={red ? undefined : 'scale(-1 1) translate(-640 0)'}>
            🚕
          </text>
        </g>
        {/* traffic light */}
        <rect x="246" y="70" width="4" height="40" fill="#2A1E14" />
        <rect x="238" y="40" width="20" height="36" rx="5" fill="#2A1E14" />
        <circle cx="248" cy="51" r="6" fill={red ? '#ff3b30' : '#4a2420'} className={red ? 'pg-pop' : undefined} />
        <circle cx="248" cy="66" r="6" fill={red ? '#1f3d2a' : '#34c759'} className={red ? undefined : 'pg-pop'} />
        {/* near pavement */}
        <rect y="170" width="400" height="96" fill="#efe3cc" />
        {state.lost.map((l, i) => (
          <text key={l.id} x={12 + i * 26} y="250" fontSize="18" className="pg-pop">
            <title>{l.id}</title>
            {l.emoji}
          </text>
        ))}
        {state.waiting.map((w, i) => (
          <Kid key={w.name} x={150 + i * 28} y={186} name={w.name} />
        ))}
        {/* sign */}
        <g transform="translate(232 182)">
          <rect width="46" height="22" rx="5" fill={signColor} stroke="#2A1E14" strokeWidth="1.5" />
          <text x="23" y="15" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">
            {state.sign === 'walk' ? `🚶 ${t.walk}` : state.sign === 'wait' ? `✋ ${t.wait}` : '—'}
          </text>
        </g>
        {/* bus stop and boxes */}
        <rect x="300" y="176" width="92" height="26" rx="5" fill="#ffe3a3" stroke="#2A1E14" strokeWidth="1.2" />
        <text x="346" y="193" textAnchor="middle" fontSize="10" fontWeight="800" fill="#2A1E14">
          🚌 {t.bus} <tspan className={state.bellRings ? 'pg-ring' : undefined}>{state.bellRings ? '🔔' : '🔕'}</tspan>
        </text>
        {(['bags', 'bottles', 'toys'] as const).map((b, i) => (
          <g key={b} transform={`translate(${300 + i * 31} 208)`}>
            <rect width="28" height="30" rx="4" fill="#c99a5b" stroke="#2A1E14" strokeWidth="1" />
            <text x="14" y="13" textAnchor="middle" fontSize="7" fontWeight="800" fill="#2A1E14">
              {t[b]}
            </text>
            <text x="14" y="26" textAnchor="middle" fontSize="10" fontWeight="800" fill="#2A1E14">
              {state.boxes[b].length}
            </text>
          </g>
        ))}
      </svg>
      <div className="pointer-events-none absolute" style={{ left: '50%', top: '62%', transform: 'translate(-60%, -50%)' }} aria-hidden>
        <Tiko size={54} mood="idle" tool="none" />
      </div>
    </div>
  );
}
