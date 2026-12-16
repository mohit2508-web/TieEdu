/**
 * The compact catalogue card (about 130px tall): a small cover, the title, who
 * wrote it, the size of the course and the price. The whole card is the link.
 * It tilts a little toward the pointer and catches the light; under reduced
 * motion it stays flat. Replaces the tall CourseGridCard in the /courses grid.
 */
import React, { useRef } from 'react';
import Link from 'next/link';
import type { CourseCard } from '@/types';
import { apiAssetUrl } from '@/lib/api';
import { formatDuration, formatPrice } from '@/lib/courseFormat';
import { ProgressBar } from './CourseUi';
import { CourseScene, isGeneratedCover } from './CourseScene';

export const CourseCompactCard: React.FC<{ course: CourseCard; index?: number }> = ({ course, index = 0 }) => {
  const ref = useRef<HTMLAnchorElement>(null);
  const authors = course.library?.authors || [];
  const by = authors.length ? (authors.length === 1 ? authors[0].name : `${authors[0].name} and ${authors.length - 1} more`) : 'TiEEdu';
  const lessons = course.stats?.lesson_count || 0;
  const duration = formatDuration(course.stats?.total_minutes);
  const inProgress = !!course.progress?.enrolled && !course.progress.is_complete;
  const price = course.is_free || !course.price_inr ? 'Free' : formatPrice(course.price_inr);
  const kind = (course as CourseCard & { certificate_tier?: string | null }).certificate_tier === 'professional'
    ? 'Professional'
    : course.library?.subject?.name || course.category;

  const onMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--ry', `${(x - 0.5) * 8}deg`);
    el.style.setProperty('--rx', `${(0.5 - y) * 6}deg`);
    el.style.setProperty('--gx', `${x * 100}%`);
    el.style.setProperty('--gy', `${y * 100}%`);
  };
  const onLeave = () => {
    ref.current?.style.setProperty('--rx', '0deg');
    ref.current?.style.setProperty('--ry', '0deg');
  };

  return (
    <Link
      ref={ref}
      href={`/courses/${course.slug}`}
      className="cc-card showcase-type"
      style={{ animationDelay: `${Math.min(index, 8) * 70}ms` }}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <span className="cc-art">
        {isGeneratedCover(course.thumbnail_url) ? (
          <CourseScene slug={course.slug} title={course.title} tags={course.tags} className="h-full w-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- small square cover, any host
          <img src={apiAssetUrl(course.thumbnail_url || '')} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="cc-kind">
          <span className="truncate">{kind}</span>
          {course.is_new && <span className="cc-new">New</span>}
        </span>
        <span className="cc-title">{course.title}</span>
        <span className="cc-meta">
          {by}
          {lessons > 0 && ` · ${lessons} lessons`}
          {duration && ` · ${duration}`}
          {course.certificate_eligible && ' · Certificate'}
        </span>
        {inProgress ? (
          <span className="mt-2 block">
            <ProgressBar percent={course.progress!.percent} label={`${course.progress!.completed} of ${course.progress!.total} lessons done`} />
          </span>
        ) : null}
        <span className="cc-foot">
          <span className="flex items-center gap-2">{price}{course.active_offer && <span className="cc-offer">{course.active_offer.badge}</span>}</span>
          <span className="cc-go">
            {inProgress ? 'Continue' : 'Open'} <span aria-hidden>→</span>
          </span>
        </span>
      </span>
    </Link>
  );
};
