// Turns the atlas + hand-written content into the booklet's HTML.
// Pure function of its inputs: build.mjs runs it twice (pass 1 finds page numbers).
import { adminAdded, adminTabs, glossary, hqModules, intro, method } from './content.mjs';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Escaped text; [FILL: …] placeholders become a visible highlight (draft builds only). */
const t = (s) => esc(s).replace(/\[FILL: ([^\]]+)\]/g, '<span class="fill">to fill: $1</span>');

export const siteUrl = (href) => `https://tieedu.in${href}`;
/** QR targets carry a campaign tag so print traffic can be told apart. */
export const qrUrl = (href) => `${siteUrl(href)}${href.includes('?') ? '&' : '?'}utm_source=tieedu-book&utm_medium=print`;
const shown = (href) => `tieedu.in${href === '/' ? '' : href}`;

const AUD_CHAPTER = {
  student: 'students',
  fresher: 'freshers',
  parent: 'parents',
  college: 'colleges',
  teacher: 'teachers',
  school: 'schools',
  recruiter: 'recruiters',
};
const AUD_SHORT = {
  student: 'Students', fresher: 'Freshers', parent: 'Parents', college: 'Colleges',
  teacher: 'Teachers', school: 'Schools', recruiter: 'Recruiters', fellowship: 'Fellowship',
};
const OPENER_LINE = {
  intro: 'Placement preparation, company by company — and a clear view of it for everyone around the student.',
  method: 'Plan · Train · Test · Track: the one route every feature sits on.',
  map: 'Find the chapters written for you.',
  students: 'From first year to the offer letter.',
  freshers: 'Graduated or job-hunting: your next test, round by round.',
  courses: 'A course for every branch. Most are free; every one ends in a certificate.',
  companies: 'Know every round before you walk into it.',
  practice: 'Practise in the real pattern, under real time.',
  proof: 'Certificates and proof anyone can check.',
  parents: 'See how your child is preparing — only with their invitation.',
  colleges: 'Your batch’s placement readiness in one screen.',
  teachers: 'Know who really did the work.',
  schools: 'Your school on TiEEdu.',
  recruiters: 'Hire on tested skills.',
  community: 'Study together, keep a streak, earn coins.',
  trust: 'Built so you can check us.',
  quickstart: 'One card per reader. Cut, pin, share.',
  faq: 'Short answers, and the words we use.',
  team: 'For the TiEEdu team only. Do not share outside the team.',
};
const BRANCH_LABEL = {
  year1: 'First year', cse: 'CSE', 'ai-ds': 'AI & Data', ece: 'ECE', eee: 'EEE',
  mech: 'Mechanical', civil: 'Civil', career: 'Career skills',
};
const BRANCH_ORDER = ['career', 'cse', 'ai-ds', 'year1', 'ece', 'eee', 'mech', 'civil'];

const priceText = (p) => (p.kind === 'free' ? 'Free' : p.kind === 'paid' ? `₹${p.fromInr.toLocaleString('en-IN')}` : p.note || '');
/** Table cells: one or two words; the full note is on the feature card. */
const shortPrice = (p) => (p.kind === 'mixed' ? (/free/i.test(p.note) ? 'Free + paid' : 'Varies') : priceText(p));
function priceChip(p) {
  const label = priceText(p);
  if (!label) return '';
  return `<span class="chip ${p.kind === 'free' ? 'free' : 'paid'}">${t(label)}</span>`;
}
function statusChip(f) {
  if (f.status === 'login') return `<span class="chip login">${f.category === 'portals' ? 'Sign-in needed' : 'Free account'}</span>`;
  if (f.status === 'thin') return '<span class="chip thin">Early</span>';
  if (f.status === 'coming-soon') return '<span class="chip soon">Coming soon</span>';
  return '';
}

// ---------------------------------------------------------------------------

export function renderBook({ atlas, edition, draft, fillCount, qr, pages, markers, cssHref }) {
  const cat = (id) => atlas.categories.find((c) => c.id === id);
  const feat = new Map(atlas.features.map((f) => [f.id, f]));
  const chapters = atlas.chapters;
  const chNo = (id) => chapters.find((c) => c.id === id)?.number;
  const pad = (n) => String(n).padStart(2, '0');
  const pageOf = (id) => (pages && pages[id] ? String(pages[id]) : '00');
  const mk = (id) => (markers ? `<span class="mk">@@CH:${id}@@</span>` : '');
  const qrSvg = (href) => qr.get(qrUrl(href)) || '';

  const opener = (c) => `
    <div class="opener${c.internal ? ' internal' : ''}">${mk(c.id)}
      <div class="num">CHAPTER ${pad(c.number)}</div>
      <h2>${esc(c.title)}</h2>
      <p>${esc(OPENER_LINE[c.id] || '')}</p>
    </div>`;

  const featureBlock = (f) => `
    <div class="feature">
      <div>
        <div class="top"><span class="chip cat-${f.category}">${esc(cat(f.category)?.label)}</span>${priceChip(f.pricing)}${statusChip(f)}</div>
        <h4>${esc(f.name)}</h4>
        <p class="link mono">${esc(shown(f.href))}</p>
        <p class="what">${t(f.what)}</p>
        ${f.detail ? `<p class="detail">${t(f.detail)}</p>` : ''}
        <p class="who">For: ${f.for.map((a) => AUD_SHORT[a]).join(', ')}</p>
        <ol class="steps">${f.steps.map((s) => `<li>${t(s)}</li>`).join('')}</ol>
      </div>
      <div class="side">${f.status === 'coming-soon' ? '<span class="chip soon">Not open yet</span>' : `${qrSvg(f.href)}<div class="scan">Scan to open</div>`}</div>
    </div>`;

  const blocksFor = (chapterId, heading = '') => {
    const list = atlas.features.filter((f) => f.chapter === chapterId);
    if (!list.length) return '';
    const [first, ...rest] = list;
    // The heading travels with the first card so it never sits alone at a page foot.
    return `<div class="keep">${heading}${featureBlock(first)}</div>${rest.map(featureBlock).join('')}`;
  };

  const audHead = (a) => `
    <div class="aud">
      <div>
        <p class="eyebrow">For ${AUD_SHORT[a.id].toLowerCase()}</p>
        <p class="title">${t(a.title)}</p>
        ${a.promise ? `<p class="promise">${t(a.promise)}</p>` : ''}
        <h4>Your first 3 steps</h4>
        <ol class="steps">${a.firstSteps.map((s) => `<li>${t(s)}</li>`).join('')}</ol>
      </div>
      <div class="qrbox">${qrSvg(`/everything?for=${a.id}`)}<div class="cap">Your view on the website</div><div class="url">tieedu.in/everything?for=${a.id}</div></div>
    </div>
    ${glance(a)}
    ${a.downloadIds.length ? `<p class="small">Short guide for you: ${a.downloadIds.map((id) => atlas.downloads.find((d) => d.id === id)).filter(Boolean).map((d) => `<strong>${esc(d.title)}</strong> (${esc(shown(d.href))})`).join(' · ')}</p>` : ''}`;

  // "At a glance": with a long list (students) the one-liners live on the cards, so the
  // table stays compact; short lists keep a "What it does" column.
  const glance = (a) => {
    const list = a.featureIds.map((id) => feat.get(id)).filter(Boolean);
    const compact = list.length > 12;
    const row = (f) =>
      `<tr><td><strong>${esc(f.name)}</strong></td>${compact ? '' : `<td>${t(f.what)}</td>`}<td class="url">${esc(shown(f.href))}</td><td class="price">${t(shortPrice(f.pricing))}</td><td class="mono small">${pad(chNo(f.chapter))}</td></tr>`;
    const cols = compact
      ? '<colgroup><col style="width:42%"><col style="width:33%"><col style="width:16%"><col style="width:9%"></colgroup>'
      : '<colgroup><col style="width:21%"><col style="width:39%"><col style="width:20%"><col style="width:14%"><col style="width:6%"></colgroup>';
    return `<h3><span class="eyebrow">Everything for you</span>${list.length} features, at a glance</h3>
    <table class="glance${compact ? ' compact' : ''}">${cols}
      <thead><tr><th>Feature</th>${compact ? '' : '<th>What it does</th>'}<th>Where</th><th>Price</th><th>Ch</th></tr></thead>
      <tbody>${list.map(row).join('')}</tbody>
    </table>`;
  };

  const audienceFor = (chapterId) => atlas.audiences.find((a) => AUD_CHAPTER[a.id] === chapterId);

  // ------------------------------------------------------------------ chapters
  const body = {
    intro: () => `
      <p class="lead">${esc(intro.lead)}</p>
      ${intro.problem.map((p) => `<p>${esc(p)}</p>`).join('')}
      <h3><span class="eyebrow">Who it is for</span>Seven kinds of readers, one platform</h3>
      <div class="grid3">${atlas.audiences.map((a) => `<div class="box tint"><h4>${esc(a.label)}</h4><p class="small">${t(a.promise)}</p></div>`).join('')}</div>
      <div class="keep"><h3><span class="eyebrow">What we hold ourselves to</span>Four promises</h3>
      <div class="grid2">${intro.principles.map((p) => `<div class="box"><h4>${esc(p.title)}</h4><p>${esc(p.text)}</p></div>`).join('')}</div></div>
`,

    method: () => {
      const stage = (id, i) => `
        <div class="stage ${id}"><div class="n">0${i + 1}</div><h4>${esc(cat(id).label)}</h4><p>${esc(method.stages[id])}</p>
        <ul>${atlas.features.filter((f) => f.category === id).map((f) => `<li>${esc(f.name)}</li>`).join('')}</ul></div>`;
      return `
      <p class="lead">${esc(method.lead)}</p>
      <div class="ttt">${['plan', 'train', 'test', 'track'].map(stage).join('')}</div>
      <h3><span class="eyebrow">Around the route</span>Proof, safety, community and portals</h3>
      <div class="around">${['prove', 'placements', 'community', 'portals']
        .map((id) => `<div><h4>${esc(cat(id).label)}</h4><p class="small">${esc(cat(id).line)}</p><ul>${atlas.features.filter((f) => f.category === id).map((f) => `<li>${esc(f.name)}</li>`).join('')}</ul></div>`)
        .join('')}</div>`;
    },

    map: () => `
      <p class="lead">Start with your own chapter. It lists everything for you and points to the chapters with the details.</p>
      <table style="table-layout:fixed"><colgroup><col style="width:22%"><col style="width:17%"><col style="width:27%"><col style="width:34%"></colgroup>
        <thead><tr><th>If you are</th><th>Read</th><th>Also useful</th><th>Start at</th></tr></thead>
        <tbody>${atlas.audiences
          .map((a) => {
            const own = chNo(AUD_CHAPTER[a.id]);
            const also = [...new Set(a.featureIds.map((id) => feat.get(id)?.chapter).filter(Boolean).map(chNo))]
              .filter((n) => n && n !== own)
              .sort((x, y) => x - y);
            return `<tr><td><strong>${esc(a.label)}</strong></td><td class="mono" style="white-space:nowrap">ch ${pad(own)} · p ${pageOf(AUD_CHAPTER[a.id])}</td><td class="mono small">${also.map(pad).join(', ')}</td><td class="url">${esc(shown(a.portal.href))}</td></tr>`;
          })
          .join('')}</tbody>
      </table>
      <div class="box tint keep"><h4>Want everything on one screen?</h4><p>Open <strong>tieedu.in/everything</strong>. Pick who you are and the page shows your features and your first three steps. It always matches this book.</p></div>`,

    students: () => {
      const a = audienceFor('students');
      return `${a ? audHead(a) : ''}
      <h3><span class="eyebrow">Your route</span>From first year to offer letter</h3>
      <div class="journey">${atlas.journey
        .map(
          (s, i) => `<div class="stage"><div class="dot">${i + 1}</div><div class="card"><p class="eyebrow">${esc(s.label)}</p><h4>${esc(s.goal)}</h4>
          <ul>${s.doThis.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
          <p class="uses">Uses: ${s.featureIds.map((id) => feat.get(id)?.name).filter(Boolean).map(esc).join(' · ')}</p></div></div>`,
        )
        .join('')}</div>
      ${blocksFor('students', '<h3><span class="eyebrow">In detail</span>Student features</h3>')}`;
    },

    freshers: () => {
      const a = audienceFor('freshers');
      return a ? audHead(a) : '';
    },

    courses: () => {
      const rows = BRANCH_ORDER.filter((b) => atlas.courses.some((c) => c.branch === b))
        .map((b) => {
          const list = atlas.courses
            .filter((c) => c.branch === b)
            .sort((x, y) => (x.priceInr === null ? 0 : 1) - (y.priceInr === null ? 0 : 1) || x.title.localeCompare(y.title));
          return `<tr><td colspan="5" style="background:var(--paper-2)"><strong>${esc(BRANCH_LABEL[b])}</strong> <span class="small">· ${list.length} course${list.length === 1 ? '' : 's'}</span></td></tr>${list
            .map(
              (c) =>
                `<tr><td>${esc(c.title)}</td><td style="text-transform:capitalize">${esc(c.level)}</td><td class="mono">${c.hours} h</td><td style="text-transform:capitalize">${esc(c.certificate)}</td><td class="price">${c.priceInr === null ? '<span class="chip free">Free</span>' : `<span class="chip paid">₹${c.priceInr.toLocaleString('en-IN')}</span>`}</td></tr>`,
            )
            .join('')}`;
        })
        .join('');
      const free = atlas.courses.filter((c) => c.priceInr === null).length;
      return `${blocksFor('courses')}
      <h3 class="page-break"><span class="eyebrow">The catalogue</span>All ${atlas.courses.length} courses — ${free} free</h3>
      <p class="small">Open any course at tieedu.in/courses, or a branch at tieedu.in/courses/branch/&lt;branch&gt;. Prices as of ${esc(atlas.asOf)}.</p>
      <table><thead><tr><th>Course</th><th>Level</th><th>Hours</th><th>Certificate</th><th>Price</th></tr></thead><tbody>${rows}</tbody></table>`;
    },

    companies: () => {
      const full = atlas.companies.filter((c) => c.depth === 'full');
      const guides = atlas.companies.filter((c) => c.depth === 'guide');
      return `${blocksFor('companies')}
      <div class="box tint keep"><h4>How company prep is priced</h4><p>Guides are free. Paid prep modules are ₹99 each, and buying more together costs less: 2 for ₹169, 3 for ₹219, all 4 for ₹249. The price you see is the price you pay.</p></div>
      <div class="keep"><h3><span class="eyebrow">Full prep hubs</span>${full.length} companies with modules and tests</h3>
      <table><thead><tr><th>Company</th><th>What the hub has</th><th>Where</th></tr></thead><tbody>${full
        .map((c) => `<tr><td><strong>${esc(c.name)}</strong></td><td>${t(c.prep || 'Guide')}</td><td class="url">tieedu.in/company/${esc(c.slug)}</td></tr>`)
        .join('')}</tbody></table></div>
      <h3><span class="eyebrow">Company guides</span>${guides.length} more companies: CTC, rounds, eligibility</h3>
      <p>${guides.map((c) => esc(c.name)).join(' · ')}</p>`;
    },

    colleges: () => {
      const a = audienceFor('colleges');
      return `${a ? audHead(a) : ''}
      <div class="box tint keep"><h4>Rules every college portal keeps</h4>
        <ul><li>Nudges to students go out only after the TPO Head approves them.</li>
        <li>Report PDFs carry aggregates only — no individual student data.</li>
        <li>Campus Track shows each person only their own scope: heads see every batch, trainers their own batch, students their own scores.</li></ul></div>
      ${blocksFor('colleges', '<h3><span class="eyebrow">In detail</span>College portals</h3>')}`;
    },

    trust: () => `${blocksFor('trust')}
      <h3><span class="eyebrow">Our rules</span>What you can hold us to</h3>
      <div class="grid2">
        <div class="box"><h4>Honest prices</h4><p>The price you see is the price you pay. Refunds follow the written policy at tieedu.in/refund-policy.</p></div>
        <div class="box"><h4>Your data</h4><p>We never sell it. Optional cookies and marketing stay off until you say yes. Details: tieedu.in/privacy.</p></div>
        <div class="box"><h4>Students stay anonymous</h4><p>Only verified recruiters can search, and contact details are shared only when the student accepts.</p></div>
        <div class="box"><h4>Parents by invitation</h4><p>A parent sees progress only through a private link the student creates, and the student can switch it off at any time.</p></div>
      </div>`,

    quickstart: () => `
      <p class="lead">Cut along the dashed line and hand each card to the right person, or pin it on a notice board.</p>
      <div class="qs">${atlas.audiences
        .map(
          (a) => `<div class="card"><span class="scissors">✂</span><p class="eyebrow">${esc(a.label)}</p><h4>${t(a.title)}</h4>
          <ol class="steps">${a.firstSteps.map((s) => `<li>${t(s)}</li>`).join('')}</ol>
          <div class="bottom">${qrSvg(`/everything?for=${a.id}`)}<div><p class="small">Scan for your view of TiEEdu</p><div class="url">tieedu.in/everything?for=${a.id}</div><p class="small" style="margin-top:2mm">Then: <strong>${esc(shown(a.portal.href))}</strong></p></div></div></div>`,
        )
        .join('')}</div>`,

    faq: () => `
      <div class="faq">${atlas.faq.map((f) => `<div class="q"><h4>${esc(f.q)}</h4><p>${t(f.a)}</p></div>`).join('')}</div>
      <h3 class="page-break"><span class="eyebrow">Glossary</span>Words used in this book</h3>
      <dl class="gloss">${glossary.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`,

    team: () => `
      <p class="lead">This appendix is printed only in the team edition. It lists the internal tools behind the features in this book.</p>
      <h3><span class="eyebrow">Admin panel · tieedu.in/admin</span>Tabs and what they manage</h3>
      <p class="small">From the sitemap sheet of 4 Nov 2026.</p>
      <table><thead><tr><th>Group</th><th>Tab</th><th>Manages</th></tr></thead><tbody>${adminTabs
        .map(([g, tab, m]) => `<tr><td>${esc(g)}</td><td><strong>${esc(tab)}</strong></td><td>${esc(m)}</td></tr>`)
        .join('')}</tbody></table>
      <p><strong>Added since that sheet:</strong> ${adminAdded.map(esc).join(' · ')}.</p>
      <h3 class="page-break"><span class="eyebrow">Fellowship HQ · /hq</span>Operations portal for the GLA Fellowship</h3>
      <div class="box tint keep"><p><strong>Status on ${esc(atlas.asOf)}:</strong> built on branch feat/fellowship-hq and not deployed yet. The public fellowship pages are not live either.</p></div>
      <table><thead><tr><th>Module</th><th>Use</th></tr></thead><tbody>${hqModules
        .map(([m, u]) => `<tr><td><strong>${esc(m)}</strong></td><td>${esc(u)}</td></tr>`)
        .join('')}</tbody></table>`,
  };
  // Audience chapters that are only head + blocks.
  for (const id of ['parents', 'teachers', 'schools', 'recruiters']) {
    body[id] = () => {
      const a = audienceFor(id);
      return `${a ? audHead(a) : ''}${blocksFor(id, '<h3><span class="eyebrow">In detail</span>How each one works</h3>')}`;
    };
  }
  for (const id of ['practice', 'proof', 'community']) body[id] = () => blocksFor(id);

  // --------------------------------------------------------------- cover etc.
  const ring = `
    <svg class="ring" viewBox="0 0 300 300" aria-hidden="true">
      <g transform="rotate(-90 150 150)" fill="none" stroke-width="20" stroke-linecap="round">
        ${[0, 1, 2, 3]
          .map((i) => {
            const r = 118, c = 2 * Math.PI * r, seg = c / 4 - 14;
            return `<circle cx="150" cy="150" r="${r}" stroke="${i === 0 ? '#FFA41B' : `rgba(255,255,255,${0.16 + i * 0.07})`}" stroke-dasharray="${seg} ${c - seg}" stroke-dashoffset="${-(i * c) / 4 - 7}"/>`;
          })
          .join('')}
      </g>
      <text x="150" y="146" text-anchor="middle" fill="#fff" font-family="Poppins" font-weight="700" font-size="58">3T</text>
      <text x="150" y="176" text-anchor="middle" fill="rgba(255,255,255,0.7)" font-family="Mukta" font-size="12">Plan · Train · Test · Track</text>
    </svg>`;

  const cover = `
    <section class="cover"><div class="glow"></div>${ring}
      ${draft ? `<div class="draft-flag">DRAFT · ${fillCount} detail${fillCount === 1 ? '' : 's'} to fill</div>` : ''}
      <div class="inner">
        <img class="logo" src="../../../frontend/public/logo.svg" alt="TiEEdu">
        <div class="tag">${esc(atlas.brand.tagline)}</div>
        <h1>The TiEEdu Book <em>2026–27</em></h1>
        <p class="sub">Everything TiEEdu does, who each part is for, and exactly what to do next.${edition === 'team' ? ' Team edition.' : ''}</p>
        <div class="who">${atlas.audiences.map((a) => `<span>${esc(AUD_SHORT[a.id])}</span>`).join('')}</div>
        <div class="foot"><span>tieedu.in</span><span>Updated ${esc(atlas.asOf)}</span></div>
      </div>
    </section>`;

  const toc = `
    <section class="toc">${mk('toc')}
      <p class="eyebrow">Inside</p>
      <h2>Contents</h2>
      <ol>${chapters
        .map(
          (c) =>
            `<li${c.internal ? ' class="team"' : ''}><span class="n mono">${pad(c.number)}</span><span class="t">${esc(c.title)}</span><span class="d">${esc(OPENER_LINE[c.id] || '')}</span><span class="p mono">${pageOf(c.id)}</span></li>`,
        )
        .join('')}</ol>
      <div class="box tint keep" style="margin-top:4mm"><h4>How to read this book</h4><ul style="margin:0">${intro.howToRead.map((s) => `<li class="small">${esc(s)}</li>`).join('')}</ul></div>
    </section>`;

  const back = `
    <section class="back"><div class="glow"></div>${mk('back')}
      <div class="inner">
        <h2>Everything TiEEdu, <em>always up to date.</em></h2>
        <div class="qr"><div class="q">${qrSvg('/everything')}</div><p>Scan to open tieedu.in/everything — pick who you are and see your first three steps.</p></div>
        <div class="contact">
          <div><span class="k">Email</span>${t(atlas.contact.email)}</div>
          <div><span class="k">Website</span>tieedu.in</div>
          <div><span class="k">Phone</span>${t(atlas.contact.phone)}</div>
          <div><span class="k">WhatsApp</span>${t(atlas.contact.whatsapp)}</div>
          <div style="grid-column:1/-1"><span class="k">Address</span>${t(atlas.contact.address)}</div>
        </div>
        <div class="foot"><span>${esc(atlas.brand.tagline)}</span><span>The TiEEdu Book 2026–27${edition === 'team' ? ' · Team edition' : ''}</span></div>
      </div>
    </section>`;

  const main = chapters
    .map((c) => `<section class="chapter">${opener(c)}${(body[c.id] || (() => ''))()}</section>`)
    .join('');

  // Cover and back cover are their own documents with zero page margins: Chrome does not
  // reliably honour a margin-less named @page inside a document with margins.
  const doc = (inner, full) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>The TiEEdu Book 2026–27${edition === 'team' ? ' — Team edition' : ''}</title>
<link rel="stylesheet" href="${cssHref}">${full ? '<style>@page { size: A4; margin: 0; }</style>' : ''}
</head><body>${inner}</body></html>`;
  return { cover: doc(cover, true), body: doc(toc + main, false), back: doc(back, true) };
}
