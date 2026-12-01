// ============================================================================
// Admin → Course library (COURSE_LIBRARY_PLAN.md §1.3, §2.3, §7, §8, §10, §11).
//
// Sub-tabs: Overview (analytics + coverage map), Quality, Categories, Authors,
// Course settings, Reports, Q&A, Pipeline. Every number shown comes from the
// /api/course-admin/library endpoints, which count real rows only.
// ============================================================================

import React from 'react';
import {
  BarChart3,
  BookOpenCheck,
  ClipboardList,
  Flag,
  FolderTree,
  MessageCircleQuestion,
  SlidersHorizontal,
  UserRoundCheck,
} from 'lucide-react';
import { LibraryOverview } from './LibraryOverview';
import { LibraryQuality } from './LibraryQuality';
import { LibraryTaxonomy } from './LibraryTaxonomy';
import { LibraryAuthors } from './LibraryAuthors';
import { LibraryCourseSettings } from './LibraryCourseSettings';
import { LibraryReports, LibraryQa } from './LibraryModeration';
import { LibraryPipeline } from './LibraryPipeline';

type Sub = 'overview' | 'quality' | 'taxonomy' | 'authors' | 'course' | 'reports' | 'qa' | 'pipeline';

const SUBS: { id: Sub; label: string; icon: typeof BarChart3 }[] = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'quality', label: 'Quality', icon: BookOpenCheck },
  { id: 'taxonomy', label: 'Categories', icon: FolderTree },
  { id: 'authors', label: 'Authors', icon: UserRoundCheck },
  { id: 'course', label: 'Course settings', icon: SlidersHorizontal },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'qa', label: 'Q&A', icon: MessageCircleQuestion },
  { id: 'pipeline', label: 'Pipeline', icon: ClipboardList },
];

export const AdminLibraryTab: React.FC = () => {
  const [sub, setSub] = React.useState<Sub>('overview');
  const [courseId, setCourseId] = React.useState<string>('');
  const openCourse = (id: string) => {
    setCourseId(id);
    setSub('course');
  };
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-heading">Course library</h2>
        <p className="mt-1 text-sm text-muted">Categories, authors, quality and analytics for every course.</p>
      </div>
      <nav aria-label="Course library sections" className="flex flex-wrap gap-1.5">
        {SUBS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSub(s.id)}
            aria-pressed={sub === s.id}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition-colors ${
              sub === s.id ? 'border-[var(--brand-sky)] bg-[var(--brand-sky)] text-white' : 'border-line bg-card text-heading hover:border-[var(--brand-sky)]'
            }`}
          >
            <s.icon size={15} aria-hidden /> {s.label}
          </button>
        ))}
      </nav>
      {sub === 'overview' && <LibraryOverview onOpenCourse={openCourse} />}
      {sub === 'quality' && <LibraryQuality onOpenCourse={openCourse} />}
      {sub === 'taxonomy' && <LibraryTaxonomy />}
      {sub === 'authors' && <LibraryAuthors />}
      {sub === 'course' && <LibraryCourseSettings courseId={courseId} onCourseChange={setCourseId} />}
      {sub === 'reports' && <LibraryReports />}
      {sub === 'qa' && <LibraryQa />}
      {sub === 'pipeline' && <LibraryPipeline />}
    </div>
  );
};

export default AdminLibraryTab;
