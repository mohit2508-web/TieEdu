import { useState } from 'react';
import { useRouter } from 'next/router';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { Button, Card, Field, inputCls, Sheet, toast } from '@/components/track/ui';
import { getAdminOrg, setAdminOrg, tsend } from '@/lib/trackApi';

/** TiEEdu admin only: create organisations and open one to set it up. */
function Orgs() {
  const router = useRouter();
  const { me, reload } = useTrack();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', slug: '', short_name: '', type: 'college', theme_color: '#1F6F5C', logo_url: '', programme_name: 'Placement Preparation Programme', starts_on: '', ends_on: '' });
  const current = getAdminOrg();

  const create = async () => {
    try {
      await tsend('POST', '/admin/orgs', f);
      toast('Organisation created');
      setOpen(false);
      setAdminOrg(f.slug);
      await reload();
      void router.push(f.type === 'aiq' ? '/track/aiq' : '/track/head/people');
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const openOrg = async (slug: string, type?: string) => {
    setAdminOrg(slug);
    await reload();
    void router.push(type === 'aiq' ? '/track/aiq' : '/track/head');
  };

  return (
    <div className="space-y-4">
      <Sheet open={open} onClose={() => setOpen(false)} title="New organisation" wide
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" onClick={create}>Create</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Full name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="GLA University" /></Field></div>
          <Field label="Short code" hint="Used in the login link: /track/login?org=code"><input className={inputCls} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} placeholder="gla" /></Field>
          <Field label="Short name"><input className={inputCls} value={f.short_name} onChange={(e) => setF({ ...f, short_name: e.target.value })} placeholder="GLA" /></Field>
          <Field label="Type">
            <select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, ...(e.target.value === 'aiq' && f.programme_name === 'Placement Preparation Programme' ? { programme_name: 'AIQ India 2027 outreach' } : {}) })}>
              <option value="college">College / university</option><option value="company">Company (L&amp;D)</option><option value="training_institute">Training institute</option><option value="aiq">AIQ outreach (registrations + callers)</option>
            </select>
          </Field>
          <Field label="Brand colour"><div className="flex gap-2"><input type="color" value={f.theme_color} onChange={(e) => setF({ ...f, theme_color: e.target.value })} className="h-10 w-12 rounded-lg border border-line" /><input className={inputCls} value={f.theme_color} onChange={(e) => setF({ ...f, theme_color: e.target.value })} /></div></Field>
          <div className="sm:col-span-2"><Field label="Logo URL (https, optional)"><input className={inputCls} value={f.logo_url} onChange={(e) => setF({ ...f, logo_url: e.target.value })} /></Field></div>
          <div className="sm:col-span-2"><Field label="Programme name"><input className={inputCls} value={f.programme_name} onChange={(e) => setF({ ...f, programme_name: e.target.value })} /></Field></div>
          <Field label="Programme starts"><input type="date" className={inputCls} value={f.starts_on} onChange={(e) => setF({ ...f, starts_on: e.target.value })} /></Field>
          <Field label="Programme ends"><input type="date" className={inputCls} value={f.ends_on} onChange={(e) => setF({ ...f, ends_on: e.target.value })} /></Field>
        </div>
      </Sheet>

      <div className="flex justify-between gap-2">
        <p className="text-sm text-muted">Each organisation is fully separate: its own people, batches, data and branding.</p>
        <Button variant="primary" onClick={() => setOpen(true)}>+ New organisation</Button>
      </div>
      <Card pad={false}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">Organisation</th><th className="px-3 font-medium">Code</th><th className="px-3 text-right font-medium">People</th><th className="px-3 font-medium">Login link</th><th className="px-3" /></tr></thead>
          <tbody>
            {(me.orgs || []).length === 0 && <tr><td colSpan={5} className="px-5 py-8 text-center text-muted">No organisations yet.</td></tr>}
            {(me.orgs || []).map((o) => (
              <tr key={o.id} className="border-b border-line last:border-0">
                <td className="px-5 py-2.5 font-medium text-heading">{o.name}{current === o.slug && <span className="ml-2 text-xs text-muted">(open)</span>}</td>
                <td className="px-3 font-mono text-xs">{o.slug}</td>
                <td className="px-3 text-right tabular-nums">{o.members}</td>
                <td className="px-3 text-xs"><button className="text-link hover:underline" onClick={() => { void navigator.clipboard?.writeText(`${window.location.origin}/track/login?org=${o.slug}`); toast('Link copied'); }}>Copy</button></td>
                <td className="px-3 text-right"><Button size="sm" onClick={() => openOrg(o.slug, o.type)}>Open</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function AdminPage() {
  return (
    <TrackShell title="Organisations" roles={['super']}>
      <Orgs />
    </TrackShell>
  );
}
