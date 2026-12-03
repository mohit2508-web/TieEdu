import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, ImagePlus, Plus, RefreshCw, Save, Trash2, Upload, UserRound } from 'lucide-react';
import { BrandLoader } from '@/components/brand/BrandLoader';
import { ErrorState } from '@/components/common/ErrorState';
import { createEvent, fetchEventsAdmin, removeEvent, updateEvent, uploadEventPhoto } from '@/lib/events/adminApi';
import { mediaSrc, type AgendaItem, type EventFormat, type EventSpeaker, type TieEvent } from '@/lib/events/content';
import { cn } from '@/lib/cn';

/**
 * Admin → Content → Events: everything on /events and /events/[slug].
 * Pick an event on the left, edit it on the right, press Save. Speaker photos
 * upload straight from here; they show on the site within a minute of saving.
 */

const input = 'h-10 w-full rounded-md border border-line bg-card px-3 text-body-md text-heading focus:border-signal focus:outline-none';
const area = 'w-full rounded-md border border-line bg-card px-3 py-2 text-body-md text-heading focus:border-signal focus:outline-none';
const label = 'flex flex-col gap-1 text-sm font-semibold text-heading';
const hint = 'text-xs font-normal text-muted';
const card = 'rounded-2xl border border-line bg-card p-5';
const FORMATS: EventFormat[] = ['LinkedIn Live', 'Workshop', 'National event', 'Webinar'];

const blankSpeaker = (): EventSpeaker => ({ name: null, role: null, org: null, country: null, photo: null, linkedin: null, topic: null, host: false });

const blankEvent = (): TieEvent => ({
  slug: '', title: '', subtitle: '', tagline: '', format: 'LinkedIn Live',
  start: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) + 'T19:00:00+05:30',
  durationMin: 60, timeKnown: false, joinUrl: null, recordingUrl: null, cover: null, accent: '#0A66C2',
  about: [], learn: [], forWho: [], speakers: [blankSpeaker()], agenda: [], faq: [], externalPage: null, tags: [], published: false,
});

/** "2026-12-05T19:00:00+05:30" → ["2026-12-05", "19:00"] (IST as stored). */
const splitStart = (iso: string): [string, string] => [iso.slice(0, 10), iso.slice(11, 16) || '19:00'];
const toLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const toParas = (s: string) => s.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);

function PhotoPicker({ value, onChange, round, labelText }: { value: string | null; onChange: (v: string | null) => void; round?: boolean; labelText: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    setErr('');
    try {
      onChange(await uploadEventPhoto(f));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };
  const src = mediaSrc(value);
  return (
    <div className="flex items-center gap-3">
      <div className={cn('grid shrink-0 place-items-center overflow-hidden bg-surface-hover text-muted', round ? 'h-20 w-16 rounded-xl' : 'h-16 w-28 rounded-lg')}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded photo
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : round ? (
          <UserRound className="h-7 w-7" aria-hidden />
        ) : (
          <ImagePlus className="h-6 w-6" aria-hidden />
        )}
      </div>
      <div className="flex flex-col items-start gap-1">
        <label className={cn('btn btn-secondary focus-ring inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 px-3 text-xs', busy && 'pointer-events-none opacity-50')}>
          <Upload className="h-3.5 w-3.5" aria-hidden /> {busy ? 'Uploading…' : value ? `Change ${labelText}` : `Upload ${labelText}`}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {value && (
          <button type="button" onClick={() => onChange(null)} className="text-xs font-semibold text-link">
            Remove
          </button>
        )}
        {err && <span className="text-xs font-semibold text-danger">{err}</span>}
      </div>
    </div>
  );
}

function SpeakerEditor({ s, i, n, set, move, remove }: { s: EventSpeaker; i: number; n: number; set: (s: EventSpeaker) => void; move: (d: -1 | 1) => void; remove: () => void }) {
  const f = (k: keyof EventSpeaker) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ ...s, [k]: e.target.value || null });
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-heading">
          {s.host ? 'Host' : `Speaker ${i + 1}`}
          {!s.name && <span className="ml-2 rounded-full bg-signal-soft px-2 py-0.5 text-[11px] text-signal-ink">shows “Revealing soon”</span>}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" disabled={i === 0} onClick={() => move(-1)} className="rounded p-1.5 text-muted hover:bg-surface-hover disabled:opacity-30" aria-label="Move up">
            <ArrowUp className="h-4 w-4" />
          </button>
          <button type="button" disabled={i === n - 1} onClick={() => move(1)} className="rounded p-1.5 text-muted hover:bg-surface-hover disabled:opacity-30" aria-label="Move down">
            <ArrowDown className="h-4 w-4" />
          </button>
          <button type="button" onClick={remove} className="rounded p-1.5 text-danger hover:bg-surface-hover" aria-label="Remove speaker">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      <PhotoPicker value={s.photo} onChange={(photo) => set({ ...s, photo })} round labelText="photo" />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Name<input value={s.name ?? ''} onChange={f('name')} className={input} placeholder="Leave empty until revealed" /></label>
        <label className={label}>Country<input value={s.country ?? ''} onChange={f('country')} className={input} placeholder="e.g. USA" /></label>
        <label className={label}>Role<input value={s.role ?? ''} onChange={f('role')} className={input} placeholder="e.g. Forward Deployed Engineer" /></label>
        <label className={label}>Company<input value={s.org ?? ''} onChange={f('org')} className={input} /></label>
      </div>
      <label className={label}>LinkedIn profile<input value={s.linkedin ?? ''} onChange={f('linkedin')} className={input} placeholder="https://www.linkedin.com/in/…" /></label>
      <label className={label}>Talk topic (one line)<textarea value={s.topic ?? ''} onChange={f('topic')} rows={2} className={area} /></label>
      <label className="inline-flex items-center gap-2 text-sm text-body">
        <input type="checkbox" checked={!!s.host} onChange={(e) => set({ ...s, host: e.target.checked })} /> Host / moderator (not counted as a guest speaker)
      </label>
    </div>
  );
}

function Editor({ initial, isNew, onSaved, onDeleted }: { initial: TieEvent; isNew: boolean; onSaved: (e: TieEvent) => void; onDeleted: () => void }) {
  const [d, setD] = useState<TieEvent>(initial);
  const [date, setDate] = useState(splitStart(initial.start)[0]);
  const [time, setTime] = useState(splitStart(initial.start)[1]);
  const [about, setAbout] = useState(initial.about.join('\n\n'));
  const [learn, setLearn] = useState(initial.learn.join('\n'));
  const [forWho, setForWho] = useState(initial.forWho.join('\n'));
  const [tags, setTags] = useState(initial.tags.join(', '));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const up = <K extends keyof TieEvent>(k: K, v: TieEvent[K]) => setD((x) => ({ ...x, [k]: v }));
  const setSpeaker = (i: number, s: EventSpeaker) => up('speakers', d.speakers.map((x, j) => (j === i ? s : x)));
  const moveSpeaker = (i: number, dir: -1 | 1) => {
    const list = d.speakers.slice();
    [list[i], list[i + dir]] = [list[i + dir]!, list[i]!];
    up('speakers', list);
  };
  const setAgenda = (i: number, a: AgendaItem) => up('agenda', d.agenda.map((x, j) => (j === i ? a : x)));
  const setFaq = (i: number, q: [string, string]) => up('faq', d.faq.map((x, j) => (j === i ? q : x)));

  const save = async () => {
    setSaving(true);
    setMsg(null);
    const body: TieEvent = {
      ...d,
      start: `${date}T${time || '00:00'}`,
      about: toParas(about),
      learn: toLines(learn),
      forWho: toLines(forWho),
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
    };
    try {
      const r = isNew ? await createEvent(body) : await updateEvent(initial.slug, body);
      setMsg({ ok: true, text: 'Saved. The site shows it within a minute.' });
      onSaved(r.event);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save' });
    } finally {
      setSaving(false);
    }
  };

  const del = async () => {
    if (!window.confirm(`Delete “${initial.title}” from the site? This cannot be undone.`)) return;
    try {
      await removeEvent(initial.slug);
      onDeleted();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not delete' });
    }
  };

  const named = d.speakers.filter((s) => s.name).length;

  return (
    <div className="flex flex-col gap-5">
      {/* sticky save bar */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card/95 p-3 backdrop-blur">
        <span className="min-w-0 flex-1 truncate font-bold text-heading">{d.title || 'New event'}</span>
        {msg && <span className={cn('text-sm font-semibold', msg.ok ? 'text-success' : 'text-danger')}>{msg.text}</span>}
        {!isNew && (
          <a href={d.externalPage || `/events/${initial.slug}`} target="_blank" rel="noreferrer" className="btn btn-secondary inline-flex min-h-[38px] items-center gap-1.5 px-3 text-sm">
            <ExternalLink className="h-4 w-4" aria-hidden /> View
          </a>
        )}
        {!isNew && (
          <button type="button" onClick={del} className="btn btn-secondary inline-flex min-h-[38px] items-center gap-1.5 px-3 text-sm text-danger">
            <Trash2 className="h-4 w-4" aria-hidden /> Delete
          </button>
        )}
        <button type="button" onClick={save} disabled={saving} className="btn btn-primary inline-flex min-h-[38px] items-center gap-1.5 px-4 text-sm">
          <Save className="h-4 w-4" aria-hidden /> {saving ? 'Saving…' : isNew ? 'Create event' : 'Save'}
        </button>
      </div>

      <section className={card}>
        <h3 className="mb-4 text-h3 text-heading">Basics</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Title<input value={d.title} onChange={(e) => up('title', e.target.value)} className={input} placeholder="SDE to FDE" /></label>
          <label className={label}>
            Web address
            <input value={d.slug} onChange={(e) => up('slug', e.target.value)} className={input} placeholder="made from the title if empty" />
            <span className={hint}>/events/{d.slug || '…'}</span>
          </label>
          <label className={cn(label, 'sm:col-span-2')}>Full name / subtitle<input value={d.subtitle} onChange={(e) => up('subtitle', e.target.value)} className={input} /></label>
          <label className={cn(label, 'sm:col-span-2')}>Short pitch (shown in the hero and on cards)<textarea value={d.tagline} onChange={(e) => up('tagline', e.target.value)} rows={2} className={area} /></label>
          <label className={label}>
            Type
            <select value={d.format} onChange={(e) => up('format', e.target.value as EventFormat)} className={input}>
              {FORMATS.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          <label className={label}>Tags (comma separated)<input value={tags} onChange={(e) => setTags(e.target.value)} className={input} placeholder="Careers, AI" /></label>
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-heading">
            <input type="checkbox" checked={d.published !== false} onChange={(e) => up('published', e.target.checked)} /> Show on the site
          </label>
          <label className={label}>
            Card colour
            <span className="flex items-center gap-2">
              <input type="color" value={d.accent} onChange={(e) => up('accent', e.target.value)} className="h-10 w-14 rounded border border-line" />
              <span className={hint}>{d.accent}</span>
            </span>
          </label>
        </div>
      </section>

      <section className={card}>
        <h3 className="mb-4 text-h3 text-heading">When and where</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={label}>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} /></label>
          <label className={label}>Start time (IST)<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={input} disabled={!d.timeKnown} /></label>
          <label className={label}>Length (minutes)<input type="number" min={15} max={1440} value={d.durationMin} onChange={(e) => up('durationMin', Number(e.target.value))} className={input} /></label>
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-heading sm:col-span-3">
            <input type="checkbox" checked={d.timeKnown} onChange={(e) => up('timeKnown', e.target.checked)} /> Time is fixed (turns on the hour-minute countdown and “Add to calendar”; off shows “Time announced soon”)
          </label>
          <label className={cn(label, 'sm:col-span-3')}>
            LinkedIn event link
            <input value={d.joinUrl ?? ''} onChange={(e) => up('joinUrl', e.target.value || null)} className={input} placeholder="https://www.linkedin.com/events/…" />
            <span className={hint}>Empty: the button says “Follow TiEEdu on LinkedIn”.</span>
          </label>
          <label className={cn(label, 'sm:col-span-3')}>Recording link (after the event)<input value={d.recordingUrl ?? ''} onChange={(e) => up('recordingUrl', e.target.value || null)} className={input} placeholder="https://…" /></label>
          <label className={cn(label, 'sm:col-span-3')}>
            Own page instead (optional)
            <input value={d.externalPage ?? ''} onChange={(e) => up('externalPage', e.target.value || null)} className={input} placeholder="/aiq" />
            <span className={hint}>For events that already have a page, like AIQ. Leave empty for a normal event page.</span>
          </label>
          <div className="sm:col-span-3">
            <span className="mb-1 block text-sm font-semibold text-heading">Cover photo (optional, shown on the event card)</span>
            <PhotoPicker value={d.cover} onChange={(cover) => up('cover', cover)} labelText="cover" />
          </div>
        </div>
      </section>

      <section className={card}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-h3 text-heading">
            Speakers <span className="text-sm font-normal text-muted">· {named} of {d.speakers.length} revealed</span>
          </h3>
          <button type="button" onClick={() => up('speakers', [...d.speakers, blankSpeaker()])} className="btn btn-secondary inline-flex min-h-[36px] items-center gap-1.5 px-3 text-sm">
            <Plus className="h-4 w-4" aria-hidden /> Add speaker
          </button>
        </div>
        <p className="mb-4 text-sm text-muted">A slot without a name shows as “Revealing soon”. Portrait photos (4:5) look best.</p>
        <div className="grid gap-4 xl:grid-cols-2">
          {d.speakers.map((s, i) => (
            <SpeakerEditor key={i} s={s} i={i} n={d.speakers.length} set={(x) => setSpeaker(i, x)} move={(dir) => moveSpeaker(i, dir)} remove={() => up('speakers', d.speakers.filter((_, j) => j !== i))} />
          ))}
        </div>
      </section>

      <section className={card}>
        <h3 className="mb-4 text-h3 text-heading">Event page text</h3>
        <div className="grid gap-4">
          <label className={label}>About the event<span className={hint}>Leave an empty line between paragraphs.</span><textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={6} className={area} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>What you will take away<span className={hint}>One point per line.</span><textarea value={learn} onChange={(e) => setLearn(e.target.value)} rows={6} className={area} /></label>
            <label className={label}>Who should attend<span className={hint}>One per line.</span><textarea value={forWho} onChange={(e) => setForWho(e.target.value)} rows={6} className={area} /></label>
          </div>
        </div>
      </section>

      <section className={card}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-h3 text-heading">Agenda</h3>
          <button type="button" onClick={() => up('agenda', [...d.agenda, { time: null, title: '', text: '' }])} className="btn btn-secondary inline-flex min-h-[36px] items-center gap-1.5 px-3 text-sm">
            <Plus className="h-4 w-4" aria-hidden /> Add item
          </button>
        </div>
        <div className="flex flex-col gap-3">
          {d.agenda.map((a, i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[110px_1fr_auto]">
              <input value={a.time ?? ''} onChange={(e) => setAgenda(i, { ...a, time: e.target.value || null })} className={input} placeholder="7:00 pm" aria-label="Time" />
              <div className="flex flex-col gap-2">
                <input value={a.title} onChange={(e) => setAgenda(i, { ...a, title: e.target.value })} className={input} placeholder="Title" aria-label="Title" />
                <input value={a.text} onChange={(e) => setAgenda(i, { ...a, text: e.target.value })} className={input} placeholder="One line about it" aria-label="Description" />
              </div>
              <button type="button" onClick={() => up('agenda', d.agenda.filter((_, j) => j !== i))} className="self-start rounded p-2 text-danger hover:bg-surface-hover" aria-label="Remove item">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {!d.agenda.length && <p className="text-sm text-muted">No agenda yet — the section is hidden on the page.</p>}
        </div>
      </section>

      <section className={card}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-h3 text-heading">FAQ</h3>
          <button type="button" onClick={() => up('faq', [...d.faq, ['', '']])} className="btn btn-secondary inline-flex min-h-[36px] items-center gap-1.5 px-3 text-sm">
            <Plus className="h-4 w-4" aria-hidden /> Add question
          </button>
        </div>
        <div className="flex flex-col gap-3">
          {d.faq.map(([q, a], i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_auto]">
              <div className="flex flex-col gap-2">
                <input value={q} onChange={(e) => setFaq(i, [e.target.value, a])} className={input} placeholder="Question" aria-label="Question" />
                <textarea value={a} onChange={(e) => setFaq(i, [q, e.target.value])} rows={2} className={area} placeholder="Answer" aria-label="Answer" />
              </div>
              <button type="button" onClick={() => up('faq', d.faq.filter((_, j) => j !== i))} className="self-start rounded p-2 text-danger hover:bg-surface-hover" aria-label="Remove question">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export const EventsAdminTab: React.FC = () => {
  const [events, setEvents] = useState<TieEvent[] | null>(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<string | 'new' | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const r = await fetchEventsAdmin();
      setEvents(r.events);
      setSel((s) => s ?? r.events.find((e) => e.slug === 'sde-to-fde')?.slug ?? r.events[0]?.slug ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load events');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (error) return <ErrorState title="Could not load events" message={error} onRetry={load} />;
  if (!events) return <BrandLoader caption="Loading events…" />;

  const current = sel === 'new' ? null : events.find((e) => e.slug === sel) ?? null;
  const fmt = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(iso));

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="flex flex-col gap-2 lg:sticky lg:top-4 lg:self-start">
        <div className="flex items-center justify-between">
          <h2 className="text-h2 text-heading">Events</h2>
          <button type="button" onClick={load} className="rounded p-2 text-muted hover:bg-surface-hover" aria-label="Reload">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
        <button type="button" onClick={() => setSel('new')} className={cn('btn btn-primary inline-flex min-h-[40px] items-center justify-center gap-1.5 text-sm')}>
          <Plus className="h-4 w-4" aria-hidden /> New event
        </button>
        <ul className="mt-2 flex flex-col gap-1.5">
          {events.map((e) => (
            <li key={e.slug}>
              <button
                type="button"
                onClick={() => setSel(e.slug)}
                className={cn('flex w-full flex-col items-start rounded-xl border px-3 py-2.5 text-left', sel === e.slug ? 'border-signal bg-signal-soft' : 'border-line bg-card hover:border-strong')}
              >
                <span className="font-semibold text-heading">{e.title}</span>
                <span className="text-xs text-muted">
                  {fmt(e.start)} · {e.format}
                  {e.published === false && ' · hidden'}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <a href="/events" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-link">
          <ExternalLink className="h-4 w-4" aria-hidden /> Open /events
        </a>
      </aside>

      <div className="min-w-0">
        {sel === 'new' ? (
          <Editor key="new" initial={blankEvent()} isNew onSaved={(ev) => { setEvents((l) => [ev, ...(l ?? [])]); setSel(ev.slug); }} onDeleted={() => setSel(null)} />
        ) : current ? (
          <Editor
            key={current.slug + (current.updated_at ?? '')}
            initial={current}
            isNew={false}
            onSaved={(ev) => { setEvents((l) => (l ?? []).map((x) => (x.slug === current.slug ? ev : x))); setSel(ev.slug); }}
            onDeleted={() => { setEvents((l) => (l ?? []).filter((x) => x.slug !== current.slug)); setSel(null); }}
          />
        ) : (
          <p className="text-muted">Pick an event, or make a new one.</p>
        )}
      </div>
    </div>
  );
};
