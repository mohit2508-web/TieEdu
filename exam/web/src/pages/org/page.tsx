import { useEffect, useState } from 'react';
import OrgShell, { orgCan, useOrg } from '@/components/OrgShell';
import { Field, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText } from '@/lib/api';
import { Globe2 } from 'lucide-react';

interface PageForm {
  tagline: string;
  about: string;
  website: string;
  industry: string;
  headquarters: string;
  locations: string;
  size_band: string;
  tech: string;
  roles: { title: string; location: string; note: string }[];
  faqs: { q: string; a: string }[];
}
const EMPTY: PageForm = { tagline: '', about: '', website: '', industry: '', headquarters: '', locations: '', size_band: '', tech: '', roles: [], faqs: [] };

function Editor() {
  const { home, reload } = useOrg();
  const canEdit = orgCan(home, 'org.page.edit');
  const [f, setF] = useState<PageForm>(EMPTY);
  const [slug, setSlug] = useState('');
  const [status, setStatus] = useState('none');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api<{ page: any; slug: string }>('/org/page').then((r) => {
      setSlug(r.slug);
      if (r.page) {
        setStatus(r.page.status);
        setF({ ...EMPTY, ...r.page, locations: (r.page.locations || []).join(', '), tech: (r.page.tech || []).join(', '), roles: r.page.roles || [], faqs: r.page.faqs || [] });
      }
    }, (e) => setError(errText(e)));
  }, []);

  const set = <K extends keyof PageForm>(k: K, v: PageForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      reload();
    } catch (e) {
      setError(errText(e));
    }
  };
  const save = () => run(() => api('/org/page', { method: 'PUT', body: f }), 'Saved.');
  const publish = () => run(async () => {
    await api('/org/page', { method: 'PUT', body: f });
    const r = await api<{ status: string }>('/org/page/publish', { body: {} });
    setStatus(r.status);
  }, 'Published. Your page is public now.');
  const unpublish = () => run(async () => setStatus((await api<{ status: string }>('/org/page/unpublish', { body: {} })).status), 'Taken off the public directory.');

  return (
    <>
      <PageHead icon={Globe2}
        title="Public page"
        sub="Candidates see this page before registering for your drives. It goes public only after your organisation is verified and the owner accepts the platform agreement."
        action={<StatusChip status={status === 'none' ? 'draft' : status} />}
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        {status === 'published' && (
          <Notice kind="info">
            Live at{' '}
            <a href={`/c/${slug}`} target="_blank" rel="noreferrer" className="font-semibold underline">
              /c/{slug}
            </a>
          </Notice>
        )}
      </div>
      <fieldset disabled={!canEdit} className="space-y-6">
        <div className="card grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Tagline" hint="One line, e.g. what you build and for whom.">
              <input className="input" maxLength={160} value={f.tagline} onChange={(e) => set('tagline', e.target.value)} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="About" hint="What you do, how freshers start, what the first year looks like. No fees, no guaranteed jobs.">
              <textarea className="input min-h-40" maxLength={5000} value={f.about} onChange={(e) => set('about', e.target.value)} />
            </Field>
          </div>
          <Field label="Website">
            <input className="input" placeholder="https://" value={f.website} onChange={(e) => set('website', e.target.value)} />
          </Field>
          <Field label="Industry">
            <input className="input" value={f.industry} onChange={(e) => set('industry', e.target.value)} />
          </Field>
          <Field label="Headquarters">
            <input className="input" value={f.headquarters} onChange={(e) => set('headquarters', e.target.value)} />
          </Field>
          <Field label="Size">
            <select className="input" value={f.size_band} onChange={(e) => set('size_band', e.target.value)}>
              {['', '1-50', '51-200', '201-1000', '1001-10000', '10000+'].map((s) => (
                <option key={s} value={s}>
                  {s ? `${s} people` : 'Choose…'}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Office locations" hint="Separate with commas.">
            <input className="input" value={f.locations} onChange={(e) => set('locations', e.target.value)} />
          </Field>
          <Field label="Technology you use" hint="Separate with commas.">
            <input className="input" value={f.tech} onChange={(e) => set('tech', e.target.value)} />
          </Field>
        </div>

        <div className="card space-y-3">
          <h2 className="font-bold">Roles you hire freshers for</h2>
          {f.roles.map((r, i) => (
            <div key={i} className="grid gap-2 md:grid-cols-[2fr_1fr_2fr_auto]">
              <input className="input" aria-label="Role title" placeholder="Role title" value={r.title} onChange={(e) => set('roles', f.roles.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <input className="input" aria-label="Location" placeholder="Location" value={r.location} onChange={(e) => set('roles', f.roles.map((x, j) => (j === i ? { ...x, location: e.target.value } : x)))} />
              <input className="input" aria-label="Note" placeholder="Note (optional)" value={r.note} onChange={(e) => set('roles', f.roles.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} />
              <button type="button" className="btn-ghost" onClick={() => set('roles', f.roles.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
          <button type="button" className="btn-ghost" onClick={() => set('roles', [...f.roles, { title: '', location: '', note: '' }])}>
            Add role
          </button>
        </div>

        <div className="card space-y-3">
          <h2 className="font-bold">Questions candidates ask</h2>
          {f.faqs.map((q, i) => (
            <div key={i} className="grid gap-2">
              <input className="input" aria-label="Question" placeholder="Question" value={q.q} onChange={(e) => set('faqs', f.faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} />
              <textarea className="input min-h-16" aria-label="Answer" placeholder="Answer" value={q.a} onChange={(e) => set('faqs', f.faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} />
              <button type="button" className="btn-ghost justify-self-start" onClick={() => set('faqs', f.faqs.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
          <button type="button" className="btn-ghost" onClick={() => set('faqs', [...f.faqs, { q: '', a: '' }])}>
            Add question
          </button>
        </div>

        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" onClick={save}>
              Save draft
            </button>
            {status !== 'published' ? (
              <button type="button" className="btn-primary" onClick={publish}>
                Save and publish
              </button>
            ) : (
              <>
                <button type="button" className="btn-primary" onClick={save}>
                  Save changes (live)
                </button>
                <button type="button" className="btn-ghost" onClick={unpublish}>
                  Take off the directory
                </button>
              </>
            )}
          </div>
        )}
      </fieldset>
    </>
  );
}

export default function OrgPagePage() {
  return (
    <OrgShell title="Public page">
      <Editor />
    </OrgShell>
  );
}
