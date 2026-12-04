/** Minimal RFC 4180 CSV parser: quotes, escaped quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

export const CSV_COLUMNS = ['topic', 'difficulty', 'kind', 'stem', 'option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f', 'answer', 'tolerance', 'explanation', 'source_type', 'source_note'];

export const CSV_TEMPLATE =
  `${CSV_COLUMNS.join(',')}\n` +
  'Quantitative,easy,mcq_single,"A shop sells 4 pens for 80 rupees. What does one pen cost in rupees?",10,20,30,40,,,B,,"80 / 4 = 20 rupees per pen.",original,\n' +
  'Quantitative,medium,numeric,"A tank fills in 6 hours and empties in 9 hours. With both open, how many hours to fill? Give a whole number.",,,,,,,18,0,"1/6 − 1/9 = 1/18, so 18 hours.",original,\n' +
  'Verbal,easy,fill,"The opposite of ""ancient"" is ___.",,,,,,,modern|new,,"Ancient means very old; modern means new.",original,\n';

/**
 * Turns CSV rows into the API's import shape. Topics may be given by label or
 * key. The answer column holds letters for choice questions ("B" or "A,C"),
 * the value for numeric (with tolerance), and accepted answers joined by "|"
 * for fill-in.
 */
export function csvToItems(text: string, topics: { key: string; label: string }[]) {
  const rows = parseCsv(text);
  if (rows.length < 2) return { items: [], error: 'The file needs a header row and at least one question.' };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (r: string[], name: string) => (head.indexOf(name) >= 0 ? (r[head.indexOf(name)] ?? '').trim() : '');
  if (!head.includes('stem') || !head.includes('topic') || !head.includes('kind')) return { items: [], error: 'The header must include at least topic, kind and stem.' };
  const topicKey = (t: string) => topics.find((x) => x.key === t || x.label.toLowerCase() === t.toLowerCase())?.key ?? t;
  const items = rows.slice(1).map((r) => {
    const kind = col(r, 'kind') || 'mcq_single';
    const options = ['a', 'b', 'c', 'd', 'e', 'f'].map((l) => col(r, `option_${l}`)).filter(Boolean);
    const ans = col(r, 'answer');
    const answer =
      kind === 'numeric'
        ? { value: Number(ans), tolerance: Number(col(r, 'tolerance') || 0) }
        : kind === 'fill'
          ? { accepted: ans.split('|').map((x) => x.trim()).filter(Boolean), case_sensitive: false }
          : ans.split(/[,\s]+/).filter(Boolean).map((x) => x.toUpperCase());
    return {
      topic: topicKey(col(r, 'topic')),
      difficulty: (col(r, 'difficulty') || 'medium').toLowerCase(),
      kind,
      content: { stem: col(r, 'stem'), options, answer, explanation: col(r, 'explanation'), source_type: col(r, 'source_type') || 'original', source_note: col(r, 'source_note') },
    };
  });
  return { items, error: '' };
}
