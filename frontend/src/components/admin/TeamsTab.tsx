import React, { useMemo, useState } from 'react';
import { Network, LayoutGrid, Search } from 'lucide-react';
import { PORTALS, TEAMS, portalName, type PortalId, type Team } from '@/lib/teamMap';

/**
 * Teams: who does what across every TiEEdu portal (read-only reference).
 * Data lives in lib/teamMap.ts, next to the role ids each portal really uses.
 */

type View = 'tree' | 'portal';

const matches = (t: Team, q: string) => {
  if (!q) return true;
  const hay = [t.name, t.summary, ...t.duties, ...t.adminTabs, ...t.roles.map((r) => `${r.id} ${r.label}`)].join(' ').toLowerCase();
  return hay.includes(q);
};

const RoleChip: React.FC<{ portal: PortalId; id: string; label: string; showPortal?: boolean }> = ({ portal, id, label, showPortal }) => (
  <span className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-0.5 text-xs">
    {showPortal && <span className="font-semibold text-muted">{portalName(portal)} ·</span>}
    <span className="text-heading">{label}</span>
    <code className="text-[10px] text-muted">{id}</code>
  </span>
);

const TeamCard: React.FC<{ team: Team; depth: number; portal?: PortalId }> = ({ team, depth, portal }) => {
  const roles = portal ? team.roles.filter((r) => r.portal === portal) : team.roles;
  return (
    <div className="vault-card p-4" style={{ marginLeft: depth * 24 }}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-extrabold text-heading">{team.name}</h3>
        {team.external && (
          <span className="rounded-full bg-signal-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">Customer side</span>
        )}
        {team.reportsTo && depth === 0 && (
          <span className="text-xs text-muted">reports to {TEAMS.find((t) => t.id === team.reportsTo)?.name}</span>
        )}
      </div>
      <p className="mt-1 text-sm text-muted">{team.summary}</p>
      <ul className="mt-2 list-disc pl-5 text-sm space-y-0.5">
        {team.duties.map((d) => <li key={d}>{d}</li>)}
      </ul>
      {roles.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted mb-1">Roles to grant</p>
          <div className="flex flex-wrap gap-1.5">
            {roles.map((r) => <RoleChip key={`${r.portal}-${r.id}`} {...r} showPortal={!portal} />)}
          </div>
        </div>
      )}
      {!portal && team.adminTabs.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted mb-1">Works in these admin tabs</p>
          <p className="text-xs">{team.adminTabs.join(' · ')}</p>
        </div>
      )}
    </div>
  );
};

export const TeamsTab: React.FC = () => {
  const [view, setView] = useState<View>('tree');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  // Depth-first walk of reportsTo so the tree reads top-down.
  const tree = useMemo(() => {
    const out: { team: Team; depth: number }[] = [];
    const walk = (parent: string | null, depth: number) => {
      TEAMS.filter((t) => t.reportsTo === parent).forEach((t) => {
        out.push({ team: t, depth });
        walk(t.id, depth + 1);
      });
    };
    walk(null, 0);
    return out;
  }, []);

  const staffCount = TEAMS.filter((t) => !t.external).length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-extrabold text-heading">Teams: who does what</h2>
        <p className="text-sm text-muted">
          {staffCount} TiEEdu teams and the customer-side people, across {PORTALS.length} portals. Use the role id shown here when you give someone access in that portal.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setView('tree')}
          className={`btn px-3 py-1.5 text-sm inline-flex items-center gap-1.5 ${view === 'tree' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <Network className="w-4 h-4" /> Hierarchy
        </button>
        <button
          onClick={() => setView('portal')}
          className={`btn px-3 py-1.5 text-sm inline-flex items-center gap-1.5 ${view === 'portal' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <LayoutGrid className="w-4 h-4" /> By portal
        </button>
        <label className="relative ml-auto">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a team, role or task"
            className="pl-8 pr-3 py-2 border border-gray-200 rounded-xl bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-signal/30"
          />
        </label>
      </div>

      {view === 'tree' && (
        <div className="flex flex-col gap-3">
          {tree.filter(({ team }) => matches(team, q)).map(({ team, depth }) => (
            <TeamCard key={team.id} team={team} depth={q ? 0 : depth} />
          ))}
        </div>
      )}

      {view === 'portal' && (
        <div className="flex flex-col gap-6">
          {PORTALS.map((p) => {
            const teams = TEAMS.filter((t) => t.roles.some((r) => r.portal === p.id) && matches(t, q));
            if (teams.length === 0) return null;
            return (
              <section key={p.id} className="flex flex-col gap-3">
                <div>
                  <h3 className="text-lg font-extrabold text-heading">
                    {p.name} <span className="text-sm font-semibold text-muted">· {p.where}</span>
                  </h3>
                  <p className="text-sm text-muted">{p.what}</p>
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {teams.map((t) => <TeamCard key={t.id} team={t} depth={0} portal={p.id} />)}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
