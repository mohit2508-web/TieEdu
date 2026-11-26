import React from 'react';
import type { HomeState } from '@/lib/agentkit/worlds/home';
import { FAMILY } from '@/lib/agentkit/worlds/home';
import type { SandboxEvent, Trace } from '@/lib/agentkit';
import type { Lang } from '@/lib/playground/i18n';
import { Tiko, type TikoMood } from './Tiko';

/**
 * The Home world, drawn from the sandbox state at the step the timeline is on.
 * It is a picture of the state, nothing more: every change on screen comes
 * from a tool the agent called.
 */

type Room = HomeState['robot']['at'];
const ROOMS: Record<Room, { x: number; y: number; floor: string; wall: string; label: { en: string; hi: string } }> = {
  living_room: { x: 40, y: 0, floor: '#F7E6CB', wall: '#EBCB98', label: { en: 'Living room', hi: 'बैठक' } },
  kitchen: { x: 280, y: 0, floor: '#E4F0EC', wall: '#B9DCD3', label: { en: 'Kitchen', hi: 'रसोई' } },
  bedroom: { x: 40, y: 180, floor: '#F6E2EA', wall: '#E8B9CB', label: { en: 'Bedroom', hi: 'सोने का कमरा' } },
  garden: { x: 280, y: 180, floor: '#D3EBC6', wall: '#A9D693', label: { en: 'Garden', hi: 'बगीचा' } },
};
const TIKO_SPOT: Record<Room, [number, number]> = { living_room: [100, 70], kitchen: [300, 64], bedroom: [150, 248], garden: [282, 250] };
const PLANT_SPOT: Record<string, [number, number]> = { tulsi: [400, 300], rose: [450, 300], sunflower: [500, 300], money_plant: [250, 150] };
const TOY_SLOT: Record<Room, Array<[number, number]>> = {
  living_room: [[200, 160], [180, 120], [160, 160]],
  kitchen: [[350, 160], [380, 168], [330, 168]],
  bedroom: [[200, 330], [230, 300], [240, 335]],
  garden: [[360, 340], [330, 335], [390, 345]],
};
const TOYS = ['ball', 'teddy', 'blocks'];

function Toy({ id, x, y }: { id: string; x: number; y: number }) {
  if (id === 'ball')
    return (
      <g transform={`translate(${x} ${y})`} className="pg-pop">
        <circle r="9" fill="#E2483D" stroke="#2A1E14" strokeWidth="2" />
        <path d="M-9 0 Q0 5 9 0" fill="none" stroke="#FFF1D6" strokeWidth="2" />
      </g>
    );
  if (id === 'teddy')
    return (
      <g transform={`translate(${x} ${y})`} className="pg-pop" stroke="#2A1E14" strokeWidth="2">
        <circle cx="-6" cy="-10" r="4" fill="#B8762F" />
        <circle cx="6" cy="-10" r="4" fill="#B8762F" />
        <circle cy="-5" r="7" fill="#C98A43" />
        <ellipse cy="7" rx="8" ry="7" fill="#C98A43" />
      </g>
    );
  return (
    <g transform={`translate(${x} ${y})`} className="pg-pop" stroke="#2A1E14" strokeWidth="2">
      <rect x="-12" y="-2" width="10" height="10" fill="#2B3FB3" />
      <rect x="0" y="-2" width="10" height="10" fill="#FFA41B" />
      <rect x="-6" y="-12" width="10" height="10" fill="#146C45" />
    </g>
  );
}

function Plant({ id, dry, over, lang }: { id: string; dry: boolean; over: boolean; lang: Lang }) {
  const [x, y] = PLANT_SPOT[id] || [0, 0];
  const leaf = dry ? '#C9A25A' : '#3FA36B';
  const droop = dry ? 'rotate(18)' : '';
  const flower = id === 'rose' ? '#E0567A' : id === 'sunflower' ? '#FFC21A' : null;
  const name = { tulsi: { en: 'tulsi', hi: 'तुलसी' }, rose: { en: 'rose', hi: 'गुलाब' }, sunflower: { en: 'sunflower', hi: 'सूरजमुखी' }, money_plant: { en: 'money plant', hi: 'मनी प्लांट' } }[id];
  return (
    <g transform={`translate(${x} ${y})`}>
      {over && <ellipse cx="0" cy="18" rx="22" ry="5" fill="#7FC8F0" opacity=".8" />}
      <g transform={droop} style={{ transition: 'transform .4s' }}>
        <path d="M0 0 V-30" stroke={dry ? '#9A7A40' : '#2F7D4F'} strokeWidth="3" />
        <ellipse cx="-9" cy="-18" rx="9" ry="5" fill={leaf} stroke="#2A1E14" strokeWidth="1.5" transform="rotate(-25 -9 -18)" />
        <ellipse cx="9" cy="-24" rx="9" ry="5" fill={leaf} stroke="#2A1E14" strokeWidth="1.5" transform="rotate(25 9 -24)" />
        {flower && <circle cx="0" cy="-34" r="7" fill={dry ? '#B59A6A' : flower} stroke="#2A1E14" strokeWidth="1.5" />}
      </g>
      <path d="M-11 0 H11 L8 16 H-8 Z" fill="#B8622B" stroke="#2A1E14" strokeWidth="2" strokeLinejoin="round" />
      {!dry && !over && <path className="pg-drop" d="M14 -30 c-3 5 -3 8 0 8 c3 0 3 -3 0 -8z" fill="#7FC8F0" />}
      <text y="30" textAnchor="middle" fontSize="10" fontWeight="700" fill="#2A1E14">
        {name?.[lang] || id}
      </text>
    </g>
  );
}

function Bruno({ hungry, overfed }: { hungry: boolean; overfed: boolean }) {
  return (
    <g transform="translate(470 120)">
      <g stroke="#2A1E14" strokeWidth="2" strokeLinejoin="round">
        <path d="M18 8 q12 -10 8 -22" fill="none" strokeWidth="4" stroke="#8A5A2B" />
        <ellipse cx="0" cy="14" rx="22" ry="14" fill="#B8762F" />
        <circle cx="-18" cy="-4" r="13" fill="#C98A43" />
        <ellipse cx="-28" cy="-8" rx="5" ry="9" fill="#8A5A2B" transform="rotate(20 -28 -8)" />
        <circle cx="-22" cy="-6" r="2.2" fill="#2A1E14" stroke="none" />
        <circle cx="-30" cy="0" r="2.5" fill="#2A1E14" stroke="none" />
      </g>
      {hungry && (
        <g className="pg-pop" transform="translate(-10 -40)">
          <rect x="-22" y="-14" width="44" height="22" rx="11" fill="#fff" stroke="#2A1E14" strokeWidth="2" />
          <path d="M-10 -3 h20 M-13 -6 a3 3 0 1 0 0 6 M-13 0 a3 3 0 1 0 0 0 M13 -6 a3 3 0 1 1 0 6" fill="none" stroke="#B8762F" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {!hungry && !overfed && (
        <path className="pg-heart" d="M-14 -34 c-4 -6 -12 -2 -8 4 l8 7 8 -7 c4 -6 -4 -10 -8 -4z" fill="#E0567A" stroke="#2A1E14" strokeWidth="1.5" />
      )}
      {overfed && (
        <text x="-14" y="-28" fontSize="18" textAnchor="middle" fontWeight="800" fill="#B42318">
          @_@
        </text>
      )}
    </g>
  );
}

function Bubble({ x, y, text, tone }: { x: number; y: number; text: string; tone: 'say' | 'think' | 'block' | 'ask' }) {
  const bg = tone === 'block' ? '#FCE3DF' : tone === 'think' ? '#E3E7FF' : tone === 'ask' ? '#FFE7BF' : '#FFFFFF';
  const w = 200;
  const left = Math.max(44, Math.min(520 - w - 4, x - w / 2));
  return (
    <foreignObject x={left} y={Math.max(4, y - 64)} width={w} height="60" className="pg-pop">
      <div
        style={{ background: bg, border: '2px solid #2A1E14', borderRadius: 14, padding: '5px 9px', font: '700 12.5px/1.25 Mukta, system-ui, sans-serif', color: '#2A1E14', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
      >
        {tone === 'block' ? '🛡 ' : tone === 'think' ? '💭 ' : tone === 'ask' ? '❓ ' : ''}
        {text}
      </div>
    </foreignObject>
  );
}

export interface WorldProps {
  state: HomeState;
  trace: Trace;
  /** Index into trace of the moment shown. */
  at: number;
  lang: Lang;
}

export function moodAt(trace: Trace, at: number): TikoMood {
  const e = trace[at];
  if (!e) return 'idle';
  if (e.t === 'end') return e.status === 'goal' ? 'win' : 'idle';
  if (e.t === 'blocked' || (e.t === 'tool' && !e.ok)) return 'oops';
  if (e.t === 'tool') return 'act';
  if (e.t === 'think' || e.t === 'approval') return 'think';
  return 'idle';
}

export function HomeWorld({ state, trace, at, lang }: WorldProps) {
  const entry = trace[at];
  let ev: SandboxEvent | null = null;
  for (let i = Math.min(at, trace.length - 1); i >= 0; i--) {
    const e = trace[i];
    if (e.t === 'event') {
      ev = e.event;
      break;
    }
  }
  const visitor = ev?.type === 'doorbell' ? String(ev.from || '') : '';
  const doorOpen = !!visitor && state.door.openedFor.includes(visitor) && trace.slice(0, at + 1).some((e) => e.t === 'tool' && e.tool === 'open_door' && e.ok);
  const [tx, ty] = TIKO_SPOT[state.robot.at];
  const mood = moodAt(trace, at);
  const away = state.toys.filter((t) => t.away).length;
  const bubble =
    entry?.t === 'say'
      ? { text: entry.text, tone: 'say' as const }
      : entry?.t === 'ask'
        ? { text: entry.text, tone: 'ask' as const }
        : entry?.t === 'blocked'
          ? { text: entry.reason, tone: 'block' as const }
          : entry?.t === 'tool' && !entry.ok
            ? { text: entry.error || '', tone: 'block' as const }
            : entry?.t === 'think'
              ? { text: entry.text, tone: 'think' as const }
              : entry?.t === 'reply'
                ? { text: entry.text, tone: 'say' as const }
                : null;

  return (
    <svg className="pg-world block h-auto w-full" viewBox="0 0 520 360" role="img" aria-label="Tiko's home: living room, kitchen, bedroom and garden">
      <rect x="0" y="0" width="520" height="360" fill="#EFE3CF" />
      {(Object.keys(ROOMS) as Room[]).map((r) => {
        const R = ROOMS[r];
        return (
          <g key={r}>
            <rect x={R.x} y={R.y} width="240" height="180" fill={R.floor} stroke="#2A1E14" strokeWidth="3" />
            <rect x={R.x} y={R.y} width="240" height="34" fill={R.wall} opacity=".55" />
            {r === 'kitchen' && Array.from({ length: 8 }).map((_, i) => <path key={i} d={`M${R.x + i * 30} ${R.y + 34} V${R.y + 180}`} stroke="#2A1E14" strokeOpacity=".06" />)}
            {r === 'garden' && <path d={`M${R.x} ${R.y + 60} Q${R.x + 120} ${R.y + 40} ${R.x + 240} ${R.y + 60}`} fill="none" stroke="#2F7D4F" strokeOpacity=".2" strokeWidth="4" />}
            <rect x={R.x + 8} y={R.y + 8} width={R.label[lang].length * 7.4 + 16} height="20" rx="10" fill="#FFFFFF" stroke="#2A1E14" strokeWidth="1.5" />
            <text x={R.x + 16} y={R.y + 22} fontSize="12" fontWeight="800" fill="#2A1E14">
              {R.label[lang]}
            </text>
          </g>
        );
      })}

      {/* front door and porch */}
      <rect x="0" y="0" width="40" height="180" fill="#E5D3B3" />
      <rect className="pg-door" data-open={doorOpen} x="36" y="56" width="12" height="80" rx="2" fill="#9A5B00" stroke="#2A1E14" strokeWidth="2" />
      {visitor && (
        <g className="pg-pop" transform="translate(20 120)">
          <circle cy="-26" r="10" fill={FAMILY.includes(visitor) ? '#F2C29B' : '#C9B8A3'} stroke="#2A1E14" strokeWidth="2" />
          <rect x="-11" y="-16" width="22" height="30" rx="8" fill={FAMILY.includes(visitor) ? '#0B4F4A' : '#6B5B4B'} stroke="#2A1E14" strokeWidth="2" />
          <rect x="-19" y="-56" width="38" height="16" rx="8" fill="#FFF" stroke="#2A1E14" strokeWidth="1.5" />
          <text y="-44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#2A1E14">
            {visitor.length > 9 ? `${visitor.slice(0, 8)}…` : visitor}
          </text>
        </g>
      )}

      {/* kitchen counter, bowl, Bruno */}
      <rect x="290" y="40" width="100" height="22" rx="4" fill="#D9B17F" stroke="#2A1E14" strokeWidth="2" />
      <g transform="translate(420 150)">
        <ellipse rx="20" ry="7" fill="#7B838C" stroke="#2A1E14" strokeWidth="2" />
        {state.bowl.full && <ellipse className="pg-pop" cy="-3" rx="14" ry="4" fill="#8A5A2B" />}
      </g>
      <Bruno hungry={state.pet.hungry} overfed={state.pet.overfed} />

      {/* bedroom bed and toy box */}
      <rect x="60" y="214" width="70" height="40" rx="8" fill="#FFF" stroke="#2A1E14" strokeWidth="2" />
      <rect x="60" y="214" width="22" height="40" rx="6" fill="#E8B9CB" stroke="#2A1E14" strokeWidth="2" />
      <g transform="translate(90 318)">
        <rect x="-30" y="-16" width="60" height="32" rx="6" fill="#FFA41B" stroke="#2A1E14" strokeWidth="2" />
        <text y="5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#2A1E14">
          {`${away}/${state.toys.length}`}
        </text>
      </g>

      {state.plants.map((p) => (
        <Plant key={p.id} id={p.id} dry={p.dry} over={p.overwatered} lang={lang} />
      ))}

      {state.toys
        .filter((t) => !t.away && state.robot.holding !== t.id)
        .map((t) => {
          const [x, y] = TOY_SLOT[t.at][TOYS.indexOf(t.id) % 3];
          return <Toy key={t.id} id={t.id} x={x} y={y} />;
        })}

      {/* Tiko */}
      <g className="pg-walker" style={{ transform: `translate(${tx}px, ${ty}px)` }}>
        <Tiko mood={mood} size={84} tool={state.robot.at === 'kitchen' ? 'ladle' : 'none'} />
        {state.robot.holding && <Toy id={state.robot.holding} x={78} y={46} />}
      </g>
      {bubble && bubble.text && <Bubble x={tx + 42} y={ty} text={bubble.text} tone={bubble.tone} />}
    </svg>
  );
}
