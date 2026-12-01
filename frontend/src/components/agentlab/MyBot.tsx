import React from 'react';
import { BOT_COLORS, DEFAULT_BOT, type MyBotLook } from '@/lib/agentkit';

/**
 * My Bot (W2): a learner's own Tiko-style robot, drawn from parts. One SVG,
 * no images, so it is light on any phone. Cosmetic only.
 */

const INK = '#2A1E14';
/** Where each head's top edge sits, so the antenna stands on it. */
const HEAD_TOP: Record<string, number> = { 'head-pot': 34, 'head-round': 30, 'head-box': 40, 'head-tall': 24, 'head-dome': 20 };

function Star({ cx, cy, r, fill }: { cx: number; cy: number; r: number; fill: string }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
  }).join(' ');
  return <polygon points={pts} fill={fill} stroke={INK} strokeWidth={2} strokeLinejoin="round" />;
}
function Heart({ cx, cy, s, fill }: { cx: number; cy: number; s: number; fill: string }) {
  return <path d={`M${cx} ${cy + s * 0.9} C ${cx - s * 1.6} ${cy - s * 0.2}, ${cx - s * 0.7} ${cy - s * 1.3}, ${cx} ${cy - s * 0.35} C ${cx + s * 0.7} ${cy - s * 1.3}, ${cx + s * 1.6} ${cy - s * 0.2}, ${cx} ${cy + s * 0.9} Z`} fill={fill} />;
}

export function MyBot({ look = DEFAULT_BOT, size = 160, title = 'My Bot', wave = false }: { look?: MyBotLook; size?: number; title?: string; wave?: boolean }) {
  const c = BOT_COLORS[look.color] || BOT_COLORS['col-silver'];
  const screen = look.color === 'col-night' ? '#10131F' : INK;
  const glow = look.color === 'col-night' ? '#FFD36B' : '#FFFFFF';
  const top = HEAD_TOP[look.head] ?? 34;
  const stroke = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const };

  return (
    <svg width={size} height={size * 1.1} viewBox="0 0 200 220" role="img" aria-label={title} className={wave ? 'mybot mybot-wave' : 'mybot'}>
      {/* behind */}
      {look.extra === 'x-cape' && <path d="M62 128 L40 205 Q100 222 160 205 L138 128 Z" fill="#C93D73" {...stroke} />}
      {look.extra === 'x-jetpack' && (
        <g>
          <rect x="44" y="124" width="22" height="52" rx="9" fill="#9AA3AE" {...stroke} />
          <rect x="134" y="124" width="22" height="52" rx="9" fill="#9AA3AE" {...stroke} />
          <path d="M49 178 Q55 200 61 178 Z M139 178 Q145 200 151 178 Z" fill="#FFA41B" stroke="#E25D1B" strokeWidth={2} />
        </g>
      )}

      {/* feet, arms, body */}
      <rect x="66" y="186" width="26" height="16" rx="7" fill={c.shade} {...stroke} />
      <rect x="108" y="186" width="26" height="16" rx="7" fill={c.shade} {...stroke} />
      <g className="mybot-arm-left">
        <rect x="40" y="134" width="20" height="40" rx="10" fill={c.body} {...stroke} />
        <circle cx="50" cy="178" r="8" fill={c.shade} {...stroke} />
      </g>
      <g className="mybot-arm-right">
        <rect x="140" y="134" width="20" height="40" rx="10" fill={c.body} {...stroke} />
        <circle cx="150" cy="178" r="8" fill={c.shade} {...stroke} />
      </g>
      <rect x="56" y="120" width="88" height="72" rx="20" fill={c.body} {...stroke} />
      <rect x="74" y="136" width="52" height="30" rx="9" fill={c.shade} opacity={0.55} />
      <circle cx="88" cy="151" r="5" fill={c.trim} />
      <circle cx="100" cy="151" r="5" fill="#FFFFFF" stroke={INK} strokeWidth={1.5} />
      <circle cx="112" cy="151" r="5" fill={c.trim} />
      <rect x="88" y="112" width="24" height="12" rx="4" fill={c.shade} {...stroke} />

      {/* head */}
      {look.head === 'head-pot' && (
        <g>
          <rect x="48" y="44" width="104" height="72" rx="16" fill={c.body} {...stroke} />
          <ellipse cx="100" cy="44" rx="54" ry="10" fill={c.shade} {...stroke} />
          <rect x="40" y="58" width="10" height="44" rx="5" fill={c.trim} {...stroke} />
          <rect x="150" y="58" width="10" height="44" rx="5" fill={c.trim} {...stroke} />
          <circle cx="100" cy="36" r="5" fill={c.trim} {...stroke} />
        </g>
      )}
      {look.head === 'head-round' && <circle cx="100" cy="78" r="48" fill={c.body} {...stroke} />}
      {look.head === 'head-box' && <rect x="46" y="40" width="108" height="76" rx="6" fill={c.body} {...stroke} />}
      {look.head === 'head-tall' && <rect x="60" y="24" width="80" height="94" rx="24" fill={c.body} {...stroke} />}
      {look.head === 'head-dome' && (
        <g>
          <rect x="50" y="70" width="100" height="46" rx="14" fill={c.body} {...stroke} />
          <path d="M54 76 Q54 20 100 20 Q146 20 146 76 Z" fill="#CFEFFF" fillOpacity={0.55} {...stroke} />
          <path d="M70 44 Q78 30 92 27" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" fill="none" />
        </g>
      )}

      {/* face screen and eyes */}
      <rect x="64" y={look.head === 'head-dome' ? 76 : look.head === 'head-tall' ? 52 : 58} width="72" height="36" rx="12" fill={screen} />
      {(() => {
        const ey = (look.head === 'head-dome' ? 76 : look.head === 'head-tall' ? 52 : 58) + 18;
        switch (look.eyes) {
          case 'eyes-dots':
            return (
              <g fill={glow}>
                <circle cx="84" cy={ey} r="6" />
                <circle cx="116" cy={ey} r="6" />
              </g>
            );
          case 'eyes-visor':
            return <rect x="72" y={ey - 6} width="56" height="12" rx="6" fill="#4FE3FF" className="mybot-visor" />;
          case 'eyes-star':
            return (
              <g>
                <Star cx={84} cy={ey} r={9} fill="#FFD36B" />
                <Star cx={116} cy={ey} r={9} fill="#FFD36B" />
              </g>
            );
          case 'eyes-shades':
            return (
              <g>
                <rect x="70" y={ey - 8} width="26" height="15" rx="6" fill="#0B0B0F" stroke="#5A5A66" strokeWidth={2} />
                <rect x="104" y={ey - 8} width="26" height="15" rx="6" fill="#0B0B0F" stroke="#5A5A66" strokeWidth={2} />
                <path d={`M96 ${ey - 2} H104`} stroke="#5A5A66" strokeWidth={3} />
                <path d={`M74 ${ey - 4} L80 ${ey - 4}`} stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
              </g>
            );
          case 'eyes-heart':
            return (
              <g>
                <Heart cx={84} cy={ey} s={7} fill="#FF5C8A" />
                <Heart cx={116} cy={ey} s={7} fill="#FF5C8A" />
              </g>
            );
          default:
            return (
              <g fill="none" stroke={glow} strokeWidth={4} strokeLinecap="round">
                <path d={`M76 ${ey + 3} Q84 ${ey - 7} 92 ${ey + 3}`} />
                <path d={`M108 ${ey + 3} Q116 ${ey - 7} 124 ${ey + 3}`} />
              </g>
            );
        }
      })()}
      <circle cx="70" cy={(look.head === 'head-dome' ? 76 : look.head === 'head-tall' ? 52 : 58) + 46} r="4" fill="#FF9DB0" opacity={0.8} />
      <circle cx="130" cy={(look.head === 'head-dome' ? 76 : look.head === 'head-tall' ? 52 : 58) + 46} r="4" fill="#FF9DB0" opacity={0.8} />

      {/* antenna */}
      {look.antenna !== 'ant-none' && look.antenna !== 'ant-crown' && <path d={`M100 ${top} V${top - 18}`} stroke={INK} strokeWidth={3} strokeLinecap="round" />}
      {look.antenna === 'ant-leaf' && <path d={`M100 ${top - 18} Q114 ${top - 34} 124 ${top - 22} Q112 ${top - 12} 100 ${top - 18} Z`} fill="#3FAE5A" {...stroke} />}
      {look.antenna === 'ant-ball' && <circle cx="100" cy={top - 24} r="8" fill={c.trim} {...stroke} />}
      {look.antenna === 'ant-bolt' && <path d={`M104 ${top - 40} L92 ${top - 20} H101 L96 ${top - 4} L110 ${top - 26} H101 Z`} fill="#FFD23F" {...stroke} />}
      {look.antenna === 'ant-star' && <Star cx={100} cy={top - 26} r={11} fill="#FFD36B" />}
      {look.antenna === 'ant-dish' && (
        <g>
          <path d={`M84 ${top - 30} Q100 ${top - 10} 118 ${top - 30} Z`} fill="#DCE3EA" {...stroke} />
          <circle cx="101" cy={top - 30} r="3" fill={c.trim} />
        </g>
      )}
      {look.antenna === 'ant-plume' && (
        <g>
          <path d={`M100 ${top - 16} C 86 ${top - 30}, 92 ${top - 52}, 106 ${top - 58} C 100 ${top - 44}, 112 ${top - 32}, 100 ${top - 16} Z`} fill="#E0603A" {...stroke} />
          <path d={`M101 ${top - 22} C 96 ${top - 34}, 99 ${top - 46}, 105 ${top - 52}`} stroke="#FFD36B" strokeWidth={2} fill="none" />
        </g>
      )}
      {look.antenna === 'ant-peacock' && (
        <g>
          {[-34, -12, 12, 34].map((a) => (
            <g key={a} transform={`rotate(${a} 100 ${top - 16})`}>
              <path d={`M100 ${top - 16} Q 94 ${top - 40} 100 ${top - 58} Q 106 ${top - 40} 100 ${top - 16} Z`} fill="#1F8A70" stroke={INK} strokeWidth={2} />
              <circle cx="100" cy={top - 50} r="5" fill="#2B3FB3" stroke="#FFD36B" strokeWidth={2} />
            </g>
          ))}
        </g>
      )}
      {look.antenna === 'ant-crown' && <path d={`M76 ${top + 2} L80 ${top - 22} L90 ${top - 8} L100 ${top - 28} L110 ${top - 8} L120 ${top - 22} L124 ${top + 2} Z`} fill="#F6C945" {...stroke} />}

      {/* in front */}
      {look.extra === 'x-scarf' && (
        <g>
          <rect x="68" y="112" width="64" height="14" rx="7" fill="#E25D1B" {...stroke} />
          <path d="M116 124 L126 150 L112 150 L106 124 Z" fill="#E25D1B" {...stroke} />
        </g>
      )}
      {look.extra === 'x-bowtie' && <path d="M100 124 L82 114 V134 Z M100 124 L118 114 V134 Z" fill="#5B3F9E" {...stroke} />}
      {look.extra === 'x-shield' && (
        <path d="M146 150 L166 144 L186 150 Q186 176 166 188 Q146 176 146 150 Z" fill="#146C45" {...stroke} />
      )}
      {look.extra === 'x-drum' && (
        <g>
          <path d="M150 140 L58 190" stroke="#B5482A" strokeWidth={4} />
          <ellipse cx="148" cy="176" rx="20" ry="8" fill="#FFFFFF" {...stroke} />
          <path d="M128 176 V196 A20 8 0 0 0 168 196 V176" fill="#E0603A" {...stroke} />
          <path d="M132 182 L144 196 M156 182 L144 196 M156 182 L164 194" stroke="#FFD36B" strokeWidth={2.5} fill="none" />
        </g>
      )}
      {look.extra === 'x-medal' && (
        <g>
          <path d="M92 122 L100 146 L108 122" fill="none" stroke="#2B3FB3" strokeWidth={6} />
          <circle cx="100" cy="156" r="11" fill="#F6C945" {...stroke} />
          <path d="M100 150 l2.5 5 5.5 0.8 -4 3.9 1 5.5 -5 -2.6 -5 2.6 1 -5.5 -4 -3.9 5.5 -0.8 Z" fill="#C99A2E" />
        </g>
      )}
      {look.extra === 'x-flower' && (
        <g transform={`translate(${look.head === 'head-tall' ? 132 : 140} ${top + 14})`}>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="0" cy="-8" rx="5" ry="8" fill="#FF8FB1" transform={`rotate(${a})`} stroke={INK} strokeWidth={1.5} />
          ))}
          <circle r="5" fill="#FFD23F" stroke={INK} strokeWidth={1.5} />
        </g>
      )}
    </svg>
  );
}
