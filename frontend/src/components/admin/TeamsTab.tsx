import React, { useState } from 'react';
import { Network, LayoutGrid, KeyRound, Search } from 'lucide-react';
import {
  LOGIN_KIND_LABEL, PEOPLE, PORTALS, TEAMS, loginPlace, portalName,
  type LoginKind, type Person, type Portal, type PortalId, type Team,
} from '@/lib/teamMap';

/**
 * Teams: who does what, who runs each portal, and how many logins each kind of
 * person has (read-only reference). Data lives in lib/teamMap.ts, next to the
 * role ids each portal really uses.
 */

type View = 'tree' | 'portal' | 'logins';

const has = (parts: string[], q: string) => !q || parts.join(' ').toLowerCase().includes(q);
const teamText = (t: Team) => [t.name, t.summary, ...t.duties, ...t.adminTabs, ...t.roles.map((r) => `${r.id} ${r.label}`)];
const teamName = (id: string) => TEAMS.find((t) => t.id === id)?.name || id;

/** A tree level: a vertical line on the left, each child hangs off it. */
const Branch: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="ml-3 border-l-2 border-gray-200 pl-4 flex flex-col gap-2 mt-2">{children}</div>
);
const Leaf: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="relative before:absolute before:-left-4 before:top-3 before:w-3 before:border-t-2 before:border-gray-200">{children}</div>
);

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{children}</p>
);

const RoleChip: React.FC<{ portal: PortalId; id: string; label: string; showPortal?: boolean }> = ({ portal, id, label, showPortal }) => (
  <span className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-0.5 text-xs">
    {showPortal && <span className="font-semibold text-muted">{portalName(portal)} ·</span>}
    <span className="text-heading">{label}</span>
    <code className="text-[10px] text-muted">{id}</code>
  </span>
);

const CustomerBadge = () => (
  <span className="rounded-full bg-signal-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">Customer side</span>
);

/* ------------------------------ Hierarchy -------------------------------- */

const TeamNode: React.FC<{ team: Team; q: string }> = ({ team, q }) => {
  const kids = TEAMS.filter((t) => t.reportsTo === team.id);
  const show = has(teamText(team), q);
  const kidNodes = kids.map((k) => <TeamNode key={k.id} team={k} q={q} />);
  return (
    <Leaf>
      {show && (
        <div className="vault-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-extrabold text-heading">{team.name}</h3>
            {team.external && <CustomerBadge />}
          </div>
          <p className="mt-1 text-sm text-muted">{team.summary}</p>
          <ul className="mt-2 list-disc pl-5 text-sm space-y-0.5">
            {team.duties.map((d) => <li key={d}>{d}</li>)}
          </ul>
          <div className="mt-3">
            <Label>Roles to grant</Label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {team.roles.map((r) => <RoleChip key={`${r.portal}-${r.id}`} {...r} showPortal />)}
            </div>
          </div>
          {team.adminTabs.length > 0 && (
            <div className="mt-3">
              <Label>Works in these admin tabs</Label>
              <p className="mt-1 text-xs">{team.adminTabs.join(' · ')}</p>
            </div>
          )}
        </div>
      )}
      {kids.length > 0 && <Branch>{kidNodes}</Branch>}
    </Leaf>
  );
};

/* ------------------------------- Portals --------------------------------- */

const PortalTree: React.FC<{ portal: Portal; q: string }> = ({ portal: p, q }) => {
  const teams = TEAMS.filter((t) => t.roles.some((r) => r.portal === p.id));
  const staff = teams.filter((t) => !t.external);
  const customers = teams.filter((t) => t.external);
  const people = PEOPLE.filter((x) => x.logins.some((l) => l.portal === p.id));
  const text = [p.name, p.where, p.what, p.accessBy, p.signIn, ...teams.flatMap(teamText)];
  if (!has(text, q)) return null;

  const roleList = (list: Team[]) => list.map((t) => (
    <Leaf key={t.id}>
      <p className="text-sm font-bold text-heading">{t.name}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {t.roles.filter((r) => r.portal === p.id).map((r) => <RoleChip key={r.id} {...r} />)}
      </div>
    </Leaf>
  ));

  return (
    <div className="vault-card p-4">
      <h3 className="text-lg font-extrabold text-heading">
        {p.name} <span className="text-sm font-semibold text-muted">· {p.where}</span>
      </h3>
      <p className="text-sm text-muted">{p.what}</p>
      <Branch>
        <Leaf>
          <Label>Runs it (TiEEdu)</Label>
          <p className="text-sm">{p.runBy.map(teamName).join(' · ')}</p>
        </Leaf>
        <Leaf>
          <Label>Who lets a new person in</Label>
          <p className="text-sm">{p.accessBy}</p>
        </Leaf>
        <Leaf>
          <Label>How people sign in</Label>
          <p className="text-sm">{p.signIn}</p>
        </Leaf>
        {staff.length > 0 && (
          <Leaf>
            <Label>TiEEdu roles here</Label>
            <Branch>{roleList(staff)}</Branch>
          </Leaf>
        )}
        {customers.length > 0 && (
          <Leaf>
            <Label>Customer-side roles here</Label>
            <Branch>{roleList(customers)}</Branch>
          </Leaf>
        )}
        {people.length > 0 && (
          <Leaf>
            <Label>Who signs in here</Label>
            <p className="text-sm">{people.map((x) => x.name).join(' · ')}</p>
          </Leaf>
        )}
      </Branch>
    </div>
  );
};

/* -------------------------------- Logins --------------------------------- */

const KIND_STYLE: Record<LoginKind, string> = {
  own: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  sso: 'bg-sky-50 text-sky-800 border-sky-200',
  none: 'bg-gray-50 text-gray-600 border-gray-200',
  planned: 'bg-amber-50 text-amber-800 border-amber-200',
};

const PersonNode: React.FC<{ person: Person }> = ({ person }) => (
  <Leaf>
    <div className="vault-card p-4">
      <h4 className="text-base font-extrabold text-heading">{person.name}</h4>
      <p className="mt-1 text-sm font-semibold">{person.count}</p>
      <Branch>
        {person.logins.map((l) => (
          <Leaf key={l.portal}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-heading">{loginPlace(l.portal)}</span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${KIND_STYLE[l.kind]}`}>{LOGIN_KIND_LABEL[l.kind]}</span>
            </div>
            <p className="text-sm text-muted">{l.how}</p>
          </Leaf>
        ))}
      </Branch>
      {person.note && <p className="mt-3 text-xs text-muted">Note: {person.note}</p>}
    </div>
  </Leaf>
);

const GROUPS: Person['group'][] = ['Students', 'College staff', 'School', 'TiEEdu staff', 'Partners'];

/* --------------------------------- Tab ----------------------------------- */

export const TeamsTab: React.FC = () => {
  const [view, setView] = useState<View>('tree');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const roots = TEAMS.filter((t) => t.reportsTo === null);
  const staffCount = TEAMS.filter((t) => !t.external).length;

  const tabBtn = (id: View, label: string, Icon: React.ComponentType<{ className?: string }>) => (
    <button
      onClick={() => setView(id)}
      className={`btn px-3 py-1.5 text-sm inline-flex items-center gap-1.5 ${view === id ? 'btn-primary' : 'btn-secondary'}`}
    >
      <Icon className="w-4 h-4" /> {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-extrabold text-heading">Teams: who does what</h2>
        <p className="text-sm text-muted">
          {staffCount} TiEEdu teams and the customer-side people, across {PORTALS.length} portals. Use the role id shown here when you give someone access in that portal.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabBtn('tree', 'Hierarchy', Network)}
        {tabBtn('portal', 'Portals', LayoutGrid)}
        {tabBtn('logins', 'Logins', KeyRound)}
        <label className="relative ml-auto">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a team, role, portal or person"
            className="pl-8 pr-3 py-2 border border-gray-200 rounded-xl bg-white text-sm w-72 focus:outline-none focus:ring-2 focus:ring-signal/30"
          />
        </label>
      </div>

      {view === 'tree' && (
        <div className="-ml-3">
          <Branch>{roots.map((t) => <TeamNode key={t.id} team={t} q={q} />)}</Branch>
        </div>
      )}

      {view === 'portal' && (
        <div className="grid gap-4 xl:grid-cols-2">
          {PORTALS.map((p) => <PortalTree key={p.id} portal={p} q={q} />)}
        </div>
      )}

      {view === 'logins' && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-2 text-xs">
            {(Object.keys(LOGIN_KIND_LABEL) as LoginKind[]).map((k) => (
              <span key={k} className={`rounded-full border px-2 py-0.5 font-bold ${KIND_STYLE[k]}`}>{LOGIN_KIND_LABEL[k]}</span>
            ))}
          </div>
          {GROUPS.map((g) => {
            const list = PEOPLE.filter((x) => x.group === g && has([x.name, x.count, x.note || '', ...x.logins.map((l) => `${l.portal} ${l.how}`)], q));
            if (list.length === 0) return null;
            return (
              <section key={g}>
                <h3 className="text-lg font-extrabold text-heading">{g}</h3>
                <Branch>{list.map((x) => <PersonNode key={x.id} person={x} />)}</Branch>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
