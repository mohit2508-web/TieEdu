import React from 'react';
import type { WordLine } from '@/lib/agentkit';

/** An agent written out in words, indented like its blocks. */
export function AnswerKey({ lines, dark = true }: { lines: WordLine[]; dark?: boolean }) {
  return (
    <ol className={dark ? 'flex flex-col gap-0.5 rounded-xl bg-paper p-3 font-mono text-sm text-heading' : 'flex flex-col gap-0.5 font-mono text-sm'} style={dark ? undefined : { fontSize: 12 }}>
      {lines.map((w, i) => (
        <li key={i} style={{ paddingLeft: `${w.depth * 1.5}em` }} className={w.depth === 0 ? 'font-bold' : undefined}>
          {w.text}
        </li>
      ))}
    </ol>
  );
}
