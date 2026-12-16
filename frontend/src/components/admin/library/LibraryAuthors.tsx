// Admin → Course library → Authors: profile fields, consent, verification, account link.
//
// Name, title, bio and photo are edited where they always were (Courses tab →
// instructor picker). This screen adds what makes a person a public author.
import React from 'react';
import { Panel, Loading, ErrorNote, OkNote, Btn, Field, TextInput, Toggle, Pill, Empty } from '@/components/admin/course/CourseAdminUi';
import { AuthorAvatar } from '@/components/library/LibraryUi';
import { fetchAdminAuthors, removeAuthorPhoto, updateAdminAuthorProfile, uploadAuthorPhoto, type AdminAuthor } from '@/lib/libraryApi';

const lines = (v: string) => v.split('\n').map((x) => x.trim()).filter(Boolean);

export const LibraryAuthors: React.FC = () => {
  const [rows, setRows] = React.useState<AdminAuthor[] | null>(null);
  const [error, setError] = React.useState('');
  const [open, setOpen] = React.useState<string | null>(null);
  const load = React.useCallback(() => {
    fetchAdminAuthors()
      .then((r) => setRows(r.authors))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  React.useEffect(load, [load]);
  if (!rows) return error ? <ErrorNote>{error}</ErrorNote> : <Loading label="Loading authors" />;

  return (
    <Panel
      title="Authors"
      subtitle="An author is public only when verified and a consent date is recorded. Add new people from Courses → instructor picker, then complete their profile here."
    >
      {rows.length === 0 ? (
        <Empty>No authors yet. Create one from the Courses tab (instructor picker), then return here.</Empty>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {rows.map((a) => (
            <li key={a.id} className="py-3">
              <div className="flex flex-wrap items-center gap-3">
                <AuthorAvatar author={{ name: a.name, photo_url: a.photo_url || null, photo_focus: a.photo_focus || null }} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-heading">{a.name}</p>
                  <p className="text-xs text-muted">
                    {a.title || 'No title'} · {a.course_ids.length} course(s) · reviews {a.reviewed_course_ids.length}
                  </p>
                </div>
                {a.public ? <Pill tone="green">Public</Pill> : <Pill tone="amber">Not public</Pill>}
                {a.legacy_grandfathered && <Pill tone="amber">Confirm consent</Pill>}
                <Btn onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? 'Close' : 'Edit profile'}</Btn>
              </div>
              {open === a.id && <AuthorForm a={a} onSaved={load} />}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

const AuthorForm: React.FC<{ a: AdminAuthor; onSaved: () => void }> = ({ a, onSaved }) => {
  const [f, setF] = React.useState({
    slug: a.slug || '',
    short_bio: a.short_bio || '',
    credentials: (a.credentials || []).join('\n'),
    languages: (a.languages || []).join(', '),
    linkedin: a.links?.linkedin || '',
    website: a.links?.website || '',
    youtube: a.links?.youtube || '',
    scholar: a.links?.scholar || '',
    intro_video_url: a.intro_video_url || '',
    consent_at: a.consent_at ? a.consent_at.slice(0, 10) : '',
    verified: !!a.verified,
    hidden: !!a.hidden,
    user_email: a.user_email || '',
    fx: a.photo_focus?.x ?? 50,
    fy: a.photo_focus?.y ?? 50,
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [ok, setOk] = React.useState(false);
  const [photoUrl, setPhotoUrl] = React.useState(a.photo_url || '');
  const [photoBusy, setPhotoBusy] = React.useState(false);
  const [photoError, setPhotoError] = React.useState('');
  const fileInput = React.useRef<HTMLInputElement | null>(null);

  const upload = async (file: File) => {
    setPhotoBusy(true);
    setPhotoError('');
    try {
      const r = await uploadAuthorPhoto(a.id, file);
      setPhotoUrl(r.photo_url);
      setF((x) => ({ ...x, fx: 50, fy: 50 }));
      onSaved();
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Could not upload the photo');
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    if (!window.confirm(`Remove ${a.name}'s photo? Their initials will show instead.`)) return;
    setPhotoBusy(true);
    setPhotoError('');
    try {
      await removeAuthorPhoto(a.id);
      setPhotoUrl('');
      onSaved();
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Could not remove the photo');
    } finally {
      setPhotoBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError('');
    setOk(false);
    try {
      await updateAdminAuthorProfile(a.id, {
        slug: f.slug,
        short_bio: f.short_bio,
        credentials: lines(f.credentials),
        languages: f.languages.split(',').map((x) => x.trim()).filter(Boolean),
        links: { linkedin: f.linkedin, website: f.website, youtube: f.youtube, scholar: f.scholar },
        intro_video_url: f.intro_video_url,
        consent_at: f.consent_at || '',
        hidden: f.hidden,
        user_email: f.user_email,
        photo_focus: { x: f.fx, y: f.fy },
        verified: f.verified,
      });
      setOk(true);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 grid grid-cols-1 gap-3 rounded-2xl border border-line p-4 sm:grid-cols-2">
      <Field label="Page address" hint={`/authors/${f.slug || '…'}`}><TextInput value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></Field>
      <Field label="Sign-in account email" hint="Links Q&A answers to this author (Author mark, can pin answers)."><TextInput value={f.user_email} onChange={(e) => setF({ ...f, user_email: e.target.value })} /></Field>
      <Field label="Short bio (1-2 lines, for cards)" className="sm:col-span-2"><TextInput value={f.short_bio} maxLength={240} onChange={(e) => setF({ ...f, short_bio: e.target.value })} /></Field>
      <Field label="Credentials (one per line)" className="sm:col-span-2">
        <textarea value={f.credentials} onChange={(e) => setF({ ...f, credentials: e.target.value })} rows={3} className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm" placeholder={'PhD, IIT Delhi\n15 years teaching psychology'} />
      </Field>
      <Field label="Languages taught in (comma separated)"><TextInput value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} /></Field>
      <Field label="Intro video (YouTube URL)"><TextInput value={f.intro_video_url} onChange={(e) => setF({ ...f, intro_video_url: e.target.value })} /></Field>
      <Field label="LinkedIn"><TextInput value={f.linkedin} onChange={(e) => setF({ ...f, linkedin: e.target.value })} /></Field>
      <Field label="Website"><TextInput value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></Field>
      <Field label="YouTube channel"><TextInput value={f.youtube} onChange={(e) => setF({ ...f, youtube: e.target.value })} /></Field>
      <Field label="Google Scholar"><TextInput value={f.scholar} onChange={(e) => setF({ ...f, scholar: e.target.value })} /></Field>
      <Field
        label="Photo"
        hint={`A clear, front-facing portrait. JPG, PNG or WebP, up to 4 MB, at least 400×400 (600×600 or larger is best).${photoUrl ? ' Then move the sliders so the face sits well in both the circle and the square, and Save profile.' : ''}`}
        className="sm:col-span-2"
      >
        <div className="flex flex-wrap items-center gap-4">
          <AuthorAvatar author={{ name: a.name, photo_url: photoUrl || null, photo_focus: { x: f.fx, y: f.fy } }} size={96} />
          {photoUrl && (
            <AuthorAvatar author={{ name: a.name, photo_url: photoUrl, photo_focus: { x: f.fx, y: f.fy } }} size={40} />
          )}
          {photoUrl && (
            /* The author page shows the same photo as a large square. */
            <AuthorAvatar author={{ name: a.name, photo_url: photoUrl, photo_focus: { x: f.fx, y: f.fy } }} size={96} shape="square" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void upload(file);
              }}
            />
            <Btn variant="primary" busy={photoBusy} onClick={() => fileInput.current?.click()}>
              {photoUrl ? 'Change photo' : 'Upload photo'}
            </Btn>
            {photoUrl && (
              <Btn variant="danger" disabled={photoBusy} onClick={removePhoto}>
                Remove
              </Btn>
            )}
          </div>
          {photoUrl && (
            <div className="flex flex-wrap items-center gap-4">
              <label className="text-xs">Left-right <input type="range" min={0} max={100} value={f.fx} onChange={(e) => setF({ ...f, fx: Number(e.target.value) })} /></label>
              <label className="text-xs">Up-down <input type="range" min={0} max={100} value={f.fy} onChange={(e) => setF({ ...f, fy: Number(e.target.value) })} /></label>
            </div>
          )}
        </div>
        {photoError && <p className="mt-2 text-xs font-semibold text-red-700">{photoError}</p>}
      </Field>
      <Field label="Consent date" hint="When this person agreed to be listed publicly.">
        <TextInput type="date" value={f.consent_at} onChange={(e) => setF({ ...f, consent_at: e.target.value })} />
      </Field>
      <div className="space-y-2">
        <Toggle checked={f.verified} onChange={(v) => setF({ ...f, verified: v })} label="Verified (identity and credentials checked)" />
        <Toggle checked={f.hidden} onChange={(v) => setF({ ...f, hidden: v })} label="Hide from public pages" />
      </div>
      {error && <div className="sm:col-span-2"><ErrorNote>{error}</ErrorNote></div>}
      {ok && <div className="sm:col-span-2"><OkNote>Saved.</OkNote></div>}
      <div className="sm:col-span-2">
        <Btn variant="primary" busy={busy} onClick={save}>Save profile</Btn>
      </div>
    </div>
  );
};
