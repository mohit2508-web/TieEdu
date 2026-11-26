/**
 * Learner files for Studio labs: read in the browser, kept on this device.
 * CSV stays as text; .txt/.md are text; a PDF's text is pulled out with
 * pdf.js (first 30 pages).
 */

import { FILE_LIMITS, checkFiles, type UserFile } from '@/lib/agentkit';

const KEY = 'tieedu.studio.v1.files';

export async function readUpload(file: File): Promise<UserFile> {
  const name = file.name.slice(0, 80);
  const lower = name.toLowerCase();
  if (file.size > FILE_LIMITS.bytes * 4) throw new Error(`${name} is too large. Keep files under ${Math.round(FILE_LIMITS.bytes / 1000)} KB of text.`);
  if (lower.endsWith('.csv')) return { name, kind: 'csv', text: (await file.text()).slice(0, FILE_LIMITS.bytes) };
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return { name, kind: 'text', text: (await file.text()).slice(0, FILE_LIMITS.bytes) };
  if (lower.endsWith('.pdf')) {
    const pdfjs: any = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map((it: any) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim());
    }
    const text = pages.filter(Boolean).join('\n\n');
    if (!text) throw new Error(`${name} has no text to read (it may be a scanned image).`);
    return { name, kind: 'text', text: text.slice(0, FILE_LIMITS.bytes) };
  }
  throw new Error(`${name}: use a .csv, .txt, .md or .pdf file.`);
}

export function loadFiles(labId: string): UserFile[] {
  try {
    const raw = localStorage.getItem(`${KEY}.${labId}`);
    return raw ? (JSON.parse(raw) as UserFile[]) : [];
  } catch {
    return [];
  }
}

/** Saves when the files fit this browser's storage; they still work for this visit if not. */
export function saveFiles(labId: string, files: UserFile[]): boolean {
  if (checkFiles(files).length) return false;
  try {
    localStorage.setItem(`${KEY}.${labId}`, JSON.stringify(files));
    return true;
  } catch {
    return false;
  }
}
