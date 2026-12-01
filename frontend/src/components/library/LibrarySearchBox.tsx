// ============================================================================
// Smart search box (COURSE_LIBRARY_PLAN.md §10.1).
//
// As the visitor types, a grouped panel shows matching courses, lessons,
// subjects and authors from /api/library/search (typo-tolerant on the server).
// Enter with nothing highlighted runs the full catalogue search instead.
// Keyboard: ↑/↓ move, Enter opens, Esc closes. ARIA combobox + listbox.
// ============================================================================

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { BookOpen, FileText, Folder, Search as SearchIcon, UserRound, X } from 'lucide-react';
import { searchLibrary } from '@/lib/libraryApi';
import type { LibrarySearchResponse } from '@/types/library';

interface Option {
  key: string;
  group: 'Courses' | 'Lessons' | 'Subjects' | 'Authors';
  label: string;
  sub?: string;
  href: string;
}

const ICON = { Courses: BookOpen, Lessons: FileText, Subjects: Folder, Authors: UserRound } as const;

function toOptions(r: LibrarySearchResponse | null): Option[] {
  if (!r) return [];
  return [
    ...r.courses.slice(0, 5).map((c) => ({
      key: `c:${c.slug}`,
      group: 'Courses' as const,
      label: c.title,
      sub: [c.subject?.name, c.authors[0]?.name].filter(Boolean).join(' · '),
      href: `/courses/${c.slug}`,
    })),
    ...r.lessons.slice(0, 4).map((l) => ({
      key: `l:${l.lesson_id}`,
      group: 'Lessons' as const,
      label: l.title,
      sub: l.course_title,
      href: `/courses/${l.course_slug}`,
    })),
    ...r.subjects.slice(0, 3).map((s) => ({
      key: `s:${s.id}`,
      group: 'Subjects' as const,
      label: s.name,
      sub: s.category_name,
      href: `/learn/${s.category_slug}/${s.slug}`,
    })),
    ...r.authors.slice(0, 3).map((a) => ({
      key: `a:${a.id}`,
      group: 'Authors' as const,
      label: a.name,
      sub: a.title,
      href: `/authors/${a.slug}`,
    })),
  ];
}

export const LibrarySearchBox: React.FC<{
  value: string;
  onChange: (v: string) => void;
  /** Enter with no suggestion highlighted. Defaults to /courses?q=. */
  onSubmit?: (v: string) => void;
  size?: 'lg' | 'md';
  placeholder?: string;
  autoFocus?: boolean;
}> = ({ value, onChange, onSubmit, size = 'md', placeholder = 'Search courses, lessons, subjects or authors', autoFocus }) => {
  const router = useRouter();
  const id = useId();
  const [result, setResult] = useState<LibrarySearchResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrap = useRef<HTMLDivElement | null>(null);
  const reqSeq = useRef(0);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setResult(null);
      return;
    }
    const seq = ++reqSeq.current;
    const t = setTimeout(() => {
      searchLibrary(q)
        .then((r) => {
          if (seq === reqSeq.current) setResult(r);
        })
        .catch(() => {
          if (seq === reqSeq.current) setResult(null);
        });
    }, 220);
    return () => clearTimeout(t);
  }, [value]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const options = useMemo(() => toOptions(result), [result]);
  useEffect(() => setActive(-1), [options]);
  const show = open && value.trim().length >= 2 && result !== null;

  const go = (href: string) => {
    setOpen(false);
    void router.push(href);
  };

  const submit = () => {
    const q = value.trim();
    setOpen(false);
    if (onSubmit) onSubmit(q);
    else void router.push(q ? `/courses?q=${encodeURIComponent(q)}` : '/courses');
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (show && active >= 0 && options[active]) go(options[active].href);
      else submit();
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const big = size === 'lg';
  let lastGroup = '';

  return (
    <div ref={wrap} className="relative w-full">
      <SearchIcon
        size={big ? 20 : 16}
        aria-hidden
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[var(--text-light)] ${big ? 'left-4' : 'left-3.5'}`}
      />
      <input
        type="search"
        role="combobox"
        aria-expanded={show}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        aria-label="Search the course library"
        value={value}
        autoFocus={autoFocus}
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        className={`w-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--text-light)] focus:border-[var(--brand-sky)] ${
          big ? 'rounded-2xl py-4 pl-12 pr-12 text-base shadow-edge-neutral sm:text-lg' : 'rounded-[var(--radius-sm)] py-2.5 pl-10 pr-9 text-sm'
        }`}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setResult(null);
          }}
          aria-label="Clear search"
          className={`absolute top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] ${big ? 'right-2.5' : 'right-1'}`}
        >
          <X size={16} />
        </button>
      )}

      {show && (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-40 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-card p-2 shadow-[var(--shadow-pop)]"
        >
          {options.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted">
              Nothing found for “{value.trim()}”. We note what people search for, so we know what to add next.
            </p>
          ) : (
            options.map((o, i) => {
              const Icon = ICON[o.group];
              const header = o.group !== lastGroup ? o.group : null;
              lastGroup = o.group;
              return (
                <React.Fragment key={o.key}>
                  {header && (
                    <p role="presentation" className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-widest text-muted first:pt-1">
                      {header}
                    </p>
                  )}
                  <div
                    id={`${id}-opt-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => go(o.href)}
                    onMouseEnter={() => setActive(i)}
                    className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ${i === active ? 'bg-signal-soft' : ''}`}
                  >
                    <Icon size={16} aria-hidden className="shrink-0 text-link" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-heading">{o.label}</span>
                      {o.sub && <span className="block truncate text-xs text-muted">{o.sub}</span>}
                    </span>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={submit}
            className="mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-bold text-link hover:bg-signal-soft"
          >
            <SearchIcon size={15} aria-hidden /> See all results for “{value.trim()}”
          </button>
        </div>
      )}
    </div>
  );
};
