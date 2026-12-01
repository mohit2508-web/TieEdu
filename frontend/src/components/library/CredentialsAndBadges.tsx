// Credentials rail (category pages) and subject badges (My certificates). COURSE_LIBRARY_PLAN.md §10.2.
import React from 'react';
import Link from 'next/link';
import { Award, Linkedin } from 'lucide-react';
import { LibraryIcon, SectionHeading } from '@/components/library/LibraryUi';
import { fetchCredentials, fetchMyBadges, type CredentialView, type SubjectBadge } from '@/lib/libraryApi';

export const CredentialsRail: React.FC<{ categorySlug?: string; title?: string }> = ({ categorySlug, title = 'Earn a credential' }) => {
  const [rows, setRows] = React.useState<CredentialView[]>([]);
  React.useEffect(() => {
    fetchCredentials(categorySlug)
      .then((r) => setRows(r.credentials))
      .catch(() => undefined);
  }, [categorySlug]);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="cred-heading" className="mt-14">
      <SectionHeading id="cred-heading" kicker="Go further than one course" title={title} />
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => (
          <Link
            key={c.id}
            href={`/credentials/${c.slug}`}
            className="group flex flex-col rounded-card border border-line bg-card p-5 shadow-edge-neutral hover:border-[var(--brand-sky)] focus-ring"
            style={c.category ? { borderTopColor: c.category.accent, borderTopWidth: 4 } : undefined}
          >
            <Award size={24} aria-hidden className="text-link" />
            <h3 className="mt-3 font-display text-lg font-bold text-heading group-hover:text-link">{c.title}</h3>
            {c.description && <p className="mt-1 line-clamp-2 text-sm text-body">{c.description}</p>}
            <p className="mt-auto pt-4 text-sm font-semibold text-muted">
              {c.total} courses{c.complete_count > 0 ? ` · ${c.complete_count} done` : ''}
              {c.certificate ? ' · earned' : ''}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
};

export const SubjectBadges: React.FC = () => {
  const [badges, setBadges] = React.useState<SubjectBadge[] | null>(null);
  React.useEffect(() => {
    fetchMyBadges()
      .then((r) => setBadges(r.badges))
      .catch(() => setBadges([]));
  }, []);
  if (!badges || badges.length === 0) return null;
  const share = (b: SubjectBadge) =>
    `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`https://tieedu.in/learn/${b.category.slug}/${b.subject.slug}`)}`;
  return (
    <section aria-labelledby="badges-heading" className="mt-10">
      <h2 id="badges-heading" className="text-xl font-extrabold text-heading">
        Your subject badges
      </h2>
      <p className="mt-1 text-sm text-muted">One for every subject where you have finished a course.</p>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {badges.map((b) => (
          <li key={b.subject.id} className="flex items-start gap-3 rounded-2xl border border-line bg-card p-4">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white" style={{ background: b.category.accent }}>
              <LibraryIcon name={b.category.icon} size={22} />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-heading">{b.subject.name}</p>
              <p className="text-xs text-muted">
                {b.category.name} · {b.courses.length} {b.courses.length === 1 ? 'course' : 'courses'} · {new Date(b.earned_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
              </p>
              <a href={share(b)} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-link hover:underline">
                <Linkedin size={13} aria-hidden /> Share on LinkedIn
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
