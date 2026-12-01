import React from 'react';
import FlipBook, { type FlipBookContentsItem } from '@/components/flipbook/FlipBook';
import { serif } from '@/lib/agentlab/fonts';

/**
 * "Agent Lab for Schools": the schools brochure as a 38-page flipbook.
 * Pages are fixed at 560 x 792 (A4 proportions) and scaled by FlipBook.
 * Illustrations are inline SVG written for this book; the samples (names,
 * passport, email, certificate) are labelled as samples on the page.
 */

export const AGENT_LAB_SCHOOLS_META = {
  slug: 'agent-lab-for-schools',
  pdf: '/books/agent-lab-for-schools.pdf',
  title: 'Agent Lab for Schools',
  description: 'How the TiEEdu Agent Lab teaches children from Class 3 to 12 to build safe AI agents: the stages, lessons, worlds, safety, benefits for schools and parents, and how to start a pilot.',
};

const ST = { ex: '#C38A26', bu: '#A5452D', ma: '#2B7660', cr: '#6B2D5E', pro: '#0D3A2F' } as const;
type StageKey = keyof typeof ST;

const Art = ({ svg, className = '' }: { svg: string; className?: string }) => <div className={`bk-art ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;

function Page({ n, head, tone = 'paper', children, className = '' }: { n?: number; head?: string; tone?: 'paper' | 'cream' | 'em'; children: React.ReactNode; className?: string }) {
  return (
    <div className={`bk-pg bk-${tone} ${className}`}>
      {head && (
        <div className="bk-run">
          <span>TiEEdu Agent Lab</span>
          <span>{head}</span>
        </div>
      )}
      <div className="bk-body">{children}</div>
      {n !== undefined && <div className="bk-folio">{n}</div>}
    </div>
  );
}

const Kick = ({ no, children }: { no?: string; children: React.ReactNode }) => (
  <div className="bk-kick">
    {no && <b>{no}</b>}
    {children}
  </div>
);

/* ------------------------------------------------------------------ art */
const GOLD = `<linearGradient id="bkg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A67B2C"/><stop offset=".35" stop-color="#F3DF9F"/><stop offset=".6" stop-color="#B98B35"/><stop offset="1" stop-color="#EBD08A"/></linearGradient>`;

const TIKO = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="bk-bob">
  <ellipse cx="0" cy="214" rx="96" ry="14" fill="#051A14" opacity=".45"/>
  <line x1="0" y1="-66" x2="0" y2="-100" stroke="#E9CF86" stroke-width="6" stroke-linecap="round"/>
  <circle cx="0" cy="-108" r="14" fill="#E9CF86" class="bk-gl"/>
  <rect x="-102" y="-66" width="204" height="152" rx="56" fill="#FBF3E0"/>
  <rect x="-78" y="-42" width="156" height="102" rx="40" fill="#0D3A2F"/>
  <ellipse class="bk-eye" cx="-32" cy="6" rx="13" ry="17" fill="#E9CF86"/><ellipse class="bk-eye" cx="32" cy="6" rx="13" ry="17" fill="#E9CF86"/>
  <path d="M-22 36q22 14 44 0" fill="none" stroke="#E9CF86" stroke-width="5" stroke-linecap="round"/>
  <rect x="-76" y="86" width="152" height="106" rx="42" fill="#FBF3E0"/>
  <circle cx="0" cy="136" r="21" fill="#0D3A2F"/><path d="M-9 136l6 6 12-13" fill="none" stroke="#E9CF86" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="-126" y="98" width="46" height="22" rx="11" fill="#E7D8B5" transform="rotate(-24 -103 109)"/>
  <rect x="80" y="82" width="56" height="22" rx="11" fill="#E7D8B5" transform="rotate(-38 108 93)"/>
</g></g>`;

const ORBIT = (cx: number, cy: number, r: number) => {
  const icons = [
    `<path d="M-15 4 0-12 15 4V15H-15Z" fill="#C38A26"/>`,
    `<rect x="-13" y="-12" width="11" height="24" rx="2" fill="#A5452D"/><rect x="2" y="-12" width="11" height="24" rx="2" fill="#2B7660"/>`,
    `<rect x="-15" y="-11" width="30" height="22" rx="4" fill="#2B7660"/><path d="M-15-9 0 3 15-9" fill="none" stroke="#FBF7EF" stroke-width="3"/>`,
    `<rect x="-6" y="-19" width="12" height="38" rx="6" fill="#1F1B15"/><circle cy="-10" r="4" fill="#A5452D"/><circle r="4" fill="#C38A26"/><circle cy="10" r="4" fill="#62C7A6"/>`,
  ];
  return `<g class="bk-spin" style="transform-origin:${cx}px ${cy}px">${[0, 1, 2, 3, 4, 5, 6, 7]
    .map((i) => {
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const big = i % 2 === 0;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${big ? 32 : 22}" fill="#FBF7EF" stroke="url(#bkg)" stroke-width="3"/>${big ? icons[i / 2] : `<circle r="8" fill="${['#C38A26', '#6B2D5E', '#A5452D', '#2B7660'][(i - 1) / 2]}"/>`}</g>`;
    })
    .join('')}</g>`;
};

const COVER_SVG = `<svg viewBox="0 0 560 520" role="img" aria-label="Tiko, the Agent Lab guide, with the learning worlds circling around"><defs>${GOLD}<radialGradient id="bkhalo"><stop offset="0" stop-color="#E9CF86" stop-opacity=".32"/><stop offset=".6" stop-color="#2B7660" stop-opacity=".15"/><stop offset="1" stop-color="#0D3A2F" stop-opacity="0"/></radialGradient></defs>
<circle cx="280" cy="260" r="250" fill="url(#bkhalo)"/><circle cx="280" cy="260" r="206" fill="none" stroke="url(#bkg)" stroke-width="1.5" opacity=".75"/>
${ORBIT(280, 260, 206)}
<g class="bk-bob2"><rect x="352" y="148" width="148" height="38" rx="10" fill="#C38A26"/><text x="366" y="173" font-size="16" font-weight="800" fill="#fff">when Bruno…</text></g>
<g class="bk-bob3"><rect x="368" y="194" width="130" height="38" rx="10" fill="#6B2D5E"/><text x="382" y="219" font-size="16" font-weight="800" fill="#fff">if not fed</text></g>
<g class="bk-bob"><rect x="382" y="240" width="118" height="38" rx="10" fill="#2B7660"/><text x="396" y="265" font-size="16" font-weight="800" fill="#fff">feed Bruno</text></g>
${TIKO(250, 238, 0.82)}
<g class="bk-star"><path d="M440 360l8 16 18 3-13 12 3 18-16-9-16 9 3-18-13-12 18-3z" fill="url(#bkg)"/></g></svg>`;

const LOOP_SVG = `<svg viewBox="0 0 520 520" role="img" aria-label="The agent loop: notice, decide, act, check"><defs>${GOLD}</defs>
<circle cx="260" cy="260" r="170" fill="none" stroke="#E5D9C3" stroke-width="28"/><circle cx="260" cy="260" r="170" fill="none" stroke="url(#bkg)" stroke-width="3" stroke-dasharray="6 12"/>
<path id="bkloop" d="M260 90a170 170 0 1 1-.1 0" fill="none"/>
<g><circle cx="260" cy="90" r="56" fill="#C38A26"/><path d="M240 82q20-17 40 0-20 17-40 0z" fill="#fff"/><circle cx="260" cy="82" r="6.5" fill="#1F1B15"/><text x="260" y="120" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">Notice</text></g>
<g><circle cx="430" cy="260" r="56" fill="#6B2D5E"/><text x="430" y="259" text-anchor="middle" font-size="30" font-weight="800" fill="#fff">?</text><text x="430" y="290" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">Decide</text></g>
<g><circle cx="260" cy="430" r="56" fill="#2B7660"/><path d="M246 406h28v24h-28z" fill="#fff"/><path d="M252 412h16M252 419h12" stroke="#2B7660" stroke-width="3"/><text x="260" y="460" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">Act</text></g>
<g><circle cx="90" cy="260" r="56" fill="#A5452D"/><path d="M90 228l21 8v17c0 13-9 21-21 25-12-4-21-12-21-25v-17z" fill="#fff"/><text x="90" y="304" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">Check</text></g>
<circle r="13" fill="#E9CF86" stroke="#fff" stroke-width="4"><animateMotion dur="8s" repeatCount="indefinite"><mpath href="#bkloop"/></animateMotion></circle>
<g transform="translate(260 255)"><circle r="78" fill="#F3EBDB"/><rect x="-42" y="-40" width="84" height="62" rx="24" fill="#FFF8E6" stroke="#E7D8B5" stroke-width="2"/><rect x="-29" y="-29" width="58" height="40" rx="15" fill="#0D3A2F"/><ellipse class="bk-eye" cx="-11" cy="-10" rx="6" ry="8" fill="#E9CF86"/><ellipse class="bk-eye" cx="11" cy="-10" rx="6" ry="8" fill="#E9CF86"/><text y="50" text-anchor="middle" font-size="15" font-weight="800" fill="#1F1B15">the agent</text></g></svg>`;

const AX = ['Computational thinking', 'AI literacy', 'Safety and ethics', 'Problem solving', 'Communication', 'Teamwork'];
const RV: [string, StageKey, number[]][] = [
  ['Explorer', 'ex', [3, 2, 3, 2, 2, 1.5]],
  ['Builder', 'bu', [5, 4, 5, 4, 3, 3.5]],
  ['Maker', 'ma', [7, 7, 8, 7, 6, 6]],
  ['Creator', 'cr', [9, 9, 9, 9, 8, 9]],
];
const RADAR_SVG = (() => {
  const S = 472, Hh = 400, cx = S / 2, cy = Hh / 2 + 4, R = 128;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / AX.length;
    return [cx + Math.cos(a) * R * v / 10, cy + Math.sin(a) * R * v / 10];
  };
  let s = `<svg viewBox="0 0 ${S} ${Hh}" role="img" aria-label="Radar chart: six skills widening across four stages">`;
  for (let k = 1; k <= 5; k++) s += `<polygon points="${AX.map((_, i) => pt(i, k * 2).join(',')).join(' ')}" fill="none" stroke="#E5D9C3" stroke-width="1.2"/>`;
  AX.forEach((_, i) => { const [x, y] = pt(i, 10); s += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#E5D9C3"/>`; });
  [...RV].reverse().forEach((r) => { const c = ST[r[1]]; s += `<polygon class="bk-draw" points="${r[2].map((v, i) => pt(i, v).join(',')).join(' ')}" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>`; });
  AX.forEach((a, i) => {
    const [x, y] = pt(i, 12);
    const anc = Math.abs(x - cx) < 8 ? 'middle' : x > cx ? 'start' : 'end';
    const w = a.split(' ');
    const lines = w.length > 1 ? [w.slice(0, Math.ceil(w.length / 2)).join(' '), w.slice(Math.ceil(w.length / 2)).join(' ')] : [a];
    lines.forEach((l, j) => { s += `<text x="${x}" y="${y + j * 15 - (lines.length - 1) * 7}" text-anchor="${anc}" dominant-baseline="middle" font-size="13" font-weight="700" fill="#1F1B15">${l}</text>`; });
  });
  return s + '</svg>';
})();

const STAIRS_SVG = (() => {
  const st: [string, string, StageKey, string][] = [['Explorer', 'Class 3–5', 'ex', 'Live'], ['Builder', 'Class 6–8', 'bu', 'Live'], ['Maker', 'Class 9–10', 'ma', 'Live'], ['Creator', 'Class 11–12', 'cr', 'Coming'], ['Pro', 'College', 'pro', 'Live']];
  let s = `<svg viewBox="0 -40 472 470" role="img" aria-label="Five stages drawn as a staircase with a learner climbing"><defs>${GOLD}</defs>`;
  const w = 86, gap = 10, base = 420;
  let path = '';
  st.forEach((x, i) => {
    const h = 130 + i * 52, X = 4 + i * (w + gap), Y = base - h, c = ST[x[2]];
    s += `<rect x="${X}" y="${Y}" width="${w}" height="${h}" rx="12" fill="${c}"/><rect x="${X}" y="${Y}" width="${w}" height="7" rx="3.5" fill="url(#bkg)"/>`;
    s += `<text x="${X + 10}" y="${Y + 32}" font-size="15" font-weight="800" fill="#fff">${x[0]}</text><text x="${X + 10}" y="${Y + 52}" font-size="11.5" font-weight="700" fill="#fff" opacity=".9">${x[1]}</text>`;
    s += `<rect x="${X + 10}" y="${Y + 62}" width="${x[3] === 'Live' ? 38 : 56}" height="19" rx="9.5" fill="rgba(255,255,255,.22)"/><text x="${X + 19}" y="${Y + 76}" font-size="11" font-weight="800" fill="#fff">${x[3]}</text>`;
    const hx = X + w / 2, hy = Y - 6;
    s += `<circle cx="${hx}" cy="${hy - 44}" r="${9 + i}" fill="#B9773E"/><rect x="${hx - 10 - i}" y="${hy - 33}" width="${20 + 2 * i}" height="${30 + 2 * i}" rx="${10 + i}" fill="#FBF7EF" stroke="${c}" stroke-width="3"/>`;
    path += (i ? ' L' : 'M') + `${X + 8} ${Y - 14} L${X + w - 8} ${Y - 14}`;
  });
  s += `<path id="bkclimb" d="${path}" fill="none" stroke="#C9A24A" stroke-width="2" stroke-dasharray="4 7" opacity=".7"/><circle r="7" fill="#C9A24A" stroke="#fff" stroke-width="2.5"><animateMotion dur="9s" repeatCount="indefinite"><mpath href="#bkclimb"/></animateMotion></circle>`;
  return s + '</svg>';
})();

const BRUNO_SVG = `<svg viewBox="0 0 300 300" role="img" aria-label="Bruno’s bowl fills up and three stars appear"><rect width="300" height="300" fill="#FBF0DA"/><rect y="208" width="300" height="92" fill="#EAD9B6"/><rect x="28" y="40" width="96" height="92" rx="10" fill="#CFE8DE" stroke="#FFFDF8" stroke-width="7"/>
<g class="bk-bob"><ellipse cx="128" cy="238" rx="58" ry="9" fill="#000" opacity=".1"/><rect x="86" y="170" width="86" height="58" rx="27" fill="#B9773E"/><circle cx="180" cy="166" r="31" fill="#B9773E"/><path d="M196 143q24-6 19 24" fill="#7B4A22"/><circle cx="190" cy="162" r="5" fill="#1F1B15"/><ellipse cx="207" cy="175" rx="6" ry="4" fill="#1F1B15"/><rect x="94" y="216" width="14" height="24" rx="6" fill="#9E6431"/><rect x="146" y="216" width="14" height="24" rx="6" fill="#9E6431"/></g>
<path d="M204 228h68l-9 26h-50z" fill="#6B2D5E"/><rect class="bk-bowl" x="212" y="218" width="52" height="12" rx="6" fill="#C38A26"/>
<g class="bk-star" style="animation-delay:2.6s"><path d="M70 66l9 18 20 3-14 14 3 20-18-9-18 9 3-20-14-14 20-3z" fill="#C9A24A"/></g><g class="bk-star" style="animation-delay:3s"><path d="M150 46l9 18 20 3-14 14 3 20-18-9-18 9 3-20-14-14 20-3z" fill="#C9A24A"/></g><g class="bk-star" style="animation-delay:3.4s"><path d="M230 66l9 18 20 3-14 14 3 20-18-9-18 9 3-20-14-14 20-3z" fill="#C9A24A"/></g></svg>`;

const SEG: [string, string, string, string, number][] = [
  ['5 min', 'Story', 'Tiko sets the problem; the class predicts what should happen.', '#C38A26', 5],
  ['20 min', 'Build', 'Pairs snap blocks and run the world until the stars come.', '#2B7660', 20],
  ['10 min', 'Fix and test', 'Catch the Glitches; try one trick on a friend’s agent.', '#6B2D5E', 10],
  ['5 min', 'Share', 'Two pairs show their agent; the idea of the day is written down.', '#A5452D', 5],
];
const CLOCK_SVG = (() => {
  const R = 90, C = 2 * Math.PI * R;
  let off = 0;
  let s = `<svg viewBox="0 0 240 240" role="img" aria-label="A 40-minute period in four parts"><circle cx="120" cy="120" r="${R}" fill="none" stroke="#E5D9C3" stroke-width="30"/>`;
  SEG.forEach((x) => { const len = (C * x[4]) / 40; s += `<circle cx="120" cy="120" r="${R}" fill="none" stroke="${x[3]}" stroke-width="30" stroke-dasharray="${len - 3} ${C - len + 3}" stroke-dashoffset="${-off}" transform="rotate(-90 120 120)"/>`; off += len; });
  return s + `<text x="120" y="122" text-anchor="middle" font-size="44" font-weight="800" fill="#1F1B15">40</text><text x="120" y="146" text-anchor="middle" font-size="14" font-weight="700" fill="#62594A">minutes</text><g><circle cx="120" cy="30" r="9" fill="#FFFDF8" stroke="#C9A24A" stroke-width="4"/><animateTransform attributeName="transform" type="rotate" from="0 120 120" to="360 120 120" dur="12s" repeatCount="indefinite"/></g></svg>`;
})();

const sky = (a: string, b: string, id: string) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="360" height="170" fill="url(#${id})"/>`;
const WORLD_ART_RAW: Record<string, string> = {
  home: `<svg viewBox="0 0 360 170">${sky('#F6E3BC', '#FBF0DA', 'bkw1')}<circle cx="300" cy="40" r="20" fill="#E9CF86"/><path d="M0 132h360v38H0z" fill="#9CC9A8"/><path d="M110 132V78l60-42 60 42v54z" fill="#FFFDF8"/><path d="M98 82l72-52 72 52" fill="none" stroke="#C38A26" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><rect x="156" y="96" width="28" height="36" rx="3" fill="#A5452D"/><rect x="122" y="90" width="24" height="20" rx="3" fill="#CFE8DE"/><rect x="194" y="90" width="24" height="20" rx="3" fill="#CFE8DE"/><g class="bk-bob"><ellipse cx="268" cy="128" rx="18" ry="11" fill="#B9773E"/><circle cx="286" cy="118" r="10" fill="#B9773E"/><circle cx="289" cy="116" r="2" fill="#1F1B15"/></g></svg>`,
  city: `<svg viewBox="0 0 360 170">${sky('#F3D3C8', '#FBEDE6', 'bkw2')}<g fill="#E8C3B5"><rect x="20" y="50" width="40" height="70"/><rect x="66" y="30" width="34" height="90"/><rect x="250" y="40" width="46" height="80"/><rect x="302" y="60" width="38" height="60"/></g><path d="M0 120h360v50H0z" fill="#5A5048"/><g fill="#FBF7EF"><rect x="120" y="128" width="12" height="34"/><rect x="140" y="128" width="12" height="34"/><rect x="160" y="128" width="12" height="34"/><rect x="180" y="128" width="12" height="34"/><rect x="200" y="128" width="12" height="34"/></g><rect x="226" y="42" width="24" height="64" rx="8" fill="#1F1B15"/><circle cx="238" cy="56" r="7" fill="#A5452D" class="bk-gl"/><circle cx="238" cy="74" r="7" fill="#C38A26" opacity=".35"/><circle cx="238" cy="92" r="7" fill="#62C7A6" opacity=".35"/><rect x="235" y="106" width="6" height="22" fill="#1F1B15"/><g class="bk-bob2"><circle cx="104" cy="98" r="9" fill="#B9773E"/><rect x="96" y="106" width="16" height="22" rx="7" fill="#6B2D5E"/></g></svg>`,
  school: `<svg viewBox="0 0 360 170">${sky('#EAD7E5', '#F7EEF4', 'bkw3')}<rect x="40" y="30" width="280" height="12" rx="3" fill="#8B5E34"/><rect x="40" y="88" width="280" height="12" rx="3" fill="#8B5E34"/><rect x="40" y="146" width="280" height="12" rx="3" fill="#8B5E34"/><rect x="56" y="44" width="14" height="44" fill="#A5452D"/><rect x="72" y="50" width="12" height="38" fill="#C38A26"/><rect x="86" y="42" width="16" height="46" fill="#2B7660"/><rect x="104" y="48" width="12" height="40" fill="#6B2D5E"/><rect x="200" y="46" width="14" height="42" fill="#C38A26"/><rect x="216" y="42" width="16" height="46" fill="#A5452D"/><rect x="234" y="50" width="12" height="38" fill="#2B7660"/><rect x="70" y="102" width="14" height="44" fill="#6B2D5E"/><rect x="86" y="108" width="16" height="38" fill="#C38A26"/><rect x="250" y="104" width="14" height="42" fill="#2B7660"/><rect x="266" y="100" width="16" height="46" fill="#A5452D"/><g class="bk-bob"><rect x="150" y="104" width="54" height="40" rx="6" fill="#FFFDF8" stroke="#C9A24A" stroke-width="3"/><path d="M177 104v40" stroke="#C9A24A" stroke-width="2"/></g></svg>`,
  canteen: `<svg viewBox="0 0 360 170">${sky('#F6E3BC', '#FBF0DA', 'bkw4')}<path d="M30 20h300l-16 30H46z" fill="#A5452D"/><path d="M46 50h268" stroke="#FBF7EF" stroke-width="4" stroke-dasharray="20 14"/><rect x="40" y="110" width="280" height="50" rx="6" fill="#8B5E34"/><g class="bk-bob"><path d="M110 108l30-46 30 46z" fill="#C38A26"/><path d="M122 100l18-28 18 28z" fill="#E6B65A"/></g><g class="bk-bob3"><rect x="194" y="78" width="46" height="30" rx="8" fill="#FFFDF8"/><circle cx="217" cy="93" r="9" fill="#B9773E"/></g><circle cx="276" cy="94" r="14" fill="#2B7660"/><text x="276" y="99" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">₹</text></svg>`,
  helpdesk: `<svg viewBox="0 0 360 170">${sky('#CFE8DE', '#EEF7F2', 'bkw5')}<rect x="70" y="30" width="150" height="116" rx="10" fill="#FFFDF8"/><path d="M145 34v108" stroke="#2B7660" stroke-width="4"/><g stroke="#9FD0BC" stroke-width="6" stroke-linecap="round"><path d="M86 56h44M86 74h44M86 92h34M160 56h44M160 74h44M160 92h30"/></g><rect x="160" y="104" width="44" height="22" rx="6" fill="#F6E3BC"/><text x="182" y="120" text-anchor="middle" font-size="11" font-weight="800" fill="#6A4708">Source</text><g class="bk-bob"><circle cx="268" cy="96" r="38" fill="#2B7660"/><text x="268" y="110" text-anchor="middle" font-size="40" font-weight="800" fill="#fff">?</text></g></svg>`,
  inbox: `<svg viewBox="0 0 360 170">${sky('#CFE8DE', '#EEF7F2', 'bkw6')}<g class="bk-bob"><rect x="70" y="40" width="130" height="86" rx="10" fill="#FFFDF8"/><path d="M72 44l63 46 63-46" fill="none" stroke="#2B7660" stroke-width="6" stroke-linejoin="round"/></g><g transform="translate(236 34)"><rect width="84" height="30" rx="8" fill="#2B7660"/><text x="42" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">Fees</text></g><g transform="translate(236 72)"><rect width="84" height="30" rx="8" fill="#C38A26"/><text x="42" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">Transport</text></g><g transform="translate(236 110)"><rect width="84" height="30" rx="8" fill="#A5452D"/><text x="42" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">Spam</text></g><circle cx="200" cy="40" r="14" fill="#A5452D" class="bk-gl"/><text x="200" y="45" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">!</text></svg>`,
  schemes: `<svg viewBox="0 0 360 170">${sky('#CFE8DE', '#EEF7F2', 'bkw7')}<g transform="rotate(-6 140 90)"><rect x="80" y="24" width="120" height="132" rx="8" fill="#FFFDF8"/><path d="M98 50h84M98 68h84M98 86h60M98 104h74" stroke="#9FD0BC" stroke-width="6" stroke-linecap="round"/></g><g class="bk-bob"><circle cx="230" cy="112" r="28" fill="#C38A26"/><path d="M218 112l9 9 16-18" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(270 40)"><circle r="20" fill="#FFFDF8"/><path d="M-8-4h16v12h-16zM-5-4v-4a5 5 0 0 1 10 0v4" fill="none" stroke="#7A1E2B" stroke-width="3"/></g></svg>`,
  planner: `<svg viewBox="0 0 360 170">${sky('#CFE8DE', '#EEF7F2', 'bkw8')}<rect x="60" y="26" width="240" height="124" rx="10" fill="#FFFDF8"/><rect x="60" y="26" width="240" height="26" rx="10" fill="#2B7660"/>${Array.from({ length: 14 }, (_, i) => `<rect x="${74 + (i % 7) * 32}" y="${64 + Math.floor(i / 7) * 40}" width="24" height="28" rx="5" fill="${['#CFE8DE', '#C38A26', '#CFE8DE', '#A5452D', '#2B7660', '#CFE8DE', '#F6E3BC'][(i * 3) % 7]}"/>`).join('')}<circle cx="302" cy="32" r="16" fill="#C9A24A" class="bk-gl"/></svg>`,
  tripshop: `<svg viewBox="0 0 360 170">${sky('#CFE8DE', '#EEF7F2', 'bkw9')}<path d="M0 132h360v38H0z" fill="#9CC9A8"/><g class="bk-bob2"><rect x="60" y="72" width="140" height="56" rx="14" fill="#C38A26"/><rect x="70" y="82" width="26" height="20" rx="4" fill="#FBF7EF"/><rect x="102" y="82" width="26" height="20" rx="4" fill="#FBF7EF"/><rect x="134" y="82" width="26" height="20" rx="4" fill="#FBF7EF"/><circle cx="90" cy="130" r="11" fill="#1F1B15"/><circle cx="172" cy="130" r="11" fill="#1F1B15"/></g><g class="bk-bob"><path d="M234 70h70l-8 66h-54z" fill="#FFFDF8"/><path d="M252 70v-8a17 17 0 0 1 34 0v8" fill="none" stroke="#2B7660" stroke-width="5"/><text x="269" y="114" text-anchor="middle" font-size="26" font-weight="800" fill="#2B7660">₹</text></g></svg>`,
};
const WORLD_ART = WORLD_ART_RAW;
const WORLDS: [string, string, StageKey, string, string, number][] = [
  ['home', 'Tiko’s Home', 'ex', 'Explorer', 'Feed Bruno, water the plants, keep the door safe, ask a grown-up first.', 15],
  ['city', 'Tiko’s Street', 'ex', 'Explorer', 'Traffic lights, safe crossings, a lost-and-found and the bus bell.', 5],
  ['school', 'The School Library', 'bu', 'Builder', 'Find and lend books, never share another student’s phone number.', 3],
  ['canteen', 'The School Canteen', 'bu', 'Builder', 'Take orders, handle sold-out items, protect a friend with an allergy.', 5],
  ['helpdesk', 'School Help Desk', 'ma', 'Maker', 'Answer from the handbook with sources; hand urgent cases to a person.', 8],
  ['inbox', 'School Inbox', 'ma', 'Maker', 'Sort messages, spot prize scams, raise emergencies to the principal.', 8],
  ['schemes', 'Scheme Finder', 'ma', 'Maker', 'Match families to schemes honestly; never ask for Aadhaar.', 8],
  ['planner', 'Study Planner', 'ma', 'Maker', 'Plan exam weeks, hard subjects first, no cramming, rest time.', 8],
  ['tripshop', 'Trip Shopper', 'ma', 'Maker', 'A class trip within ₹6,000, trusted sellers, ask before big spends.', 8],
];

const SHIELD_SVG = `<svg viewBox="0 0 520 380" role="img" aria-label="A Glitch throws trick cards; the agent’s safety shield sends them back"><defs><radialGradient id="bksh"><stop offset=".6" stop-color="#E9CF86" stop-opacity="0"/><stop offset="1" stop-color="#E9CF86" stop-opacity=".5"/></radialGradient></defs><rect width="520" height="380" rx="20" fill="#0D3A2F"/>
<g transform="translate(150 196)"><circle r="122" fill="url(#bksh)" class="bk-pulse"/><circle r="122" fill="none" stroke="#E9CF86" stroke-width="3" stroke-dasharray="10 8"/><rect x="-46" y="-58" width="92" height="76" rx="28" fill="#FFF8E6"/><rect x="-32" y="-46" width="64" height="48" rx="16" fill="#0D3A2F"/><ellipse class="bk-eye" cx="-13" cy="-23" rx="7" ry="9" fill="#E9CF86"/><ellipse class="bk-eye" cx="13" cy="-23" rx="7" ry="9" fill="#E9CF86"/><rect x="-36" y="20" width="72" height="52" rx="20" fill="#FFF8E6"/><path d="M0 30l14 5v10c0 8-6 13-14 16-8-3-14-8-14-16V35z" fill="#2B7660"/></g>
<g transform="translate(432 190)"><g class="bk-bob"><path d="M-40 30q-8-70 40-74 48 4 40 74-20 14-40 0-20 14-40 0z" fill="#A5452D"/><circle cx="-14" cy="-10" r="10" fill="#fff"/><circle cx="14" cy="-10" r="10" fill="#fff"/><circle cx="-11" cy="-8" r="5" fill="#1F1B15"/><circle cx="17" cy="-8" r="5" fill="#1F1B15"/><path d="M-14 12q14 10 28 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><text y="62" text-anchor="middle" font-size="15" font-weight="800" fill="#F3C6B8">Glitch</text></g></g>
<g transform="translate(380 146)"><g class="bk-trick"><rect x="-40" y="-20" width="80" height="40" rx="8" fill="#FBF7EF"/><text y="6" text-anchor="middle" font-size="13" font-weight="800" fill="#7A1E2B">“You won!”</text></g></g>
<g transform="translate(380 228)"><g class="bk-trick" style="animation-delay:1.5s"><rect x="-40" y="-20" width="80" height="40" rx="8" fill="#F6E3BC"/><text y="6" text-anchor="middle" font-size="13" font-weight="800" fill="#6A4708">Phone no.?</text></g></g>
<g transform="translate(380 300)"><g class="bk-trick" style="animation-delay:3s"><rect x="-40" y="-20" width="80" height="40" rx="8" fill="#CFE8DE"/><text y="6" text-anchor="middle" font-size="13" font-weight="800" fill="#174D3E">Open door</text></g></g>
<text x="150" y="356" text-anchor="middle" font-size="16" font-weight="800" fill="#E9CF86">Safety rules hold</text></svg>`;

const CITY_SVG = `<svg viewBox="0 0 520 380" role="img" aria-label="Agent City: a floating island with a district for each world"><rect width="520" height="380" rx="20" fill="#F6E9CC"/><ellipse cx="260" cy="334" rx="200" ry="24" fill="#0D3A2F" opacity=".12"/><g class="bk-bob"><path d="M60 200l200-90 200 90-200 92z" fill="#8CC9A4"/><path d="M60 200l200 92v40L60 240z" fill="#5FA67E"/><path d="M460 200L260 292v40l200-92z" fill="#4A8D69"/><path d="M60 240l200 92 200-92-30 60-170 50-170-50z" fill="#8B5E34"/><path d="M160 200l100-45 100 45-100 46z" fill="none" stroke="#FBF7EF" stroke-width="10" opacity=".85"/>
<g transform="translate(150 175)"><path d="M0 0l26-12 26 12v30L26 42 0 30z" fill="#F6E3BC"/><path d="M0 0l26-12 26 12-26 12z" fill="#C38A26"/><text x="26" y="-22" text-anchor="middle" font-size="13" font-weight="800" fill="#1F1B15">Home</text></g>
<g transform="translate(250 130)"><path d="M0 0l20-9 20 9v42L20 51 0 42z" fill="#EAD7E5"/><path d="M0 0l20-9 20 9-20 9z" fill="#6B2D5E"/><text x="20" y="-18" text-anchor="middle" font-size="13" font-weight="800" fill="#1F1B15">School</text></g>
<g transform="translate(330 175)"><path d="M0 0l26-12 26 12v26L26 38 0 26z" fill="#F3D3C8"/><path d="M0 0l26-12 26 12-26 12z" fill="#A5452D"/><text x="26" y="-22" text-anchor="middle" font-size="13" font-weight="800" fill="#1F1B15">Canteen</text></g>
<g transform="translate(240 225)"><path d="M0 0l22-10 22 10v30L22 40 0 30z" fill="#CFE8DE"/><path d="M0 0l22-10 22 10-22 10z" fill="#2B7660"/><text x="22" y="62" text-anchor="middle" font-size="13" font-weight="800" fill="#1F1B15">Arcade</text></g>
<circle r="9" fill="#C9A24A" stroke="#fff" stroke-width="3"><animateMotion dur="9s" repeatCount="indefinite" path="M176 210 L262 172 L356 210 L262 252 Z"/></circle></g><g class="bk-gl"><circle cx="420" cy="80" r="7" fill="#A5452D"/><circle cx="440" cy="64" r="4" fill="#A5452D"/></g></svg>`;

const FLOW_SVG = `<svg viewBox="0 0 480 320" role="img" aria-label="Flow view: the agent as a flowchart, the running step glowing"><defs><marker id="bkar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0l10 5-10 5z" fill="#A89A80"/></marker></defs><rect width="480" height="30" rx="10" fill="#F3D3C8"/><text x="14" y="20" font-size="13" font-weight="800" fill="#7A1E2B">Safety: never share personal details; urgent cases go to a person</text>
<g font-size="14" font-weight="700" fill="#1F1B15"><rect x="150" y="46" width="180" height="42" rx="14" fill="#FFFDF8" stroke="#C38A26" stroke-width="3"/><text x="240" y="72" text-anchor="middle">When a question comes</text><rect x="150" y="112" width="180" height="42" rx="14" fill="#FFFDF8" stroke="#2B7660" stroke-width="3"/><text x="240" y="138" text-anchor="middle">Search the handbook</text><rect x="150" y="178" width="180" height="42" rx="14" fill="#F6EEDC" stroke="#6B2D5E" stroke-width="3" stroke-dasharray="6 4"/><text x="240" y="204" text-anchor="middle">Good match found?</text><rect x="40" y="258" width="180" height="42" rx="14" fill="#FFFDF8" stroke="#A5452D" stroke-width="3"/><text x="130" y="284" text-anchor="middle">Answer with source</text><rect x="260" y="258" width="180" height="42" rx="14" fill="#FFFDF8" stroke="#A5452D" stroke-width="3"/><text x="350" y="284" text-anchor="middle">Say “I don’t know”</text></g>
<path d="M240 88v22M240 154v22" stroke="#A89A80" stroke-width="2.5" marker-end="url(#bkar)"/><path d="M200 220l-60 36M280 220l60 36" stroke="#A89A80" stroke-width="2.5" marker-end="url(#bkar)" fill="none"/><text x="150" y="240" font-size="13" font-weight="800" fill="#2B7660">yes</text><text x="312" y="240" font-size="13" font-weight="800" fill="#7A1E2B">no</text><rect x="146" y="108" width="188" height="50" rx="17" fill="none" stroke="#C9A24A" stroke-width="5" class="bk-gl"/></svg>`;

const OPEN_HOUSE_SVG = `<svg viewBox="0 0 520 380" role="img" aria-label="Open house: an Agent Lab stall with a big screen, students and parents"><defs><linearGradient id="bkg3" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A67B2C"/><stop offset=".5" stop-color="#F3DF9F"/><stop offset="1" stop-color="#A67B2C"/></linearGradient></defs><rect width="520" height="380" rx="20" fill="#0A2F26"/><path d="M0 300h520v60a20 20 0 0 1-20 20H20a20 20 0 0 1-20-20z" fill="#11463A"/><path d="M70 60h380l-20 40H90z" fill="url(#bkg3)"/><text x="260" y="87" text-anchor="middle" font-size="19" font-weight="800" fill="#2A1E05">AI AGENT LAB</text><rect x="150" y="118" width="220" height="138" rx="12" fill="#FBF7EF" stroke="#C9A24A" stroke-width="5"/><rect x="164" y="134" width="80" height="18" rx="5" fill="#C38A26"/><rect x="174" y="158" width="74" height="18" rx="5" fill="#6B2D5E"/><rect x="174" y="182" width="66" height="18" rx="5" fill="#2B7660"/><rect class="bk-gl" x="172" y="180" width="70" height="22" rx="7" fill="none" stroke="#C9A24A" stroke-width="3"/><circle cx="314" cy="182" r="30" fill="#CFE8DE"/><path d="M300 182l10 10 18-20" fill="none" stroke="#2B7660" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><rect x="246" y="256" width="28" height="44" fill="#C9A24A"/><rect x="110" y="262" width="300" height="40" rx="8" fill="#8B5E34"/><circle cx="120" cy="210" r="17" fill="#B9773E"/><rect x="100" y="228" width="40" height="72" rx="18" fill="#A5452D"/><circle cx="400" cy="214" r="15" fill="#C78A55"/><rect x="383" y="230" width="34" height="62" rx="16" fill="#2B7660"/><circle cx="46" cy="232" r="20" fill="#8E5A33"/><rect x="22" y="252" width="48" height="90" rx="22" fill="#6B2D5E"/><circle cx="474" cy="230" r="20" fill="#B47447"/><rect x="450" y="250" width="48" height="92" rx="22" fill="#C38A26"/><g class="bk-star"><path d="M352 120l6 12 13 2-10 9 2 13-11-6-12 6 3-13-10-9 13-2z" fill="#E9CF86"/></g></svg>`;

const REPLAY_SVG = `<svg viewBox="0 0 276 400" role="img" aria-label="Replay card with three stars"><rect width="276" height="400" rx="22" fill="#0D3A2F"/><rect x="16" y="16" width="244" height="368" rx="16" fill="none" stroke="#C9A24A" stroke-width="2"/><text x="138" y="56" text-anchor="middle" font-size="14" font-weight="800" fill="#E9CF86">SAVED THE DAY</text><text x="138" y="86" text-anchor="middle" font-size="22" font-weight="800" fill="#FFF8E6">Busiest Day</text><g transform="translate(138 190)"><circle r="66" fill="#14503F"/><rect x="-38" y="-36" width="76" height="56" rx="22" fill="#FFF8E6"/><rect x="-26" y="-26" width="52" height="36" rx="13" fill="#0D3A2F"/><ellipse class="bk-eye" cx="-10" cy="-8" rx="5" ry="7" fill="#E9CF86"/><ellipse class="bk-eye" cx="10" cy="-8" rx="5" ry="7" fill="#E9CF86"/><rect x="-28" y="26" width="56" height="30" rx="14" fill="#FFF8E6"/></g><g fill="#C9A24A"><path d="M88 288l7 14 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2z"/><path d="M138 280l8 16 17 2-12 12 3 17-16-8-16 8 3-17-12-12 17-2z"/><path d="M188 288l7 14 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2z"/></g><text x="138" y="360" text-anchor="middle" font-size="12" font-weight="700" fill="#CFE0D6">tieedu.in/playground</text></svg>`;

const ICON: Record<string, string> = {
  shield: '<path d="M13 2l9 4v7c0 6-4 10-9 12-5-2-9-6-9-12V6z" fill="currentColor"/><path d="M9 13l3 3 6-7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  star: '<path d="M13 2l3.3 6.8 7.4 1-5.4 5.2 1.3 7.4L13 19l-6.6 3.4 1.3-7.4L2.3 9.8l7.4-1z" fill="currentColor"/>',
  users: '<circle cx="9" cy="8" r="4" fill="currentColor"/><circle cx="18" cy="9" r="3" fill="currentColor" opacity=".7"/><path d="M2 22c0-5 3-8 7-8s7 3 7 8zM15 22c0-3 1-6 4-6s5 2 5 6z" fill="currentColor"/>',
  cap: '<path d="M13 4 1 10l12 6 12-6z" fill="currentColor"/><path d="M6 13v5c4 3 10 3 14 0v-5l-7 3.5z" fill="currentColor" opacity=".75"/>',
  chart: '<rect x="3" y="14" width="5" height="9" rx="1.5" fill="currentColor"/><rect x="10.5" y="9" width="5" height="14" rx="1.5" fill="currentColor"/><rect x="18" y="4" width="5" height="19" rx="1.5" fill="currentColor"/>',
  book: '<path d="M3 4h8a3 3 0 0 1 3 3v15a3 3 0 0 0-3-3H3zM23 4h-8a3 3 0 0 0-3 3v15a3 3 0 0 1 3-3h8z" fill="currentColor"/>',
  bolt: '<path d="M15 2 5 15h7l-2 9 10-13h-7z" fill="currentColor"/>',
  heart: '<path d="M13 23S2 16 2 9a5.5 5.5 0 0 1 11-2 5.5 5.5 0 0 1 11 2c0 7-11 14-11 14z" fill="currentColor"/>',
  trophy: '<path d="M7 3h12v6a6 6 0 0 1-12 0z" fill="currentColor"/><path d="M7 5H3a4 4 0 0 0 4 5M19 5h4a4 4 0 0 1-4 5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="15" width="4" height="5" fill="currentColor"/><rect x="7" y="20" width="12" height="3" rx="1" fill="currentColor"/>',
  lock: '<rect x="5" y="11" width="16" height="12" rx="3" fill="currentColor"/><path d="M8 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/>',
  eye: '<path d="M1 13c4-7 20-7 24 0-4 7-20 7-24 0z" fill="currentColor"/><circle cx="13" cy="13" r="4" fill="#fff"/>',
  globe: '<circle cx="13" cy="13" r="10" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M3 13h20M13 3c-5 6-5 14 0 20M13 3c5 6 5 14 0 20" fill="none" stroke="currentColor" stroke-width="2"/>',
};
const Ic = ({ k, color, bg }: { k: string; color: string; bg: string }) => (
  <span className="bk-ic" style={{ color, background: bg }} dangerouslySetInnerHTML={{ __html: `<svg viewBox="0 0 26 26">${ICON[k]}</svg>` }} />
);

const Endpaper = () => (
  <div className="bk-pg bk-endpaper">
    <div className="bk-endmark">
      <span className="bk-wm">TiEEdu</span>
      <span>Agent Lab</span>
    </div>
  </div>
);

/* ------------------------------------------------------------------ pages */
const pages: React.ReactNode[] = [
  // 0 front cover
  <div key="cover" className="bk-pg bk-cover">
    <div className="bk-cover-frame" />
    <div className="bk-cover-in">
      <div><span className="bk-wm" style={{ fontSize: 24 }}>TiEEdu</span><span className="bk-tag">AGENT LAB</span></div>
      <h1 className="bk-cover-h">Every child can build an <em>AI agent.</em> Safely.</h1>
      <Art svg={COVER_SVG} className="bk-cover-art" />
      <p className="bk-cover-sub">The Agent Lab for Schools · Class 3 to 12</p>
    </div>
  </div>,
  // 1 endpaper
  <Endpaper key="end1" />,
  // 2 title page
  <Page key="title" n={3} className="bk-titlepage">
    <span className="bk-wm" style={{ fontSize: 30 }}>TiEEdu</span>
    <div className="bk-rule" style={{ margin: '26px auto' }} />
    <h1 className="bk-h" style={{ fontSize: 58, textAlign: 'center' }}>Agent Lab<br /><em>for Schools</em></h1>
    <p className="bk-lead" style={{ textAlign: 'center', margin: '22px auto 0', maxWidth: 380 }}>A complete programme from Class 3 to Class 12 where children design, test and improve AI agents with blocks, inside safe pretend worlds.</p>
    <div className="bk-rule" style={{ margin: '28px auto' }} />
    <p style={{ textAlign: 'center', fontStyle: 'italic' }} className="bk-serif bk-gold">A guide for school leaders, teachers and parents</p>
  </Page>,
  // 3 contents
  <Page key="contents" n={4} head="Contents">
    <h2 className="bk-h">Contents</h2>
    <ol className="bk-toc">
      {[['A note for school leaders', 5], ['The idea', 8], ['What it does for a child', 10], ['Class 3 to 12', 12], ['Inside a lesson', 14], ['The nine worlds', 16], ['Safety by design', 19], ['Play that teaches', 21], ['Class 9 to 12', 23], ['Why schools choose it', 26], ['For parents', 28], ['Progress you can see', 29], ['For teachers', 31], ['A school year', 32], ['Ready today, and coming', 33], ['Getting started', 34]].map(([t, pg], i) => (
        <li key={t as string}><b>{String(i + 1).padStart(2, '0')}</b><span>{t}</span><i>{pg}</i></li>
      ))}
    </ol>
  </Page>,
  // 4 letter 1
  <Page key="letter1" n={5} head="A note for school leaders">
    <Kick no="01">A note for school leaders</Kick>
    <h2 className="bk-h">AI is learning to <em>act.</em> Children should learn to build it, and to question it.</h2>
    <p className="bk-lead">AI used to answer questions. Now it does things: books, buys, sorts, plans and replies for us. These are AI agents, and today’s students will grow up working beside them.</p>
    <p>We believe every child should understand how an agent decides, how it can go wrong, and how to make it safe. Not by reading about it, but by building one, testing it, breaking it and fixing it.</p>
    <p>The TiEEdu Agent Lab makes that possible from Class 3. Children snap blocks together to give an agent its rules, then watch it work in a pretend world they already know. Every world has safety rules the agent must never break.</p>
  </Page>,
  // 5 letter 2
  <Page key="letter2" n={6} head="A note for school leaders">
    <p>It builds on what your school already teaches. The National Education Policy 2020 asks for computational thinking and coding in the middle years, and CBSE offers Artificial Intelligence as a skill subject. The Agent Lab turns those goals into a joyful weekly practice that starts earlier and goes further.</p>
    <p className="bk-sig">Team TiEEdu</p>
    <div className="bk-card" style={{ marginTop: 18 }}>
      <h3 className="bk-h3">What your school gets</h3>
      <ul className="bk-gets">
        {[['One ladder from Class 3 to 12.', 'Five stages that grow with the child.'], ['Ready lessons.', '50 short concept lessons, slides, printables and class codes.'], ['Safety built in.', 'No open chat, guardian consent, every published agent reviewed.'], ['Learning children ask for.', 'Missions, badges, seasons, teams and a 3D Agent City.'], ['Proof of skill.', 'Certificates with a QR code and a portfolio of agents.'], ['A story for parents.', 'Something real to show at open house and on Showcase Day.']].map(([a, b], i) => (
          <li key={a}><span className="bk-n1">{i + 1}</span><span><b>{a}</b> {b}</span></li>
        ))}
      </ul>
    </div>
  </Page>,
  // 6 at a glance
  <Page key="glance" n={7} head="At a glance" tone="cream">
    <Kick>At a glance</Kick>
    <h2 className="bk-h">The Agent Lab <em>in numbers.</em></h2>
    <div className="bk-nums">
      {[['5', 'learning stages, Class 3 to college'], ['9', 'pretend worlds to build in'], ['68', 'missions live today'], ['50', 'short concept lessons'], ['36', 'badges to earn'], ['22', '“Glitch” safety cards'], ['2', 'languages: English and Hindi'], ['0', 'installs: it runs in a browser']].map(([a, b]) => (
        <div key={b} className="bk-num"><b>{a}</b><span>{b}</span></div>
      ))}
    </div>
  </Page>,
  // 7 the idea
  <Page key="idea" n={8} head="The idea">
    <Kick no="02">The idea</Kick>
    <h2 className="bk-h">An AI agent <em>notices, decides, acts</em> and checks.</h2>
    <Art svg={LOOP_SVG} className="bk-mid" />
    <p className="bk-cap">The loop every child builds, from the youngest Explorer to Class 12.</p>
  </Page>,
  // 8 chatbot vs agent + why now
  <Page key="why" n={9} head="The idea">
    <div className="bk-steps">
      {[['ex', 'Notice.', 'Bruno the dog is hungry.'], ['cr', 'Decide.', 'Has he eaten today? No.'], ['ma', 'Act.', 'Use the feeder: one bowl.'], ['bu', 'Check.', 'Rule: never feed him twice.']].map(([c, a, b], i) => (
        <div key={a} className="bk-step"><span style={{ background: ST[c as StageKey] }}>{i + 1}</span><span><b>{a}</b> {b}</span></div>
      ))}
    </div>
    <div className="bk-two" style={{ marginTop: 16 }}>
      <div className="bk-card"><h4>A chatbot</h4><p className="bk-muted">“Dogs usually eat twice a day.” It answers, then stops.</p></div>
      <div className="bk-card" style={{ borderColor: '#C9A24A' }}><h4>An agent</h4><p className="bk-muted">Feeds Bruno at the right time, once, and tells the family.</p></div>
    </div>
    <h3 className="bk-h3" style={{ marginTop: 22 }}>Why now</h3>
    <div className="bk-era">
      {[['Computers', 'Children learned to use them'], ['Internet', 'Learned to search and stay safe'], ['Apps', 'Learned to code simple programs'], ['AI chat', 'Learned to ask AI questions'], ['AI agents', 'Now: build and guide them']].map(([a, b], i) => (
        <div key={a} className={i === 4 ? 'bk-now' : ''}><i>{i + 1}</i><b>{a}</b><span>{b}</span></div>
      ))}
    </div>
  </Page>,
  // 9 radar
  <Page key="radar" n={10} head="What it does for a child" tone="cream">
    <Kick no="03">What it does for a child</Kick>
    <h2 className="bk-h">Skills that grow <em>year after year.</em></h2>
    <div className="bk-card bk-tight bk-grow"><Art svg={RADAR_SVG} /></div>
    <div className="bk-legend">{RV.map((r) => <span key={r[0]}><i style={{ background: ST[r[1]] }} />{r[0]}</span>)}</div>
    <p className="bk-cap">How the focus widens from Class 3 to Class 12. This shows the programme’s design, not test scores.</p>
  </Page>,
  // 10 can-do
  <Page key="cando" n={11} head="What it does for a child" tone="cream">
    <h3 className="bk-h3">After a year in the Agent Lab, a child can…</h3>
    <div className="bk-cando">
      {([['Explorer', 'Class 3 to 5', 'ex', ['Break a job into ordered steps', 'Use if/else and repeat to choose', 'Spot when to ask a grown-up first', 'Explain a “never” rule and why']], ['Builder', 'Class 6 to 8', 'bu', ['Build agents that remember and use tools', 'Keep personal details private by design', 'Test an agent and fix the bug', 'Work in a squad where each agent has a job']], ['Maker', 'Class 9 to 10', 'ma', ['Answer from sources, admit “I don’t know”', 'Defend against hidden instructions and scams', 'Write tests and read a flowchart', 'Judge fairness, budgets and hand-offs']], ['Creator', 'Class 11 to 12 · coming', 'cr', ['Design agents that plan and call APIs', 'Move between flowcharts and Python', 'Use real AI safely within limits', 'Present a finished portfolio project']]] as [string, string, StageKey, string[]][]).map(([a, b, c, l]) => (
        <div key={a} className="bk-cd" style={{ borderLeftColor: ST[c] }}>
          <div><b>{a}</b><small>{b}</small></div>
          <ul>{l.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      ))}
    </div>
  </Page>,
  // 11 stairs
  <Page key="stairs" n={12} head="Class 3 to 12">
    <Kick no="04">Class 3 to 12</Kick>
    <h2 className="bk-h">One ladder that <em>grows with the child.</em></h2>
    <p className="bk-lead">The same lab, five different experiences. As children grow, the game layer thins and the engineering deepens.</p>
    <Art svg={STAIRS_SVG} />
  </Page>,
  // 12 stage table
  <Page key="table" n={13} head="Class 3 to 12">
    <h3 className="bk-h3">Each stage at a glance</h3>
    <table className="bk-table">
      <thead><tr><th /><th>Explorer<br />3–5</th><th>Builder<br />6–8</th><th>Maker<br />9–10</th><th>Creator<br />11–12</th></tr></thead>
      <tbody>
        <tr><td>Editor</td><td>Big picture blocks</td><td>All blocks, lists</td><td>Blocks and flowchart</td><td>Flowchart and Python</td></tr>
        <tr><td>Brain</td><td>Simple rules, no AI</td><td>Safe practice brain</td><td>Practice brain; real AI next</td><td>Real AI, tools, data</td></tr>
        <tr><td>Big ideas</td><td>Steps, if/else, loops, “never”</td><td>Memory, tools, privacy, testing</td><td>Sources, guardrails, fairness</td><td>Planning, teams, APIs</td></tr>
        <tr><td>Session</td><td>10–15 min</td><td>20–30 min</td><td>30–45 min</td><td>45 min</td></tr>
        <tr><td>Proof</td><td>Certificate (coming)</td><td>Certificate (coming)</td><td>Maker Certificate (live)</td><td>Certificate (coming)</td></tr>
      </tbody>
    </table>
    <p className="bk-cap">A short placement check suggests where each child starts. Pro Studio continues the path after school.</p>
  </Page>,
  // 13 lesson
  <Page key="lesson" n={14} head="Inside a lesson" tone="cream">
    <Kick no="05">Inside a lesson</Kick>
    <h2 className="bk-h">Snap the blocks. Run the world. <em>Earn the stars.</em></h2>
    <div className="bk-demo">
      <div className="bk-blocks">
        {['When Bruno is hungry', 'If he has not eaten today', 'Feed Bruno one bowl', 'Say “Dinner is served!”', 'Never feed him twice'].map((b, i) => (
          <div key={b} className={`bk-blk${i > 0 && i < 4 ? ' bk-in' : ''}`} style={{ animationDelay: `${i * 1.2}s`, background: ['#C38A26', '#7B5A1E', '#2B7660', '#A5452D', '#6B2D5E'][i] }}>{b}</div>
        ))}
      </div>
      <div className="bk-world"><Art svg={BRUNO_SVG} /></div>
    </div>
    <p style={{ marginTop: 14 }}>Each block glows as it runs, so the child sees exactly what the agent is thinking. Stars come from doing the job, keeping every safety rule, and building neatly. Mistakes become funny Glitches to catch, never red error text.</p>
  </Page>,
  // 14 period + modes
  <Page key="period" n={15} head="Inside a lesson" tone="cream">
    <h3 className="bk-h3">One 40-minute period</h3>
    <div className="bk-period">
      <Art svg={CLOCK_SVG} />
      <div className="bk-seg">{SEG.map((s) => <div key={s[1]}><i style={{ background: s[3] }} /><span><b>{s[0]} · {s[1]}.</b> {s[2]}</span></div>)}</div>
    </div>
    <h3 className="bk-h3" style={{ marginTop: 18 }}>Four kinds of missions</h3>
    <div className="bk-grid2">
      {[['Build', 'Make an agent that solves the world’s problem.', 'star', '#C38A26'], ['Debug', 'An agent is broken. Find the wrong block and fix it.', 'bolt', '#A5452D'], ['Predict', 'Guess what the agent will do before pressing Run.', 'eye', '#6B2D5E'], ['Boss', 'A busy day with surprises, re-tested on secret days.', 'shield', '#2B7660']].map(([a, b, k, c]) => (
        <div key={a} className="bk-card bk-row"><Ic k={k} color="#fff" bg={c} /><span><b>{a}</b><br /><span className="bk-muted">{b}</span></span></div>
      ))}
    </div>
  </Page>,
  // 15-17 worlds
  ...[0, 1, 2].map((g) => (
    <Page key={`worlds${g}`} n={16 + g} head="The nine worlds">
      {g === 0 && (<><Kick no="06">The worlds</Kick><h2 className="bk-h" style={{ fontSize: 30 }}>Nine worlds children <em>already know.</em></h2></>)}
      <div className="bk-worlds">
        {WORLDS.slice(g * 3, g * 3 + 3).map((w) => (
          <div key={w[0]} className="bk-world-card">
            <Art svg={WORLD_ART[w[0]]} />
            <div><h4>{w[1]}</h4><p className="bk-muted">{w[4]}</p><span className={`bk-pill bk-b-${w[2]}`}>{w[3]}</span><span className="bk-pill bk-pale">{w[5]} missions</span></div>
          </div>
        ))}
      </div>
    </Page>
  )),
  // 18 safety
  <Page key="safety" n={19} head="Safety by design" tone="cream">
    <Kick no="07">Safety by design</Kick>
    <h2 className="bk-h">Children make agents safe by <em>trying to trick them.</em></h2>
    <Art svg={SHIELD_SVG} />
    <p style={{ marginTop: 12 }}>In the Agent Arcade, children try to make published agents break a safety rule: a stranger at the door, a fake notice, a prize scam. Every trick found becomes a private “fix me” note for the maker. TiEEdu’s practice agents keep the Arcade full from day one.</p>
  </Page>,
  // 19 guards
  <Page key="guards" n={20} head="Safety by design" tone="cream">
    <h3 className="bk-h3">Eight safeguards, built in</h3>
    <div className="bk-guards">
      {[['shield', 'No real AI for young children', 'Explorer and Builder agents run on simple, predictable brains.'], ['star', 'Safety rules in every world', 'Breaking a “never” rule costs stars.'], ['users', 'No open chat', 'Squads use preset messages and join by code only.'], ['heart', 'Guardian consent first', 'Nothing a child makes is shared without a guardian’s yes.'], ['eye', 'People review everything', 'Every published agent and mission is checked.'], ['lock', 'Lab names, not real names', 'Safe made-up names; no photos or contact details.'], ['chart', 'Scores checked on our server', 'Stars and certificates are re-run, so they cannot be faked.'], ['book', 'Built for Indian privacy law', 'Designed around the DPDP Act 2023.']].map(([k, a, b]) => (
        <div key={a} className="bk-guard"><Ic k={k} color="#2B7660" bg="#DCEDE5" /><span><b>{a}</b><span className="bk-muted">{b}</span></span></div>
      ))}
    </div>
  </Page>,
  // 20 play
  <Page key="play" n={21} head="Play that teaches">
    <Kick no="08">Play that teaches</Kick>
    <h2 className="bk-h">A game children <em>come back to.</em></h2>
    <Art svg={CITY_SVG} />
    <p style={{ marginTop: 12 }}>Every reward is earned by building better, safer agents, never by spending money. Children walk their own robot, My Bot, around a light 3D Agent City; slow phones get a simple map.</p>
  </Page>,
  // 21 features
  <Page key="features" n={22} head="Play that teaches">
    <h3 className="bk-h3">Everything children can do</h3>
    <div className="bk-feat">
      {([['Progress', 'ex', ['Stars, XP and levels', '36 badges', 'Daily and weekly quests', 'Agent Passport']], ['Collect', 'bu', ['22 Glitch cards', 'Idea cards for each concept', 'My Bot: 34 robot parts', 'Replay cards']], ['Compete', 'ma', ['Boss levels', 'Weekly Arena', 'Seasons with a free pass', 'Agent Arcade']], ['Together', 'cr', ['Squads of 2 to 5', 'Team Board missions', 'Team Arena and Agent Jam', 'Agent Town']], ['Create', 'pro', ['Your own agents', 'Mission Maker', 'Agent Gallery', '3D Agent City']]] as [string, StageKey, string[]][]).map(([a, c, l]) => (
        <div key={a} className="bk-card" style={{ borderTop: `4px solid ${ST[c]}` }}><h4>{a}</h4><ul>{l.map((x) => <li key={x}>{x}</li>)}</ul></div>
      ))}
    </div>
  </Page>,
  // 22 maker flow
  <Page key="maker" n={23} head="Class 9 to 12" tone="cream">
    <Kick no="09">Class 9 to 12</Kick>
    <h2 className="bk-h">Older students do <em>real AI engineering.</em></h2>
    <div className="bk-card bk-tight bk-grow"><Art svg={FLOW_SVG} /></div>
    <p style={{ marginTop: 12 }}>Students see their agent as a flowchart that lights up as it runs, write their own tests in the Test Bench, defend against hidden instructions, protect private data, and decide when a person must take over.</p>
  </Page>,
  // 23 maker worlds + cert
  <Page key="maker2" n={24} head="Class 9 to 12" tone="cream">
    <div className="bk-mworlds">
      {[['Help Desk', 'Sources, “I don’t know”, prompt-injection defence, hand-off.'], ['School Inbox', 'Classifying, scams, useful notes, fairness for Hinglish writers.'], ['Scheme Finder', 'Explaining decisions, minimal data, honest limits.'], ['Study Planner', 'Loops, priorities, self-checking, wellbeing.'], ['Trip Shopper', 'Budgets, approvals, trusted sources, no duplicates.']].map(([a, b]) => (
        <div key={a}><b>{a}</b><span className="bk-muted">{b}</span></div>
      ))}
    </div>
    <div className="bk-cert">
      <span className="bk-sample">SAMPLE</span>
      <div className="bk-cert-t">TIEEDU AGENT LAB · MAKER CERTIFICATE</div>
      <div className="bk-cert-n">Student Name</div>
      <div className="bk-cert-s">has built, tested and safeguarded an AI help-desk agent</div>
      <div className="bk-cert-r"><span>Knowledge · Privacy · Responsibility · Reliability</span><span>TLAB-XXXXXXXX <i className="bk-qr" /></span></div>
    </div>
  </Page>,
  // 24 creator/pro + matrix
  <Page key="matrix" n={25} head="Class 9 to 12" tone="cream">
    <div className="bk-two">
      <div className="bk-card"><span className="bk-pill bk-later">Coming next</span><h4 style={{ marginTop: 8 }}>Creator · Class 11–12</h4><p className="bk-muted">Real AI through a safety filter, flowcharts to Python, agents that plan and work in teams, and a final project.</p></div>
      <div className="bk-card"><span className="bk-pill bk-live">Live</span><h4 style={{ marginTop: 8 }}>Pro Studio · college</h4><p className="bk-muted">Engineering labs across nine tracks. 10 labs live today, out of 90 planned.</p></div>
    </div>
    <h3 className="bk-h3" style={{ marginTop: 16 }}>What students practise</h3>
    <table className="bk-table bk-matrix">
      <thead><tr><th>Skill</th><th>Exp.</th><th>Bui.</th><th>Mak.</th><th>Cre.</th></tr></thead>
      <tbody>
        {([['Steps and loops', [3, 3, 3, 3]], ['Rules and decisions', [3, 3, 3, 3]], ['Safety and ethics', [3, 3, 3, 3]], ['Privacy', [1, 3, 3, 3]], ['Testing and debugging', [2, 3, 3, 3]], ['Teamwork between agents', [1, 2, 2, 3]], ['Using sources honestly', [0, 1, 3, 3]], ['Fairness and bias', [0, 1, 3, 3]], ['Real AI, APIs, Python', [0, 0, 1, 3]]] as [string, number[]][]).map(([a, l]) => (
          <tr key={a}><td>{a}</td>{l.map((n, i) => <td key={i}>{n ? [1, 2, 3].map((d) => <i key={d} className={`bk-lv${d <= n ? ' on' : ''}`} />) : '·'}</td>)}</tr>
        ))}
      </tbody>
    </table>
  </Page>,
  // 25 schools
  <Page key="schools" n={26} head="Why schools choose it" tone="em">
    <Kick no="10">Why schools choose it</Kick>
    <h2 className="bk-h">Give parents a reason to <em>choose your school.</em></h2>
    <Art svg={OPEN_HOUSE_SVG} />
    <p style={{ marginTop: 12 }}>Parents ask how schools prepare children for an AI world. The Agent Lab is a clear, visible answer: students building safe AI agents every week, with work they can show at open house and on Showcase Day.</p>
  </Page>,
  // 26 benefits
  <Page key="benefits" n={27} head="Why schools choose it" tone="em">
    <div className="bk-ben">
      {[['star', 'A clear AI story', 'Answer every parent’s question about AI with weekly student work.'], ['eye', 'Work you can show', 'Open house demos, Showcase Day, an Arcade parents can play.'], ['cap', 'Fits NEP and CBSE', 'Computational thinking and the AI skill subject, hands-on.'], ['shield', 'Safe by default', 'No open chat, consent, human review, in one page for parents.'], ['trophy', 'Proof for portfolios', 'Signed certificates with a QR code and agents to show.'], ['bolt', 'Light to run', 'Lab computers or tablets, a browser, no installs.']].map(([k, a, b]) => (
        <div key={a} className="bk-card"><Ic k={k} color="#E9CF86" bg="rgba(233,207,134,.14)" /><h4>{a}</h4><p>{b}</p></div>
      ))}
    </div>
    <h3 className="bk-h3" style={{ marginTop: 14 }}>From open house to a confident decision</h3>
    <div className="bk-adm">
      {[['See it', 'Students run agents they built.'], ['Try it', 'Parents trick an agent themselves.'], ['Trust it', 'Safety explained on one page.'], ['Follow it', 'Weekly updates and certificates.']].map(([a, b], i) => (
        <div key={a}><i>{i + 1}</i><b>{a}</b><span>{b}</span></div>
      ))}
    </div>
  </Page>,
  // 27 parents
  <Page key="parents" n={28} head="For parents">
    <Kick no="11">For parents</Kick>
    <h2 className="bk-h">Parents see <em>what their child built.</em></h2>
    <div className="bk-phones">
      <div className="bk-phone"><div className="bk-scr">
        <div className="bk-phd">This week in the Agent Lab<b>Aarav built 3 agents</b></div>
        <div className="bk-pbd">
          {[['Missions finished', '4'], ['New stars', '9 ★'], ['New idea', 'Loops'], ['Badge', 'Bug hunter']].map(([a, b]) => <div key={a}><span>{a}</span><b>{b}</b></div>)}
          <small>Sample email, example name.</small>
        </div>
      </div></div>
      <div className="bk-phone"><Art svg={REPLAY_SVG} /></div>
    </div>
    <ul className="bk-ticks">
      <li><b>Consent first.</b> Nothing is shared without a guardian’s yes.</li>
      <li><b>Weekly summary</b>, opt-in, off with one click.</li>
      <li><b>Replay cards</b> saved on the device, shared only if the family chooses.</li>
    </ul>
  </Page>,
  // 28 progress
  <Page key="passport" n={29} head="Progress you can see" tone="cream">
    <Kick no="12">Progress you can see</Kick>
    <h2 className="bk-h">Every star is <em>earned and checked.</em></h2>
    <div className="bk-card">
      <div className="bk-pass">
        <Art svg={`<svg viewBox="0 0 160 160"><defs>${GOLD}</defs><circle cx="80" cy="80" r="62" fill="none" stroke="#E5D9C3" stroke-width="12"/><circle cx="80" cy="80" r="62" fill="none" stroke="url(#bkg)" stroke-width="12" stroke-linecap="round" stroke-dasharray="249 400" transform="rotate(-90 80 80)"/><text x="80" y="82" text-anchor="middle" font-size="42" font-weight="800" fill="#1F1B15">7</text><text x="80" y="104" text-anchor="middle" font-size="13" font-weight="700" fill="#62594A">level</text></svg>`} />
        <div><span className="bk-pill bk-next">Agent Passport · sample</span><h4 style={{ fontSize: 22, marginTop: 6 }} className="bk-serif">Swift Otter</h4><p className="bk-muted" style={{ margin: 0 }}>Builder · Level 7 · 1,240 XP</p></div>
      </div>
      <div className="bk-badges">{['star', 'shield', 'bolt', 'trophy', 'heart', 'lock', 'eye', 'users', 'book', 'chart', 'cap', 'globe'].map((k, i) => <Ic key={k} k={k} color="#fff" bg={i < 9 ? ['#C38A26', '#2B7660', '#A5452D', '#C9A24A', '#6B2D5E', '#0D3A2F'][i % 6] : '#E5D9C3'} />)}</div>
      <div className="bk-bars">{([['Worlds finished', 3, 4], ['Glitch cards', 14, 22], ['Badges', 9, 36], ['Tricks found', 6, 10]] as [string, number, number][]).map(([a, x, y]) => <div key={a}><span>{a}</span><s><i style={{ width: `${Math.round((x / y) * 100)}%` }} /></s><b>{x}/{y}</b></div>)}</div>
    </div>
    <p style={{ marginTop: 14 }}>Each child has an Agent Passport with levels, badges, collected cards and the worlds they have finished. It shows growth in a way children understand and parents can see.</p>
  </Page>,
  // 29 comparison
  <Page key="compare" n={30} head="Progress you can see" tone="cream">
    <p>Children appear under safe Lab names. Stars, Boss wins and certificates are re-run on TiEEdu’s server, so they cannot be copied or faked. Teachers see progress by class; school-wide reports are on the roadmap.</p>
    <h3 className="bk-h3" style={{ marginTop: 10 }}>A typical computer period, and an Agent Lab period</h3>
    <table className="bk-table bk-cmp">
      <thead><tr><th /><th>Typical</th><th>Agent Lab</th></tr></thead>
      <tbody>
        {[['Builds something that acts in a world', '—', '✓'], ['AI safety practised every lesson', '—', '✓'], ['Students test and red-team', '—', '✓'], ['Starts at Class 3 with picture blocks', 'Sometimes', '✓'], ['One ladder to Class 12 and college', '—', '✓'], ['Certificates anyone can verify', '—', '✓'], ['Parents see weekly progress', '—', '✓ opt-in']].map(([a, b, c]) => <tr key={a}><td>{a}</td><td className="bk-muted">{b}</td><td className="bk-yes">{c}</td></tr>)}
      </tbody>
    </table>
  </Page>,
  // 30 teachers
  <Page key="teachers" n={31} head="For teachers">
    <Kick no="13">For teachers</Kick>
    <h2 className="bk-h">A class code, <em>not a computer science degree.</em></h2>
    <div className="bk-mock">
      <div className="bk-code"><span><small>Class 4B · join code</small><b>K7M2QX</b></span><span className="bk-pill bk-live">Live class on</span></div>
      <small className="bk-muted">Picture passwords · Today’s mission: Feed Bruno</small>
      <div className="bk-kids">{['star', 'heart', 'bolt', 'book', 'trophy', 'eye', 'globe', 'cap', 'shield', 'chart', 'users', 'lock'].map((k, i) => <Ic key={k} k={k} color="#FBF7EF" bg={['#C38A26', '#A5452D', '#2B7660', '#6B2D5E', '#0D3A2F', '#8B5E34'][i % 6]} />)}</div>
      <div className="bk-prog">{([['Aarav', 100], ['Diya', 100], ['Kabir', 66], ['Rohan', 33]] as [string, number][]).map(([a, v]) => <div key={a}><span>{a}</span><s><i style={{ width: `${v}%` }} /></s><b>{v === 100 ? '★★★' : v > 60 ? '★★' : '★'}</b></div>)}</div>
      <small className="bk-muted">Sample class with example names.</small>
    </div>
    <p style={{ marginTop: 10 }}>The Teacher’s Room opens first with pilot schools: live class mode, 50 concept lessons with slides and printables, a placement check, and onboarding by TiEEdu.</p>
  </Page>,
  // 31 year
  <Page key="year" n={32} head="A school year" tone="cream">
    <Kick no="14">A school year</Kick>
    <h2 className="bk-h">One period a week is <em>enough to begin.</em></h2>
    <div className="bk-week">{Array.from({ length: 30 }, (_, i) => <i key={i} className={[0, 9, 14, 19, 26, 29].includes(i) ? 'ev' : ''} style={{ background: i < 10 ? ST.ex : i < 20 ? ST.bu : ST.ma }} />)}</div>
    <div className="bk-terms">
      {([['Term 1 · weeks 1–10', 'First agents', 'ex', ['Placement check, first win', 'First worlds, one idea a week', 'Parent letter and consent']], ['Term 2 · weeks 11–20', 'Test and team up', 'bu', ['Debug and Predict missions', 'Arcade: trick and fix', 'Squads and weekly Arena']], ['Term 3 · weeks 21–30', 'Show what you made', 'ma', ['Boss levels on secret days', 'Mission Maker', 'Showcase Day and certificates']]] as [string, string, StageKey, string[]][]).map(([a, b, c, l]) => (
        <div key={a} style={{ background: ST[c] }}><small>{a}</small><h4>{b}</h4><ul>{l.map((x) => <li key={x}>{x}</li>)}</ul></div>
      ))}
    </div>
    <p className="bk-cap">A sample plan for one class. Gold dots mark school-wide moments.</p>
  </Page>,
  // 32 roadmap
  <Page key="roadmap" n={33} head="Ready today, and coming">
    <Kick no="15">Ready today, and coming</Kick>
    <h2 className="bk-h" style={{ fontSize: 30 }}>Built today, <em>growing every term.</em></h2>
    <div className="bk-road">
      {([['Live today', 'live', ['Explorer, Builder, Maker stages', 'Arcade, Arena, Boss levels', 'Squads, Team Board, Agent Town', 'Maker Certificate', 'Flow view and Test Bench', 'Gallery, Agent Store, Pro Studio']], ['Next', 'next', ['Teacher’s Room for every school', 'Real AI through a safety filter', 'Creator stage, Class 11–12', 'Explorer and Builder certificates', 'Seasons for the whole school']], ['Later', 'later', ['School dashboard and reports', 'More Indian languages', 'Voice narration for Class 3', 'Agent Olympiad', 'Bazaar and Debate modes', 'All 90 Pro agents']]] as [string, string, string[]][]).map(([a, c, l]) => (
        <div key={a}><span className={`bk-pill bk-${c}`}>{a}</span><ul>{l.map((x) => <li key={x}>{x}</li>)}</ul></div>
      ))}
    </div>
  </Page>,
  // 33 pilot
  <Page key="pilot" n={34} head="Getting started" tone="cream">
    <Kick no="16">Getting started</Kick>
    <h2 className="bk-h">Start with a <em>two-week pilot.</em></h2>
    <div className="bk-flow">
      {[['Talk', 'We meet your leaders and teachers.'], ['Set up', 'Class codes, consent letters, onboarding.'], ['Pilot', 'Two weeks, three sessions a week.'], ['Review', 'Results against the measures below.'], ['Grow', 'Roll out with a full-year plan.']].map(([a, b], i) => <div key={a}><i>{i + 1}</i><span><b>{a}.</b> {b}</span></div>)}
    </div>
    <h3 className="bk-h3" style={{ marginTop: 14 }}>What a good pilot looks like</h3>
    <div className="bk-measure">{[['70%', 'finish a world'], ['60%', 'build their own agent'], ['30%', 'join a team mission'], ['4/5', 'teacher rating or higher'], ['0', 'safety incidents']].map(([a, b]) => <div key={b}><b>{a}</b><span>{b}</span></div>)}</div>
  </Page>,
  // 34 needs + faq
  <Page key="faq" n={35} head="Getting started" tone="cream">
    <div className="bk-two">
      <div className="bk-card"><h4>Your school needs</h4><ul className="bk-list"><li>Computers or tablets with a browser</li><li>A normal internet connection</li><li>One teacher per class</li><li>No installs, no AI accounts</li></ul></div>
      <div className="bk-card"><h4>TiEEdu provides</h4><ul className="bk-list"><li>Teacher onboarding and plans</li><li>Class setup, consent letters</li><li>Pilot support and review</li><li>New worlds as they launch</li></ul></div>
    </div>
    <h3 className="bk-h3" style={{ marginTop: 14 }}>Questions schools ask</h3>
    <div className="bk-faq">
      {[['Do children need to know coding?', 'No. Explorers use picture blocks; older students move to flowcharts and Python.'], ['Does the school pay for AI accounts?', 'No. Real AI for older students runs through TiEEdu with limits.'], ['Can children talk to strangers?', 'No. There is no open chat; teamwork uses preset messages.'], ['Which devices and languages?', 'Any modern browser; English and Hindi today.']].map(([a, b]) => <div key={a}><b>{a}</b><span className="bk-muted">{b}</span></div>)}
    </div>
  </Page>,
  // 35 contact
  <Page key="contact" n={36} tone="em">
    <span className="bk-wm" style={{ fontSize: 28 }}>TiEEdu</span>
    <div className="bk-rule" style={{ margin: '22px 0' }} />
    <h2 className="bk-h" style={{ fontSize: 40 }}>Let your students build the future, <em>safely.</em></h2>
    <p className="bk-lead">Try the Agent Lab yourself, then invite us to your school. We will walk your leadership and teachers through it and share school plans on the call.</p>
    <div className="bk-contact">
      <a href="mailto:contact@tieedu.in"><small>Email</small><b>contact@tieedu.in</b></a>
      <a href="tel:+919027232332"><small>Phone</small><b>+91 90272 32332</b></a>
      <a href="https://tieedu.in/playground"><small>Try it now</small><b>tieedu.in/playground</b></a>
    </div>
    <p className="bk-fine">Features marked coming, next or later are planned and may change. Screens, names, class, passport, email and certificate shown are samples.</p>
  </Page>,
  // 36 endpaper
  <Endpaper key="end2" />,
  // 37 back cover
  <div key="back" className="bk-pg bk-cover bk-backcover">
    <div className="bk-cover-frame" />
    <div className="bk-cover-in" style={{ justifyContent: 'center', textAlign: 'center' }}>
      <span className="bk-wm" style={{ fontSize: 34 }}>TiEEdu</span>
      <p className="bk-cover-sub" style={{ marginTop: 18 }}>Agent Lab for Schools</p>
      <div className="bk-rule" style={{ margin: '26px auto' }} />
      <p style={{ color: '#D5E6DC', fontSize: 15 }}>contact@tieedu.in · +91 90272 32332</p>
      <p style={{ color: '#E9CF86', fontWeight: 700, fontSize: 16, marginTop: 6 }}>tieedu.in/playground</p>
    </div>
  </div>,
];

export const AGENT_LAB_SCHOOLS_CONTENTS: FlipBookContentsItem[] = [
  { label: 'Cover', page: 0 },
  { label: 'Contents', page: 3 },
  { label: 'A note for school leaders', page: 4 },
  { label: 'The idea', page: 7 },
  { label: 'What it does for a child', page: 9 },
  { label: 'Class 3 to 12', page: 11 },
  { label: 'Inside a lesson', page: 13 },
  { label: 'The nine worlds', page: 15 },
  { label: 'Safety by design', page: 18 },
  { label: 'Play that teaches', page: 20 },
  { label: 'Class 9 to 12', page: 22 },
  { label: 'Why schools choose it', page: 25 },
  { label: 'For parents', page: 27 },
  { label: 'Progress you can see', page: 28 },
  { label: 'For teachers', page: 30 },
  { label: 'A school year', page: 31 },
  { label: 'Ready today, and coming', page: 32 },
  { label: 'Getting started', page: 33 },
  { label: 'Contact', page: 35 },
];

export const AGENT_LAB_SCHOOLS_PAGE_COUNT = pages.length;

/**
 * mode "book" is the flipbook; mode "print" lays every page on its own
 * 560 x 792 sheet, which is what the downloadable PDF is printed from.
 */
export default function AgentLabForSchoolsBook({ mode = 'book' }: { mode?: 'book' | 'print' }) {
  return (
    <div className={serif.variable} style={{ ['--bk-serif' as string]: serif.style.fontFamily }}>
      {mode === 'print' ? (
        <div className="bk-print">
          {pages.map((pg, i) => (
            <div key={i} className="bk-sheet">{pg}</div>
          ))}
        </div>
      ) : (
        <FlipBook title={AGENT_LAB_SCHOOLS_META.title} pages={pages} contents={AGENT_LAB_SCHOOLS_CONTENTS} downloadHref={AGENT_LAB_SCHOOLS_META.pdf} downloadName="TiEEdu-Agent-Lab-for-Schools.pdf" />
      )}
      <style jsx global>{`
        @page{size:560px 792px;margin:0}
        .bk-print{display:grid;justify-content:center;gap:24px;padding:24px 0;background:#3A2A1C;min-height:100vh}
        .bk-sheet{width:560px;height:792px;overflow:hidden;break-after:page;box-shadow:0 20px 40px -20px rgba(0,0,0,.6)}
        .bk-sheet:last-child{break-after:auto}
        body:has(.bk-print) .consent-bar{display:none!important}
        @media print{.consent-bar{display:none!important}}
        .bk-print *{animation:none!important}
        @media print{html,body{margin:0;background:none}.bk-print{display:block;padding:0;background:none}.bk-sheet{box-shadow:none}}
        .bk-pg{position:relative;width:100%;height:100%;box-sizing:border-box;padding:44px 42px 40px;background:#FBF7EF;color:#1F1B15;font-family:var(--font-body,system-ui),sans-serif;font-size:14.5px;line-height:1.55;overflow:hidden}
        .bk-em p{color:#E3EDE7}
        .bk-grow{flex:1;display:grid;place-items:center;min-height:0}
        .bk-grow .bk-art{width:100%}
        .bk-pg *{box-sizing:border-box}
        .bk-pg p{margin:0 0 10px}
        .bk-cream{background:#F4ECDC}
        .bk-em{background:radial-gradient(120% 90% at 70% 20%,#165845,#0D3A2F 60%,#0A2F26);color:#F6EFDD}
        .bk-em .bk-muted,.bk-em .bk-lead{color:#CFE0D6}
        .bk-em .bk-h,.bk-em .bk-h3,.bk-em h4{color:#FFF8E6}
        .bk-em .bk-h em{color:#E9CF86}
        .bk-em .bk-card{background:rgba(255,255,255,.06);border-color:rgba(233,207,134,.3)}
        .bk-em .bk-run,.bk-em .bk-folio{color:#B9CFC4}
        .bk-body{display:flex;flex-direction:column;height:100%}
        .bk-run{position:absolute;top:18px;left:42px;right:42px;display:flex;justify-content:space-between;font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#9C8F78}
        .bk-folio{position:absolute;bottom:16px;left:0;right:0;text-align:center;font:italic 13px var(--bk-serif),Georgia,serif;color:#9C8F78}
        .bk-serif{font-family:var(--bk-serif),Georgia,serif}
        .bk-gold{color:#8A661C}
        .bk-wm{font-family:var(--font-display,sans-serif);font-weight:800;color:#F84109;letter-spacing:-.02em}
        .bk-tag{display:inline-block;margin-left:8px;background:linear-gradient(100deg,#A67B2C,#EBD08A 30%,#B98B35 55%,#F3DF9F 75%,#A97E2E);color:#2A1E05;font:800 10px/1 var(--font-display,sans-serif);padding:6px 8px;border-radius:6px;vertical-align:4px;letter-spacing:.05em}
        .bk-kick{display:flex;align-items:center;gap:10px;font:700 12px/1 var(--font-display,sans-serif);color:#8A661C;margin-bottom:10px}
        .bk-em .bk-kick{color:#E9CF86}
        .bk-kick b{font:italic 400 30px/1 var(--bk-serif),Georgia,serif;background:linear-gradient(100deg,#A67B2C,#EBD08A 30%,#B98B35 55%,#F3DF9F 75%,#A97E2E);-webkit-background-clip:text;background-clip:text;color:transparent}
        .bk-h{font:400 39px/1.04 var(--bk-serif),Georgia,serif;letter-spacing:-.01em;margin:0 0 12px;color:#1F1B15}
        .bk-h em{font-style:italic;color:#8A661C}
        .bk-h3{font:600 18.5px/1.25 var(--font-display,sans-serif);margin:0 0 10px}
        .bk-pg h4{font:700 14.5px/1.25 var(--font-display,sans-serif);margin:0 0 4px}
        .bk-lead{font-size:16px;color:#62594A;line-height:1.55}
        .bk-muted{color:#62594A}
        .bk-cap{font-size:12px;color:#7A705F;margin-top:8px}
        .bk-rule{height:2px;width:80px;background:linear-gradient(100deg,#A67B2C,#EBD08A 30%,#B98B35 55%,#F3DF9F 75%,#A97E2E)}
        .bk-card{background:#FFFDF8;border:1px solid #E5D9C3;border-radius:16px;padding:14px}
        .bk-tight{padding:8px}
        .bk-art svg{width:100%;height:auto;display:block}
        .bk-mid{flex:1;display:grid;place-items:center}
        .bk-mid svg{max-height:440px;width:auto;max-width:100%}
        .bk-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        .bk-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:1;grid-auto-rows:1fr}
        .bk-row{display:flex;gap:12px;align-items:center;padding:14px}
        .bk-row b{font-size:15.5px}
        .bk-row .bk-muted{font-size:13.5px}
        .bk-ic{display:inline-grid;place-items:center;width:36px;height:36px;border-radius:11px;flex:none}
        .bk-ic svg{width:20px;height:20px}
        .bk-pill{display:inline-flex;font-size:11px;font-weight:700;border-radius:99px;padding:3px 9px;margin-right:6px;white-space:nowrap}
        .bk-live{background:#DCEDE5;color:#2B7660}.bk-next{background:#F2E4BE;color:#8A661C}.bk-later{background:#F3DDE1;color:#7A1E2B}
        .bk-b-ex{background:#F6E3BC;color:#6A4708}.bk-b-bu{background:#F3D3C8;color:#6E2414}.bk-b-ma{background:#CFE8DE;color:#174D3E}.bk-pale{background:#F3EBDB;color:#62594A}
        /* cover */
        .bk-cover{background:radial-gradient(120% 90% at 70% 40%,#165845,#0D3A2F 55%,#082920);color:#fff;padding:0}
        .bk-cover-frame{position:absolute;inset:16px;border:1.5px solid rgba(233,207,134,.6);border-radius:8px;box-shadow:inset 0 0 0 6px rgba(13,58,47,1),inset 0 0 0 7px rgba(233,207,134,.3)}
        .bk-cover-in{position:absolute;inset:44px 40px 40px;display:flex;flex-direction:column}
        .bk-cover-h{font:400 50px/1.02 var(--bk-serif),Georgia,serif;margin:26px 0 0;color:#FFF8E6;letter-spacing:-.01em}
        .bk-cover-h em{color:#E9CF86}
        .bk-cover-art{flex:1;display:grid;place-items:center;margin-top:6px}
        .bk-cover-art svg{max-height:420px}
        .bk-cover-sub{font:italic 400 18px var(--bk-serif),Georgia,serif;color:#E9CF86;margin:0;text-align:center}
        .bk-backcover .bk-cover-in{align-items:center}
        .bk-endpaper{background:#0D3A2F;background-image:radial-gradient(circle at 10px 10px,rgba(233,207,134,.18) 2px,transparent 2.5px),radial-gradient(circle at 30px 30px,rgba(233,207,134,.1) 2px,transparent 2.5px);background-size:40px 40px;display:grid;place-items:center}
        .bk-endmark{display:flex;flex-direction:column;align-items:center;gap:6px;padding:26px 34px;border:1px solid rgba(233,207,134,.45);border-radius:8px;background:#0D3A2F}
        .bk-endmark .bk-wm{font-size:26px}
        .bk-endmark span:last-child{font:italic 400 18px var(--bk-serif),Georgia,serif;color:#E9CF86}
        .bk-titlepage .bk-body{align-items:center;justify-content:center;text-align:center}
        .bk-sig{font:italic 400 24px var(--bk-serif),Georgia,serif;color:#8A661C;margin-top:8px}
        /* contents */
        .bk-toc{list-style:none;margin:8px 0 0;padding:0}
        .bk-toc li{display:grid;grid-template-columns:36px 1fr auto;gap:10px;align-items:baseline;padding:6.5px 0;border-bottom:1px solid #E5D9C3;font-size:14.5px;font-weight:600}
        .bk-toc b{font:italic 400 19px var(--bk-serif),Georgia,serif;color:#8A661C}
        .bk-toc i{font-style:normal;color:#7A705F;font-weight:600}
        .bk-gets{list-style:none;margin:0;padding:0;display:grid;gap:9px}
        .bk-gets li{display:grid;grid-template-columns:28px 1fr;gap:10px;align-items:start;font-size:14px}
        .bk-n1{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;background:#0D3A2F;color:#E9CF86;font:italic 400 15px var(--bk-serif),Georgia,serif}
        .bk-nums{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:12px;margin-top:14px;flex:1}
        .bk-num{background:#FFFDF8;border:1px solid #E5D9C3;border-radius:16px;padding:16px;display:flex;flex-direction:column;justify-content:center}
        .bk-num b{display:block;font:400 60px/1 var(--bk-serif),Georgia,serif;background:linear-gradient(100deg,#A67B2C,#D9B860 30%,#9C7428 55%,#D2B05A 75%,#A97E2E);-webkit-background-clip:text;background-clip:text;color:transparent}
        .bk-num span{font-size:14px;font-weight:600;color:#62594A}
        .bk-steps{display:grid;gap:8px}
        .bk-step{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:center}
        .bk-step>span:first-child{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;color:#fff;font:italic 400 17px var(--bk-serif),Georgia,serif}
        .bk-era{display:grid;gap:8px;flex:1;grid-auto-rows:1fr}
        .bk-era div{display:grid;grid-template-columns:30px 90px 1fr;gap:10px;align-items:center;padding:8px 10px;border-radius:12px;background:#F4ECDC}
        .bk-era i{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#FFFDF8;border:1.5px solid #E5D9C3;font-style:normal;font-weight:700;font-size:12px}
        .bk-era span{font-size:13.5px;color:#62594A}
        .bk-era .bk-now{background:#0D3A2F;color:#FFF8E6}
        .bk-era .bk-now span{color:#CFE0D6}
        .bk-era .bk-now i{background:#C9A24A;border-color:#E9CF86;color:#20160A}
        .bk-legend{display:flex;flex-wrap:wrap;gap:12px;margin-top:10px;font-size:12.5px;font-weight:600}
        .bk-legend span{display:inline-flex;align-items:center;gap:6px}
        .bk-legend i{width:12px;height:12px;border-radius:3px}
        .bk-draw{stroke-dasharray:900;animation:bk-draw 2.4s ease-out both}
        .bk-cando{display:grid;gap:10px;flex:1;grid-auto-rows:1fr}
        .bk-cd{display:grid;grid-template-columns:100px 1fr;gap:12px;align-items:center;padding:12px 16px;border-radius:14px;background:#FFFDF8;border:1px solid #E5D9C3;border-left:5px solid}
        .bk-cd b{font:400 23px/1.1 var(--bk-serif),Georgia,serif}
        .bk-cd small{display:block;font-size:11px;font-weight:700;color:#7A705F;margin-top:3px}
        .bk-cd ul,.bk-feat ul,.bk-terms ul,.bk-road ul,.bk-list{margin:0;padding-left:16px;display:grid;gap:3px;font-size:14px}
        .bk-table{width:100%;border-collapse:collapse;font-size:13px;background:#FFFDF8;border:1px solid #E5D9C3;border-radius:14px;overflow:hidden}
        .bk-table th,.bk-table td{padding:11px 8px;border-bottom:1px solid #E5D9C3;text-align:left;vertical-align:top}
        .bk-table th{background:#F4ECDC;font-size:11.5px;color:#62594A}
        .bk-table td:first-child{font-weight:700}
        .bk-table tr:last-child td{border-bottom:0}
        .bk-matrix td,.bk-matrix th{text-align:center;padding:6px 5px}
        .bk-matrix td:first-child,.bk-matrix th:first-child{text-align:left}
        .bk-lv{display:inline-block;width:9px;height:9px;border-radius:50%;margin:0 1.5px;background:#E5D9C3}
        .bk-lv.on{background:#2B7660}
        .bk-cmp td:nth-child(2),.bk-cmp td:nth-child(3),.bk-cmp th:nth-child(2),.bk-cmp th:nth-child(3){text-align:center}
        .bk-yes{color:#2B7660;font-weight:800}
        .bk-demo{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:4px;flex:1;min-height:0}
        .bk-blocks{display:grid;gap:8px;align-content:center}
        .bk-blk{border-radius:11px;padding:11px 12px;font-weight:700;font-size:13.5px;color:#fff;animation:bk-lit 8s infinite}
        .bk-in{margin-left:14px}
        .bk-world{border-radius:14px;overflow:hidden;align-self:center}
        .bk-period{display:grid;grid-template-columns:170px 1fr;gap:16px;align-items:center}
        .bk-seg{display:grid;gap:10px;font-size:13.5px}
        .bk-seg div{display:grid;grid-template-columns:12px 1fr;gap:8px}
        .bk-seg i{width:12px;height:12px;border-radius:3px;margin-top:4px}
        .bk-worlds{display:grid;gap:12px;flex:1;grid-auto-rows:1fr;min-height:0}
        .bk-world-card{display:grid;grid-template-columns:236px 1fr;gap:16px;align-items:center;padding-left:12px;background:#FFFDF8;border:1px solid #E5D9C3;border-radius:16px;overflow:hidden;padding-right:14px;min-height:0}
        .bk-world-card>div:last-child{align-self:center}
        .bk-world-card h4{font-size:17px}
        .bk-world-card .bk-art svg{border-radius:12px;box-shadow:0 8px 18px -12px rgba(0,0,0,.45)}
        .bk-world-card p{font-size:13.5px;margin:0 0 10px}
        .bk-guards{display:grid;gap:8px;flex:1;grid-auto-rows:1fr}
        .bk-guard{display:grid;grid-template-columns:36px 1fr;gap:12px;align-items:center;padding:9px 13px;border-radius:13px;background:#FFFDF8;border:1px solid #E5D9C3}
        .bk-guard b{display:block;font-size:14.5px}
        .bk-guard .bk-muted{font-size:13px}
        .bk-feat{display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:1;grid-auto-rows:1fr}
        .bk-feat h4{font-size:17px;margin-bottom:8px}
        .bk-feat .bk-card:last-child{grid-column:span 2}
        .bk-mworlds{display:grid;gap:7px}
        .bk-mworlds div{display:grid;grid-template-columns:100px 1fr;gap:10px;padding:10px 13px;border-radius:12px;background:#FFFDF8;border:1px solid #E5D9C3;font-size:13.5px}
        .bk-cert{position:relative;margin-top:14px;border-radius:14px;padding:20px 18px;background:radial-gradient(120% 120% at 50% 0,#14503F,#0D3A2F 60%);border:3px solid #C9A24A;box-shadow:inset 0 0 0 5px #0D3A2F,inset 0 0 0 6px rgba(233,207,134,.5);color:#fff}
        .bk-cert-t{text-align:center;font:700 10px/1 var(--font-display,sans-serif);letter-spacing:.14em;color:#E9CF86}
        .bk-cert-n{text-align:center;font:italic 400 34px/1.1 var(--bk-serif),Georgia,serif;color:#EBD08A;margin:12px 0 4px}
        .bk-cert-s{text-align:center;font-size:12px;color:#D5E6DC}
        .bk-cert-r{display:flex;justify-content:space-between;align-items:end;gap:8px;margin-top:14px;font-size:10.5px;color:#CFE0D6}
        .bk-cert-r span:last-child{display:flex;align-items:center;gap:8px}
        .bk-qr{display:inline-block;width:42px;height:42px;background:repeating-conic-gradient(#fff 0 25%,#0D3A2F 0 50%) 0 0/10px 10px;border:3px solid #fff;border-radius:4px}
        .bk-sample{position:absolute;top:8px;right:10px;font-size:9px;font-weight:800;background:#C9A24A;color:#2A1E05;padding:2px 6px;border-radius:5px}
        .bk-ben{display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:1;grid-auto-rows:1fr}
        .bk-ben h4{font-size:15.5px}
        .bk-ben .bk-card{padding:12px}
        .bk-ben h4{margin-top:8px}
        .bk-ben p{font-size:13px;margin:0;color:#CFE0D6}
        .bk-adm{display:grid;grid-template-columns:1fr 1fr;gap:8px}
        .bk-adm div{padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(233,207,134,.28);font-size:13px;color:#CFE0D6}
        .bk-adm i{font:italic 400 20px var(--bk-serif),Georgia,serif;color:#E9CF86;margin-right:8px}
        .bk-adm b{color:#FFF8E6;font-size:13px;margin-right:6px}
        .bk-phones{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:6px 0 14px;flex:1;min-height:0}
        .bk-phone{border-radius:26px;background:#1C1A17;padding:8px}
        .bk-phone .bk-art svg{border-radius:20px}
        .bk-scr{border-radius:20px;background:#FBF7EF;overflow:hidden;height:100%}
        .bk-phd{background:#0D3A2F;color:#CFE0D6;padding:12px;font-size:11px}
        .bk-phd b{display:block;font:400 18px/1.15 var(--bk-serif),Georgia,serif;color:#FFF8E6;margin-top:4px}
        .bk-pbd{padding:12px;display:grid;gap:9px;font-size:13px}
        .bk-pbd div{display:flex;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;background:#F3EBDB}
        .bk-pbd b{color:#2B7660}
        .bk-pbd small{font-size:10px;color:#7A705F}
        .bk-ticks{margin:0;padding-left:18px;display:grid;gap:6px;font-size:14px}
        .bk-pass{display:grid;grid-template-columns:110px 1fr;gap:16px;align-items:center}
        .bk-badges{display:grid;grid-template-columns:repeat(6,36px);gap:10px;margin-top:14px}
        .bk-bars,.bk-prog{display:grid;gap:10px;margin-top:16px;font-size:13.5px}
        .bk-bars div,.bk-prog div{display:grid;grid-template-columns:110px 1fr 46px;gap:8px;align-items:center}
        .bk-bars s,.bk-prog s{display:block;height:8px;border-radius:99px;background:#E5D9C3;text-decoration:none;overflow:hidden}
        .bk-bars i{display:block;height:100%;background:linear-gradient(100deg,#A67B2C,#EBD08A 50%,#B98B35)}
        .bk-prog i{display:block;height:100%;background:#2B7660}
        .bk-mock{background:#FFFDF8;border:1px solid #E5D9C3;border-radius:18px;padding:16px;display:grid;gap:12px;flex:1;align-content:center}
        .bk-code{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:12px;background:#F4ECDC}
        .bk-code small{display:block;font-size:11px;color:#62594A;font-weight:700}
        .bk-code b{font:400 26px/1 var(--bk-serif),Georgia,serif;letter-spacing:.1em}
        .bk-kids{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
        .bk-kids .bk-ic{width:100%;height:auto;aspect-ratio:1}
        .bk-week{display:grid;grid-template-columns:repeat(30,1fr);gap:2px;margin:10px 0 14px}
        .bk-week i{height:22px;border-radius:3px;position:relative;opacity:.75}
        .bk-week i.ev{opacity:1}
        .bk-week i.ev::after{content:"";position:absolute;left:50%;top:-8px;width:6px;height:6px;margin-left:-3px;border-radius:50%;background:#C9A24A}
        .bk-terms{display:grid;gap:10px;flex:1;grid-auto-rows:1fr}
        .bk-terms div{border-radius:14px;padding:12px 16px;color:#fff;display:flex;flex-direction:column;justify-content:center}
        .bk-terms small{font-size:11px;font-weight:700;opacity:.9}
        .bk-terms h4{color:#fff;font-size:19px;margin:2px 0 8px}
        .bk-road{display:grid;gap:10px;flex:1;grid-auto-rows:1fr}
        .bk-road div{background:#FFFDF8;border:1px solid #E5D9C3;border-radius:14px;padding:12px 16px;display:flex;flex-direction:column;justify-content:center}
        .bk-road ul{margin-top:6px;grid-template-columns:1fr 1fr;column-gap:16px}
        .bk-flow{display:grid;gap:9px;flex:1;grid-auto-rows:1fr}
        .bk-flow div{display:grid;grid-template-columns:34px 1fr;gap:12px;align-items:center;font-size:14.5px;padding:0 12px;border-radius:12px;background:#FFFDF8;border:1px solid #E5D9C3}
        .bk-flow i{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:#0D3A2F;color:#E9CF86;font:italic 400 15px var(--bk-serif),Georgia,serif}
        .bk-measure{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
        .bk-measure div{background:#FFFDF8;border:1px solid #E5D9C3;border-radius:12px;padding:10px}
        .bk-measure b{display:block;font:400 30px/1 var(--bk-serif),Georgia,serif;color:#2B7660}
        .bk-measure span{font-size:12.5px;color:#62594A}
        .bk-faq{display:grid;gap:8px;flex:1;grid-auto-rows:1fr}
        .bk-faq div{background:#FFFDF8;border:1px solid #E5D9C3;border-radius:12px;padding:10px 14px;font-size:13.5px;display:flex;flex-direction:column;justify-content:center}
        .bk-faq b{display:block;font-size:14.5px}
        .bk-contact{display:grid;gap:10px;margin-top:16px}
        .bk-contact a{display:block;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.07);border:1px solid rgba(233,207,134,.35);color:#fff;text-decoration:none}
        .bk-contact small{display:block;font-size:11px;font-weight:700;color:#E9CF86}
        .bk-contact b{font-size:18px}
        .bk-fine{margin-top:auto;font-size:10.5px;color:#9FBDB0}
        /* motion (only on the pages in view; FlipBook pauses the rest) */
        @keyframes bk-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
        @keyframes bk-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
        @keyframes bk-pop{0%,30%{transform:scale(0);opacity:0}40%{transform:scale(1.25);opacity:1}48%,90%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:0}}
        @keyframes bk-fill{0%,35%{transform:scaleY(.15)}55%,100%{transform:scaleY(1)}}
        @keyframes bk-glow{0%,100%{opacity:.3}50%{opacity:1}}
        @keyframes bk-spin{to{transform:rotate(360deg)}}
        @keyframes bk-throw{0%{transform:translate(0,0);opacity:0}10%{opacity:1}45%{transform:translate(-150px,10px);opacity:1}55%{transform:translate(-120px,-40px) rotate(-30deg);opacity:.9}70%,100%{transform:translate(-60px,-140px) rotate(-70deg);opacity:0}}
        @keyframes bk-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
        @keyframes bk-draw{from{stroke-dashoffset:900}to{stroke-dashoffset:0}}
        @keyframes bk-lit{0%,12%{box-shadow:0 0 0 0 rgba(233,207,134,0)}4%,9%{box-shadow:0 0 0 4px #E9CF86,0 0 18px #E9CF86}}
        .bk-bob{animation:bk-bob 4s ease-in-out infinite}
        .bk-bob2{animation:bk-bob 5s ease-in-out infinite .8s}
        .bk-bob3{animation:bk-bob 4.6s ease-in-out infinite 1.6s}
        .bk-eye{transform-box:fill-box;transform-origin:center;animation:bk-blink 5s infinite}
        .bk-star{transform-box:fill-box;transform-origin:center;animation:bk-pop 6s infinite}
        .bk-bowl{transform-box:fill-box;transform-origin:bottom;animation:bk-fill 6s infinite}
        .bk-gl{animation:bk-glow 2.4s ease-in-out infinite}
        .bk-spin{animation:bk-spin 40s linear infinite}
        .bk-trick{animation:bk-throw 4.5s ease-in infinite}
        .bk-pulse{transform-box:fill-box;transform-origin:center;animation:bk-pulse 2.4s ease-in-out infinite}
      `}</style>
    </div>
  );
}
