// Turns the help guides in docs/helpbooks/*.html into structured content for the designed
// flipbook guides (BOOKS_LIBRARY_PLAN.md, phase 4). The guide's own words are kept as they
// are; only the look changes. Output: frontend/src/books/generated/guides/<id>.json
//   node scripts/build-guide-content.mjs
// Refuses any rupee amount or the GLA Fellowship (owner rules for public books).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const SRC = path.join(root, 'docs', 'helpbooks');
const OUT = path.join(root, 'frontend', 'src', 'books', 'generated', 'guides');
const GUIDES = ['student-guide', 'parent-guide', 'recruiter-guide', 'tpo-handbook'];
const VOID = new Set(['br', 'img', 'hr', 'meta', 'link', 'col']);

/** Top-level elements of an HTML fragment: [{ tag, attrs, inner, outer }]. */
function children(html) {
  const out = [];
  let i = 0;
  while (i < html.length) {
    const open = html.indexOf('<', i);
    if (open < 0) break;
    if (html.startsWith('<!--', open)) {
      i = html.indexOf('-->', open) + 3;
      continue;
    }
    const m = /^<([a-zA-Z0-9]+)([^>]*)>/.exec(html.slice(open));
    if (!m) {
      i = open + 1;
      continue;
    }
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    const startEnd = open + m[0].length;
    if (VOID.has(tag) || attrs.trim().endsWith('/')) {
      out.push({ tag, attrs, inner: '', outer: m[0] });
      i = startEnd;
      continue;
    }
    // find the matching close tag, counting nested tags of the same name
    const re = new RegExp(`<(/?)${tag}(?=[\\s>/])[^>]*>`, 'gi');
    re.lastIndex = startEnd;
    let depth = 1;
    let mm;
    let end = -1;
    let close = -1;
    while ((mm = re.exec(html))) {
      depth += mm[1] ? -1 : 1;
      if (depth === 0) {
        end = mm.index;
        close = re.lastIndex;
        break;
      }
    }
    if (end < 0) throw new Error(`unclosed <${tag}> near: ${html.slice(open, open + 80)}`);
    out.push({ tag, attrs, inner: html.slice(startEnd, end), outer: html.slice(open, close) });
    i = close;
  }
  return out;
}
const cls = (attrs) => (/class="([^"]*)"/.exec(attrs)?.[1] || '').split(/\s+/).filter(Boolean);
const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Inline HTML kept for the book: bold, italic, paths, Hindi runs, line breaks, links. */
function inline(html) {
  return html
    .replace(/<span class="path">([\s\S]*?)<\/span>/g, '<code class="tb-path">$1</code>')
    .replace(/<span class="hi">([\s\S]*?)<\/span>/g, '<span class="tb-hi" lang="hi">$1</span>')
    .replace(/<span class="label">([\s\S]*?)<\/span>/g, '<b class="tb-label">$1</b>')
    .replace(/<span style="[^"]*">([\s\S]*?)<\/span>/g, '$1')
    .replace(/<(\/?)(h4)>/g, '<$1b>')
    .replace(/\s+/g, ' ')
    .trim();
}

function blocks(html) {
  const out = [];
  for (const el of children(html)) {
    const c = cls(el.attrs);
    if (el.tag === 'p') out.push({ t: 'p', cls: c.includes('lead') ? 'lead' : c.includes('small') ? 'small' : undefined, html: inline(el.inner), hi: c.includes('hi') || undefined });
    else if (el.tag === 'h3') out.push({ t: 'h3', html: inline(el.inner) });
    else if (el.tag === 'h4') out.push({ t: 'h4', html: inline(el.inner) });
    else if (el.tag === 'ul' || el.tag === 'ol') out.push({ t: el.tag, steps: c.includes('steps') || undefined, items: children(el.inner).filter((x) => x.tag === 'li').map((li) => inline(li.inner)) });
    else if (el.tag === 'table') {
      const head = children(children(el.inner).find((x) => x.tag === 'thead')?.inner || '').flatMap((tr) => children(tr.inner).map((th) => inline(th.inner)));
      const rows = children(children(el.inner).find((x) => x.tag === 'tbody')?.inner || '').map((tr) => children(tr.inner).map((td) => inline(td.inner)));
      out.push({ t: 'table', head, rows });
    } else if (el.tag === 'div' && (c.includes('tip') || c.includes('note'))) {
      const label = /<span class="label">([\s\S]*?)<\/span>/.exec(el.inner)?.[1];
      out.push({ t: c.includes('tip') ? 'tip' : 'note', label: label ? inline(label) : undefined, html: inline(el.inner.replace(/<span class="label">[\s\S]*?<\/span>/, '')) });
    } else if (el.tag === 'div' && c.includes('two')) {
      out.push({ t: 'two', cols: children(el.inner).map((col) => ({ hi: cls(col.attrs).includes('hi') || undefined, card: cls(col.attrs).includes('card') || undefined, blocks: blocks(col.inner).length ? blocks(col.inner) : [{ t: 'p', html: inline(col.inner) }] })) });
    } else if (el.tag === 'div' && c.includes('card')) {
      const inner = blocks(el.inner);
      out.push({ t: 'card', hi: c.includes('hi') || undefined, blocks: inner.length ? inner : [{ t: 'p', html: inline(el.inner) }] });
    } else if (el.tag === 'div') {
      out.push(...blocks(el.inner));
    } else if (el.tag === 'figure' || el.tag === 'img') {
      throw new Error('images are not supported yet in designed guides');
    }
  }
  return out;
}

fs.mkdirSync(OUT, { recursive: true });
for (const id of GUIDES) {
  const html = fs.readFileSync(path.join(SRC, `${id}.html`), 'utf8');
  const body = /<body>([\s\S]*)<\/body>/.exec(html)[1];
  const top = children(body);
  const cover = top.find((x) => x.tag === 'div' && cls(x.attrs).includes('cover'));
  const coverKids = cover ? children(children(cover.inner)[0]?.inner || '') : [];
  const h1 = coverKids.find((x) => x.tag === 'h1');
  const sub = coverKids.find((x) => x.tag === 'p' && cls(x.attrs).includes('sub'));
  const who = coverKids.find((x) => x.tag === 'span' && cls(x.attrs).includes('who'));
  const foot = cover ? children(cover.inner).find((x) => cls(x.attrs).includes('foot')) : undefined;
  const chapters = top
    .filter((x) => x.tag === 'section')
    .map((sec, i) => {
      const kids = children(sec.inner);
      const h2 = kids.find((x) => x.tag === 'h2');
      const raw = text(h2?.inner || '');
      const num = Number(/(\d+)\./.exec(raw)?.[1] || i + 1);
      const title = raw.replace(/^\s*\d+\.\s*/, '').replace(/(^|\s)\d+\.\s+/, '$1').trim();
      return { number: num, title, blocks: blocks(kids.filter((x) => x !== h2).map((x) => x.outer).join('\n')) };
    });
  const doc = {
    id,
    title: text(h1?.inner || ''),
    subtitle: text(sub?.inner || ''),
    who: text(who?.inner || ''),
    version: text(foot?.inner || ''),
    chapters,
  };
  const all = JSON.stringify(doc);
  if (/₹/.test(all)) throw new Error(`${id}: a rupee amount is not allowed in a public book`);
  if (/fellowship/i.test(all)) throw new Error(`${id}: the GLA Fellowship is not shown in public books`);
  fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify(doc, null, 1) + '\n');
  const count = (t) => chapters.reduce((n, c) => n + c.blocks.filter((b) => b.t === t).length, 0);
  console.log(`${id}: ${chapters.length} chapters · ${count('p')} paragraphs · ${count('ul') + count('ol')} lists · ${count('table')} tables · ${count('tip') + count('note')} boxes`);
}
