// /teach-on-tieedu — apply to write a course (COURSE_LIBRARY_PLAN.md §10.7).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { CheckCircle2, ClipboardList, FileCheck2, PenLine, Rocket } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { LibraryBreadcrumbs } from '@/components/library/LibraryUi';
import { useAuth } from '@/context/AuthContext';
import { applyToTeach, fetchMyTeachApplications, PIPELINE_STAGE_LABELS, type TeachApplication } from '@/lib/communityApi';
import { fetchLibraryHome } from '@/lib/libraryApi';

const STEPS = [
  { icon: ClipboardList, title: 'Apply', body: 'Tell us what you would teach and share one sample lesson.' },
  { icon: FileCheck2, title: 'Sample review', body: 'Our team reads your sample and replies within two weeks.' },
  { icon: PenLine, title: 'Write with our kit', body: 'A course template, a plain-language style guide and an editor to help.' },
  { icon: Rocket, title: 'Publish', body: 'After review and our quality check, your course goes live under your name.' },
];

const EMPTY: TeachApplication = {
  title: '',
  name: '',
  subject_area: '',
  category_id: '',
  credentials: '',
  proposal: '',
  sample_url: '',
  sample_text: '',
  languages: '',
  links: '',
};

export default function TeachOnTiEEdu() {
  const { user } = useAuth();
  const [form, setForm] = React.useState<TeachApplication>(EMPTY);
  const [cats, setCats] = React.useState<{ id: string; name: string }[]>([]);
  const [mine, setMine] = React.useState<{ id: string; title: string; stage: string }[]>([]);
  const [state, setState] = React.useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    fetchLibraryHome()
      .then((r) => setCats(r.categories.map((c) => ({ id: c.id, name: c.name }))))
      .catch(() => undefined);
  }, []);
  React.useEffect(() => {
    if (!user) return;
    fetchMyTeachApplications()
      .then((r) => setMine(r.applications))
      .catch(() => undefined);
  }, [user, state]);

  const set = (k: keyof TeachApplication) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    setError('');
    try {
      await applyToTeach(form);
      setState('sent');
      setForm(EMPTY);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send');
      setState('error');
    }
  };

  const field = 'mt-2 w-full rounded-2xl border border-line bg-[var(--bg-surface)] px-4 py-3 text-base text-heading outline-none focus:border-[var(--brand-sky)]';
  const label = 'block text-sm font-bold text-heading';
  const open = mine.find((m) => !['published', 'rejected'].includes(m.stage));

  return (
    <>
      <Head>
        <title>Teach on TiEEdu · Write a course</title>
        <meta name="description" content="Write a course for the TiEEdu library. Apply with a sample lesson; we help with a template, a style guide and editing." />
        <link key="canonical" rel="canonical" href="https://tieedu.in/teach-on-tieedu" />
      </Head>
      <main className="mx-auto w-full max-w-[960px] px-5 pb-24 pt-10 sm:px-8">
        <LibraryBreadcrumbs items={[{ label: 'Courses', href: '/courses' }, { label: 'Teach on TiEEdu' }]} />
        <header className="mt-6">
          <p className="text-xs font-bold uppercase tracking-widest text-link">For teachers and experts</p>
          <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-heading sm:text-5xl">Write a course for the library</h1>
          <p className="mt-4 text-lg leading-relaxed text-body">
            We are building a library people of every age can learn from — university subjects, AI, life sciences, psychology,
            professional skills and everyday learning. If you know a subject well and can explain it simply, we would like to hear from you.
          </p>
        </header>

        <ol className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-3xl border border-line bg-card p-5">
              <s.icon size={22} aria-hidden className="text-link" />
              <p className="mt-3 text-xs font-bold uppercase tracking-widest text-muted">Step {i + 1}</p>
              <h2 className="mt-1 font-display text-lg font-bold text-heading">{s.title}</h2>
              <p className="mt-1.5 text-sm text-body">{s.body}</p>
            </li>
          ))}
        </ol>

        {mine.length > 0 && (
          <section className="mt-10 rounded-3xl border border-line bg-card p-6">
            <h2 className="font-display text-xl font-bold text-heading">Your applications</h2>
            <ul className="mt-3 space-y-2">
              {mine.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-heading">{m.title}</span>
                  <span className="rounded-full bg-signal-soft px-3 py-1 text-xs font-bold text-link">{PIPELINE_STAGE_LABELS[m.stage] || m.stage}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="apply-heading" className="mt-10 rounded-3xl border border-line bg-card p-6 sm:p-8">
          <h2 id="apply-heading" className="font-display text-2xl font-bold text-heading">Apply</h2>
          {!user ? (
            <p className="mt-3 text-base text-body">
              <Link href="/login?next=/teach-on-tieedu" className="font-bold text-link hover:underline">
                Sign in
              </Link>{' '}
              to apply — we use your account to keep you updated on your application.
            </p>
          ) : state === 'sent' ? (
            <p className="mt-3 inline-flex items-start gap-2 text-base text-body">
              <CheckCircle2 size={20} aria-hidden className="mt-0.5 shrink-0 text-success" />
              Thank you — your application is in. You can see its stage on this page.
            </p>
          ) : open ? (
            <p className="mt-3 text-base text-body">Your application “{open.title}” is being reviewed. You can apply again once it is decided.</p>
          ) : (
            <form onSubmit={submit} className="mt-5 space-y-5">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className={label} htmlFor="t-name">Your name (as it should appear)</label>
                  <input id="t-name" value={form.name} onChange={set('name')} className={field} maxLength={120} />
                </div>
                <div>
                  <label className={label} htmlFor="t-cat">Category</label>
                  <select id="t-cat" value={form.category_id} onChange={set('category_id')} className={field}>
                    <option value="">Choose one</option>
                    {cats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value="other">Something else</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className={label} htmlFor="t-title">Course title</label>
                  <input id="t-title" required value={form.title} onChange={set('title')} className={field} maxLength={160} placeholder="e.g. Design Thinking for Beginners" />
                </div>
                <div>
                  <label className={label} htmlFor="t-subject">Subject</label>
                  <input id="t-subject" required value={form.subject_area} onChange={set('subject_area')} className={field} maxLength={160} placeholder="e.g. Psychology" />
                </div>
              </div>
              <div>
                <label className={label} htmlFor="t-cred">Your experience and qualifications</label>
                <textarea id="t-cred" required value={form.credentials} onChange={set('credentials')} rows={3} className={field} maxLength={2000} />
              </div>
              <div>
                <label className={label} htmlFor="t-prop">What will learners be able to do after your course? Who is it for?</label>
                <textarea id="t-prop" required value={form.proposal} onChange={set('proposal')} rows={5} className={field} maxLength={4000} />
              </div>
              <div>
                <label className={label} htmlFor="t-url">Sample lesson — a link (video, document or page)</label>
                <input id="t-url" type="url" value={form.sample_url} onChange={set('sample_url')} className={field} placeholder="https://" />
              </div>
              <div>
                <label className={label} htmlFor="t-sample">…or paste a sample lesson</label>
                <textarea id="t-sample" value={form.sample_text} onChange={set('sample_text')} rows={6} className={field} maxLength={8000} />
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className={label} htmlFor="t-lang">Languages you teach in</label>
                  <input id="t-lang" value={form.languages} onChange={set('languages')} className={field} placeholder="English, Hindi" />
                </div>
                <div>
                  <label className={label} htmlFor="t-links">LinkedIn or website</label>
                  <input id="t-links" value={form.links} onChange={set('links')} className={field} />
                </div>
              </div>
              {state === 'error' && <p className="text-sm font-semibold text-danger">{error}</p>}
              <button
                type="submit"
                disabled={state === 'sending'}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[var(--brand-sky)] px-8 text-base font-bold text-white disabled:opacity-50"
              >
                {state === 'sending' ? 'Sending…' : 'Send application'}
              </button>
            </form>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
