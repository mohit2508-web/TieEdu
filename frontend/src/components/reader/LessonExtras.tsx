import React from 'react';

/** The plain-language summary at the top of a lesson. */
export const SimpleSummary: React.FC<{ text?: string | null }> = ({ text }) => {
  if (!text || !text.trim()) return null;
  return (
    <aside
      aria-label="In simple words"
      className="mb-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4"
    >
      <p className="text-[15px] font-semibold text-[var(--ink)]">In simple words</p>
      <p className="mt-1 text-[17px] leading-relaxed text-[var(--text-body)]">{text}</p>
    </aside>
  );
};

/** Glossary terms that actually appear in this lesson's text, with their meaning. */
export const LessonGlossary: React.FC<{ glossary: { term: string; meaning: string }[]; lessonText: string }> = ({
  glossary,
  lessonText,
}) => {
  const hay = lessonText.toLowerCase();
  const found = glossary.filter((g) => g.term && hay.includes(g.term.toLowerCase())).slice(0, 12);
  if (!found.length) return null;
  return (
    <details className="mb-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <summary className="focus-ring flex min-h-[52px] cursor-pointer items-center px-5 text-base font-semibold text-[var(--ink)]">
        Words in this lesson ({found.length})
      </summary>
      <dl className="space-y-3 px-5 pb-5">
        {found.map((g) => (
          <div key={g.term}>
            <dt className="font-semibold text-[var(--ink)]">{g.term}</dt>
            <dd className="text-base leading-relaxed text-[var(--text-body)]">{g.meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
};

/** All text a lesson's blocks carry, for the glossary match. */
export function lessonPlainText(blocks: { payload?: Record<string, any> }[] | undefined, extra: string[] = []): string {
  const out: string[] = [...extra];
  const walk = (v: unknown) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  for (const b of blocks || []) walk(b.payload);
  return out.join(' ');
}
