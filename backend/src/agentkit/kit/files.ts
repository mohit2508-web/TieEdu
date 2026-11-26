// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Learner files in labs (plan §5.2 FILE): a CSV becomes a SQL table, a text
 * document joins the knowledge base. Files stay in the learner's browser;
 * graded checks never use them, so L1/L2 stay the same for everyone.
 */

import type { Table } from './sql';
import type { Doc } from './search';

export interface UserFile {
  name: string;
  kind: 'csv' | 'text';
  text: string;
}

export const FILE_LIMITS = { files: 5, bytes: 500_000, rows: 5000, columns: 40 } as const;

/** RFC 4180-style CSV: quotes, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const ident = (s: string, fallback: string) =>
  (s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^(\d)/, '_$1')
    .slice(0, 40) || fallback);

/** A CSV as a table named my_<file>, with column types guessed from the values. */
export function csvToTable(file: UserFile): Table {
  const rows = parseCsv(file.text);
  if (rows.length < 2) throw new Error(`${file.name}: needs a header row and at least one data row.`);
  const header = rows[0].slice(0, FILE_LIMITS.columns);
  const seen = new Set<string>();
  const names = header.map((h, i) => {
    let n = ident(h, `col_${i + 1}`);
    while (seen.has(n)) n = `${n}_${i + 1}`;
    seen.add(n);
    return n;
  });
  const data = rows.slice(1, FILE_LIMITS.rows + 1).map((r) => names.map((_, i) => (r[i] ?? '').trim()));
  const isInt = (v: string) => v === '' || /^-?\d{1,15}$/.test(v);
  const isNum = (v: string) => v === '' || /^-?\d+(\.\d+)?$/.test(v);
  const types = names.map((_, i) => (data.every((r) => isInt(r[i])) ? 'INTEGER' : data.every((r) => isNum(r[i])) ? 'REAL' : 'TEXT') as Table['columns'][number]['type']);
  return {
    name: `my_${ident(file.name.replace(/\.[^.]+$/, ''), 'data')}`,
    columns: names.map((name, i) => ({ name, type: types[i] })),
    rows: data.map((r) => r.map((v, i) => (v === '' ? null : types[i] === 'TEXT' ? v : Number(v)))),
  };
}

export function filesToDocs(files: UserFile[] = []): Doc[] {
  return files
    .filter((f) => f.kind === 'text' && f.text.trim())
    .map((f) => ({ id: `my-${ident(f.name.replace(/\.[^.]+$/, ''), 'doc').replace(/_/g, '-')}`, title: f.name, text: f.text.slice(0, FILE_LIMITS.bytes) }));
}

export function checkFiles(files: UserFile[]): string[] {
  const e: string[] = [];
  if (files.length > FILE_LIMITS.files) e.push(`At most ${FILE_LIMITS.files} files.`);
  for (const f of files) if (f.text.length > FILE_LIMITS.bytes) e.push(`${f.name} is larger than ${Math.round(FILE_LIMITS.bytes / 1000)} KB.`);
  return e;
}

/** A short stable key for a set of files (for caching databases and indexes). */
export function filesKey(files: UserFile[] = []): string {
  let h = 5381;
  const s = files.map((f) => `${f.name}|${f.kind}|${f.text.length}|${f.text}`).join('\u0000');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return files.length ? (h >>> 0).toString(36) : '';
}
