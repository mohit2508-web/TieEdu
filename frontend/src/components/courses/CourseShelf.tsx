/**
 * The /courses bookshelf: flagship courses as 3D books on a lit shelf.
 *
 * Desktop: click a spine and the book slides out and turns to its cover; the
 * course opens beside it; hovering the open book lifts its cover to show the
 * first modules. The shelf moves on to the next book every few seconds until
 * someone points at it, focuses it, or prefers reduced motion.
 * Phone: the books become a row you swipe, each a link to its course.
 *
 * Which courses: GET /api/courses/showcase (admin "bookshelf place", with a
 * fallback). Nothing renders when the list is empty.
 */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { ShowcaseCourse } from '@/types';
import { apiAssetUrl } from '@/lib/api';
import { fetchCourseShowcase } from '@/lib/coursesApi';
import { formatPrice } from '@/lib/courseFormat';
import { AuthorAvatar } from '@/components/library/LibraryUi';
import { CourseScene, isGeneratedCover, sceneColors } from './CourseScene';

const ROTATE_MS = 6000;

export function shelfPrice(c: Pick<ShowcaseCourse, 'is_free' | 'price_inr'>): string {
  return c.is_free || !c.price_inr ? 'Free' : formatPrice(c.price_inr);
}

export function shelfTag(c: ShowcaseCourse): string {
  if (c.certificate_tier === 'professional') return 'Professional';
  return c.library?.course_type_label || c.library?.category?.name || c.category;
}

export function byline(c: ShowcaseCourse): string {
  const a = c.library?.authors || [];
  if (!a.length) return 'TiEEdu';
  return a.length === 1 ? a[0].name : `${a[0].name} and ${a.length - 1} more`;
}

function short(title: string): string {
  return title.length > 34 ? title.replace(/\s+and\s+/i, ' & ').replace(/Methodology|Masterclass|Mastery/i, '').trim() : title;
}

/** Counts up from 0 once per change of `value`; shows the value at once under reduced motion. */
const Roll: React.FC<{ value: number }> = ({ value }) => {
  const [n, setN] = useState(value);
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      setN(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular-nums">{n}</span>;
};

const Letters: React.FC<{ text: string }> = ({ text }) => {
  let k = 0;
  return (
    <>
      {text.split(' ').map((word, wi) => (
        <React.Fragment key={wi}>
          {wi > 0 && ' '}
          <span className="inline-block whitespace-nowrap" aria-hidden>
            {[...word].map((ch) => (
              <span key={k} className="shelf-ch" style={{ animationDelay: `${(k++) * 0.018}s` }}>
                {ch}
              </span>
            ))}
          </span>
        </React.Fragment>
      ))}
      <span className="sr-only">{text}</span>
    </>
  );
};

const Cover: React.FC<{ c: ShowcaseCourse; i: number }> = ({ c, i }) =>
  isGeneratedCover(c.thumbnail_url) ? (
    <CourseScene slug={c.slug} title={c.title} tags={c.tags} colorIndex={i} className="absolute inset-0 h-full w-full" />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- book face, any host
    <img src={apiAssetUrl(c.thumbnail_url || '')} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async" />
  );

const Detail: React.FC<{ c: ShowcaseCourse }> = ({ c }) => {
  const hours = Math.round((c.stats?.total_minutes || 0) / 60);
  const inProgress = !!c.progress?.enrolled && !c.progress.is_complete;
  const free = shelfPrice(c) === 'Free';
  const authors = c.library?.authors || [];
  return (
    <div className="shelf-detail" key={c.id}>
      <div className="flex flex-wrap gap-2">
        <span className="shelf-badge">{shelfTag(c)}</span>
        {c.is_new && <span className="shelf-badge shelf-badge-new">New</span>}
      </div>
      <h3 className="shelf-title">
        <Letters text={c.title} />
      </h3>
      <p className="shelf-sub">{c.subtitle}</p>
      <dl className="shelf-nums">
        {c.stats?.module_count > 0 && (
          <div><dt>modules</dt><dd><Roll value={c.stats.module_count} /></dd></div>
        )}
        {c.stats?.lesson_count > 0 && (
          <div><dt>lessons</dt><dd><Roll value={c.stats.lesson_count} /></dd></div>
        )}
        {hours > 0 && (
          <div><dt>hours</dt><dd><Roll value={hours} /></dd></div>
        )}
      </dl>
      <div className="shelf-who">
        {authors.length > 0 && (
          <span className="flex">
            {authors.slice(0, 4).map((a, i) => (
              <AuthorAvatar key={a.id} author={a} size={34} className={i ? '-ml-2.5' : ''} />
            ))}
          </span>
        )}
        <span>{byline(c)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="shelf-price">{shelfPrice(c)}</span>
        <Link href={`/courses/${c.slug}`} className="shelf-btn">
          {inProgress ? 'Continue' : free ? 'Start free' : 'View course'} <span aria-hidden className="shelf-arrow">→</span>
        </Link>
      </div>
    </div>
  );
};

export const CourseShelf: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [courses, setCourses] = useState<ShowcaseCourse[]>([]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const held = useRef(false);
  const room = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    fetchCourseShowcase().then((list) => alive && setCourses(list)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (courses.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      if (held.current || document.hidden) return;
      setOpen(false);
      setActive((i) => (i + 1) % courses.length);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [courses.length]);

  const pick = (i: number) => {
    held.current = true;
    if (i === active) setOpen((o) => !o);
    else {
      setOpen(false);
      setActive(i);
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const n = (active + (e.key === 'ArrowRight' ? 1 : courses.length - 1)) % courses.length;
    pick(n);
    (row.current?.children[n] as HTMLElement | undefined)?.focus();
  };

  const onMove = (e: React.PointerEvent) => {
    const r = room.current?.getBoundingClientRect();
    if (!r || !room.current) return;
    room.current.style.setProperty('--mx', String(((e.clientX - r.left) / r.width - 0.5) * 2));
    room.current.style.setProperty('--my', String(((e.clientY - r.top) / r.height - 0.5) * 2));
  };

  if (!courses.length) return null;
  const c = courses[Math.min(active, courses.length - 1)];

  return (
    <section aria-labelledby="shelf-heading" className={`showcase-type ${className}`}>
      {/* Desktop and tablet */}
      <div
        ref={room}
        className="shelf-room hidden md:block"
        onPointerMove={onMove}
        onPointerEnter={() => (held.current = true)}
        onPointerLeave={() => {
          held.current = false;
          room.current?.style.setProperty('--mx', '0');
          room.current?.style.setProperty('--my', '0');
        }}
        onFocus={() => (held.current = true)}
      >
        <div className="shelf-cone" aria-hidden />
        <div aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className="shelf-mote" style={{ left: `${8 + ((i * 37) % 52)}%`, top: `${45 + ((i * 23) % 45)}%`, animationDelay: `${-i * 0.7}s`, animationDuration: `${7 + (i % 5)}s` }} />
          ))}
        </div>
        <div className="relative z-[1] grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-end gap-8">
          <div className="shelf-tilt">
            <h2 id="shelf-heading" className="shelf-head">From the authors&apos; shelf</h2>
            <p className="shelf-headsub">Our flagship courses, each finished with a certificate. Click a book to open it.</p>
            <div className="relative">
              <div ref={row} className="shelf-row" role="tablist" aria-label="Flagship courses" onKeyDown={onKey}>
                {courses.map((b, i) => {
                  const { bg } = sceneColors(b.slug, i);
                  const on = i === active;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      aria-controls="shelf-panel"
                      tabIndex={on ? 0 : -1}
                      aria-label={b.title}
                      className={`shelf-slot${on ? ' is-on' : ''}${on && open ? ' is-open' : ''}`}
                      onClick={() => pick(i)}
                      onMouseEnter={() => on && setOpen(true)}
                      onMouseLeave={() => on && setOpen(false)}
                      style={{ ['--h' as string]: `${226 + ((i * 13) % 32)}px` }}
                    >
                      <span className="shelf-book">
                        <span className="sb-f sb-page">
                          <b>Inside</b>
                          <ol>
                            {b.peek.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ol>
                        </span>
                        <span className="sb-f sb-cover" style={{ background: bg }}>
                          <Cover c={b} i={i} />
                          <span className="sb-gloss" />
                          <small>{shelfTag(b)} · {shelfPrice(b)}</small>
                          <span className="sb-ct">{short(b.title)}</span>
                        </span>
                        <span className="sb-f sb-back" style={{ background: bg }} />
                        <span className="sb-f sb-spine" style={{ background: bg }}>
                          <i />
                          <b>{short(b.title)}</b>
                          <em>{b.is_new ? 'NEW' : ''}</em>
                        </span>
                        <span className="sb-f sb-edge" />
                        <span className="sb-f sb-top" />
                      </span>
                    </button>
                  );
                })}
              </div>
              <svg className="shelf-plant" width="46" height="78" viewBox="0 0 46 78" aria-hidden>
                <path className="shelf-leaf" d="M23 50 C 6 40, 6 18, 14 10 C 22 22, 26 36, 23 50Z" fill="#2f8f84" />
                <path className="shelf-leaf shelf-l2" d="M23 50 C 40 42, 42 22, 34 14 C 26 26, 22 38, 23 50Z" fill="#3aa596" />
                <path className="shelf-leaf shelf-l3" d="M23 52 C 18 34, 22 16, 24 4 C 30 18, 30 36, 23 52Z" fill="#0B4F4A" />
                <path d="M12 50h22l-3 26H15z" fill="#c9733a" />
              </svg>
            </div>
            <div className="shelf-plank" aria-hidden />
          </div>
          <div id="shelf-panel" role="tabpanel" aria-live="polite" className="min-h-[320px]">
            <Detail c={c} />
          </div>
        </div>
      </div>

      {/* Phone */}
      <div className="md:hidden">
        <h2 className="shelf-head px-1">From the authors&apos; shelf</h2>
        <div className="shelf-swipe" aria-label="Flagship courses">
          {courses.map((b, i) => (
            <Link key={b.id} href={`/courses/${b.slug}`} className="shelf-pbook" style={{ background: sceneColors(b.slug, i).bg }}>
              <Cover c={b} i={i} />
              <small>{shelfTag(b)} · {shelfPrice(b)}</small>
              <b>{b.title}</b>
              <span className="shelf-pby">{byline(b)}</span>
            </Link>
          ))}
        </div>
        <div className="shelf-plank h-3" aria-hidden />
      </div>
    </section>
  );
};
