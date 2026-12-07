import React, { useEffect, useState, useCallback } from 'react';
import {
  fetchAdminUsersApi, setUserDisabledApi, grantUnlockApi, revokeUnlockApi, fetchUnlocksApi, AdminUserRow,
  AdminUserFilters, CollegeFacet, downloadAdminUsersCsvApi, addAdminUsersToEmailListApi,
} from '@/lib/api';
import { Company } from '@/types';
import { Ban, Building2, Download, KeyRound, Mail, RefreshCw, Search, ShieldCheck, Unlock, UserPlus, X } from 'lucide-react';

const NO_COLLEGE = '__none__';
const EMPTY_FILTERS: AdminUserFilters = { q: '', colleges: [], grad_year: '', branch: '', paid: '', joined_from: '', joined_to: '' };

const fmtInr = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

export const UsersTab: React.FC<{ companies: Company[] }> = ({ companies }) => {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [meta, setMeta] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<AdminUserFilters>(EMPTY_FILTERS);
  const [facets, setFacets] = useState<{ colleges: CollegeFacet[]; grad_years: number[]; branches: string[] }>({ colleges: [], grad_years: [], branches: [] });
  const [showColleges, setShowColleges] = useState(false);
  const [collegeSearch, setCollegeSearch] = useState('');
  const [listTag, setListTag] = useState('');
  const [listResult, setListResult] = useState<string | null>(null);
  const [modalUser, setModalUser] = useState<AdminUserRow | null>(null);
  const [unlockedFor, setUnlockedFor] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (f: AdminUserFilters) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminUsersApi(f);
      setUsers(data.users || []);
      setMeta(data.meta || null);
      if (data.facets) setFacets(data.facets);
    } catch (e: any) {
      setError(e?.message || 'Accounts could not be loaded');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(filters); }, [load, filters]);

  const setFilter = (patch: Partial<AdminUserFilters>) => {
    setListResult(null);
    setFilters((prev) => ({ ...prev, ...patch }));
  };
  const filtersActive = Object.entries(filters).some(([, v]) => (Array.isArray(v) ? v.length > 0 : !!v));
  const selectedCollege = filters.colleges?.length === 1 ? facets.colleges.find((c) => c.key === filters.colleges![0]) : undefined;
  const studentCount = users.filter((u) => u.role !== 'admin').length;

  const downloadCsv = async (f: AdminUserFilters) => {
    setBusy(true);
    setNotice(null);
    try {
      await downloadAdminUsersCsvApi(f);
    } catch (e: any) {
      setNotice(e?.message || 'Download failed');
    } finally {
      setBusy(false);
    }
  };

  const addToEmailList = async () => {
    const scope = selectedCollege ? selectedCollege.name : `${studentCount} filtered students`;
    if (!window.confirm(`Add ${scope} to the email list? Students who said no to email are left out.`)) return;
    setBusy(true);
    setNotice(null);
    setListResult(null);
    try {
      const r = await addAdminUsersToEmailListApi(filters, listTag.trim() || undefined);
      const skipped = [
        r.skipped_opted_out ? `${r.skipped_opted_out} said no to email` : '',
        r.skipped_blocked ? `${r.skipped_blocked} unsubscribed/bounced` : '',
        r.skipped_converted ? `${r.skipped_converted} paid (general campaigns skip them)` : '',
      ].filter(Boolean).join(', ');
      const collegeTags = r.tags.filter((t) => t.startsWith('college:'));
      setListResult(
        `${r.added} added, ${r.tagged} tagged, ${r.already} already there${skipped ? ` · skipped: ${skipped}` : ''}. ` +
        `Next: Email tab → New campaign → Tag ${collegeTags.length === 1 ? `"${collegeTags[0]}"` : '"college:…"'}` +
        `${listTag.trim() ? ` or "${r.tags.find((t) => !t.startsWith('college:') && t !== 'student')}"` : ''}.`
      );
    } catch (e: any) {
      setNotice(e?.message || 'Could not add to the email list');
    } finally {
      setBusy(false);
    }
  };

  const toggleDisabled = async (u: AdminUserRow) => {
    setBusy(true);
    setNotice(null);
    try {
      await setUserDisabledApi(u.id, !u.disabled);
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, disabled: !u.disabled } : x)));
      setNotice(`${u.name} is now ${u.disabled ? 'enabled' : 'disabled'}`);
    } catch (e: any) {
      setNotice(e?.message || 'Status change failed');
    } finally {
      setBusy(false);
    }
  };

  const openModal = async (u: AdminUserRow) => {
    setModalUser(u);
    setUnlockedFor([]);
    try {
      const data = await fetchUnlocksApi(u.id);
      setUnlockedFor(data.unlocked_company_ids || []);
    } catch { setUnlockedFor([]); }
  };

  const grant = async (companyId: string) => {
    if (!modalUser) return;
    setBusy(true);
    setNotice(null);
    try {
      await grantUnlockApi(companyId);
      setUnlockedFor((prev) => [...prev, companyId]);
      setNotice(`${companies.find((c) => c.id === companyId)?.name} unlocked for ${modalUser.name}`);
    } catch (e: any) {
      setNotice(e?.message || 'Grant failed');
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (companyId: string) => {
    if (!modalUser) return;
    setBusy(true);
    setNotice(null);
    try {
      await revokeUnlockApi(modalUser.id, companyId);
      setUnlockedFor((prev) => prev.filter((id) => id !== companyId));
      setNotice(`Unlock revoked (${companies.find((c) => c.id === companyId)?.name})`);
    } catch (e: any) {
      setNotice(e?.message || 'Revoke failed');
    } finally {
      setBusy(false);
    }
  };

  const notUnlocked = companies.filter((c) => !unlockedFor.includes(c.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="eyebrow">#03 — Users</p>
          <h2 className="text-xl font-extrabold text-heading mt-1">Accounts & access control</h2>
          {meta && (
            <p className="text-xs text-gray-500 mt-1">
              {meta.total}{filtersActive ? ` of ${meta.all_total}` : ''} accounts · {meta.active} active · {meta.disabled} disabled · {meta.email_opt_in} email opt-in · {meta.whatsapp} with WhatsApp
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && setFilter({ q: q.trim() })}
              placeholder="Search name or email…"
              className="pl-9 pr-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30 w-56"
            />
          </div>
          <button onClick={() => (q.trim() === filters.q ? load(filters) : setFilter({ q: q.trim() }))} className="px-3 py-2 bg-signal hover:bg-signal text-on-primary rounded-xl text-xs font-bold flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-3xl p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500 min-w-[220px] flex-1">
            College
            <select
              value={filters.colleges?.[0] || ''}
              onChange={(e) => setFilter({ colleges: e.target.value ? [e.target.value] : [] })}
              className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30"
            >
              <option value="">All colleges ({facets.colleges.length})</option>
              {facets.colleges.map((c) => (
                <option key={c.key} value={c.key}>{c.name} — {c.count}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
            Batch
            <select value={filters.grad_year || ''} onChange={(e) => setFilter({ grad_year: e.target.value })} className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30">
              <option value="">All</option>
              {facets.grad_years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
              <option value="none">Not set</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
            Branch
            <select value={filters.branch || ''} onChange={(e) => setFilter({ branch: e.target.value })} className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30">
              <option value="">All</option>
              {facets.branches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
            Paid
            <select value={filters.paid || ''} onChange={(e) => setFilter({ paid: e.target.value as AdminUserFilters['paid'] })} className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30">
              <option value="">All</option>
              <option value="yes">Paid</option>
              <option value="no">Not paid</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
            Joined from
            <input type="date" value={filters.joined_from || ''} onChange={(e) => setFilter({ joined_from: e.target.value })} className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
            to
            <input type="date" value={filters.joined_to || ''} onChange={(e) => setFilter({ joined_to: e.target.value })} className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30" />
          </label>
          {filtersActive && (
            <button onClick={() => { setQ(''); setFilter(EMPTY_FILTERS); }} className="px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 hover:bg-app-warm flex items-center gap-1">
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line">
          <button
            onClick={() => downloadCsv(filters)}
            disabled={busy || loading || studentCount === 0}
            className="px-3 py-2 bg-brand-ink text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> Download CSV ({studentCount} students)
          </button>
          <input
            value={listTag}
            onChange={(e) => setListTag(e.target.value)}
            placeholder="Extra tag (optional, e.g. diwali-offer)"
            className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30 w-60"
          />
          <button
            onClick={addToEmailList}
            disabled={busy || loading || studentCount === 0}
            className="px-3 py-2 bg-signal text-on-primary rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            title="Adds these students to the email list, tagged by college, so an Email campaign can target them"
          >
            <Mail className="w-3.5 h-3.5" /> Add to email list
          </button>
          <button
            onClick={() => setShowColleges((v) => !v)}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 hover:bg-app-warm flex items-center gap-1.5 ml-auto"
          >
            <Building2 className="w-3.5 h-3.5" /> {showColleges ? 'Hide' : 'Students by college'}
          </button>
        </div>
        {listResult && (
          <p className="text-xs font-semibold text-link bg-signal-soft border border-signal/30 rounded-2xl px-4 py-3">{listResult}</p>
        )}
      </div>

      {showColleges && (
        <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-line">
            <p className="text-sm font-extrabold text-heading">Students by college ({facets.colleges.length})</p>
            <input
              value={collegeSearch}
              onChange={(e) => setCollegeSearch(e.target.value)}
              placeholder="Find a college…"
              className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-signal/30 w-56"
            />
          </div>
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-app-warm text-gray-500 uppercase font-mono text-xs">
                  <th className="text-left px-4 py-2">College</th>
                  <th className="text-right px-4 py-2">Students</th>
                  <th className="text-right px-4 py-2">Paid</th>
                  <th className="text-right px-4 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {facets.colleges
                  .filter((c) => !collegeSearch.trim() || c.name.toLowerCase().includes(collegeSearch.trim().toLowerCase()))
                  .map((c) => (
                    <tr key={c.key} className={`hover:bg-app-warm ${filters.colleges?.[0] === c.key ? 'bg-signal-soft' : ''}`}>
                      <td className={`px-4 py-2 font-semibold ${c.key === NO_COLLEGE ? 'italic text-gray-400' : 'text-ink-soft'}`}>{c.name}</td>
                      <td className="px-4 py-2 text-right font-mono">{c.count}</td>
                      <td className="px-4 py-2 text-right font-mono">{c.paid}</td>
                      <td className="px-4 py-2">
                        <div className="flex justify-end gap-1.5">
                          <button onClick={() => setFilter({ colleges: [c.key] })} className="px-2.5 py-1 rounded-lg text-xs font-bold border border-gray-200 hover:bg-white">Filter</button>
                          <button
                            onClick={() => downloadCsv({ colleges: [c.key] })}
                            disabled={busy}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-brand-ink text-white flex items-center gap-1 disabled:opacity-50"
                          >
                            <Download className="w-3 h-3" /> CSV
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {notice && (
        <div className="px-4 py-3 rounded-2xl bg-signal-soft text-link text-xs font-semibold border border-signal/30">{notice}</div>
      )}

      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-14 text-center text-sm text-gray-400 italic">Loading accounts…</div>
        ) : error ? (
          <div className="p-14 text-center">
            <p className="text-sm font-semibold text-red-600">{error}</p>
            <p className="text-xs text-gray-400 mt-1">Check the backend (GET /api/admin/users).</p>
          </div>
        ) : users.length === 0 ? (
          <div className="p-14 text-center">
            <UserPlus className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">{filtersActive ? 'No accounts match these filters.' : 'No accounts found yet.'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-app-warm text-gray-500 uppercase font-mono text-xs">
                  <th className="text-left px-4 py-3">User</th>
                  <th className="text-left px-4 py-3">Role</th>
                  <th className="text-left px-4 py-3">XP / Streak</th>
                  <th className="text-center px-4 py-3">Orders (paid)</th>
                  <th className="text-right px-4 py-3">Revenue</th>
                  <th className="text-center px-4 py-3">Unlocks</th>
                  <th className="text-center px-4 py-3">Reports</th>
                  <th className="text-left px-4 py-3">Joined</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => (
                  <tr key={u.id} className={`hover:bg-app-warm ${u.disabled ? 'opacity-60' : ''}`}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink-soft flex items-center gap-2">
                        {u.name}
                        {u.badge && <span className="text-xs font-mono bg-warning-soft text-amber-deep px-1.5 py-0.5 rounded-full">{u.badge}</span>}
                      </p>
                      <p className="text-xs text-gray-400">{u.email}{u.college ? ` · ${u.college}` : ''}</p>
                      {(u.grad_year || u.branch || !u.email_opt_in) && (
                        <p className="text-xs text-gray-400">
                          {[u.grad_year ? `Batch ${u.grad_year}` : '', u.branch || '', u.role !== 'admin' && !u.email_opt_in ? 'no email' : ''].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-bold uppercase ${u.role === 'admin' ? 'bg-brand-ink text-white' : 'bg-signal-soft text-link'}`}>{u.role}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-600">{u.xp} XP · {u.streak}🔥</td>
                    <td className="px-4 py-3 text-center font-semibold">{u.orders_count}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-heading">{fmtInr(u.revenue_inr)}</td>
                    <td className="px-4 py-3 text-center">{u.unlocks_count}</td>
                    <td className="px-4 py-3 text-center">{u.reports_count}</td>
                    <td className="px-4 py-3 text-xs text-gray-400">{new Date(u.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {u.role !== 'admin' && (
                          <button
                            onClick={() => openModal(u)}
                            disabled={busy}
                            className="px-2.5 py-1.5 bg-signal hover:bg-signal text-on-primary rounded-lg text-xs font-bold flex items-center gap-1"
                            title="Grant / revoke vault unlock"
                          >
                            <KeyRound className="w-3 h-3" /> Access
                          </button>
                        )}
                        {u.role !== 'admin' && (
                          <button
                            onClick={() => toggleDisabled(u)}
                            disabled={busy}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 border ${u.disabled ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'}`}
                          >
                            {u.disabled ? <ShieldCheck className="w-3 h-3" /> : <Ban className="w-3 h-3" />} {u.disabled ? 'Enable' : 'Disable'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalUser && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50" onClick={() => setModalUser(null)}>
          <div className="bg-white rounded-3xl shadow-float w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-heading">Vault access — {modalUser.name}</h3>
                <p className="text-xs text-gray-500">{modalUser.email}</p>
              </div>
              <button onClick={() => setModalUser(null)} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400"><X className="w-5 h-5" /></button>
            </div>

            <div className="px-6 py-4 border-t border-line">
              <p className="text-xs font-bold font-mono text-gray-400 uppercase tracking-wider mb-2">Unlocked ({unlockedFor.length})</p>
              <div className="flex flex-wrap gap-2 min-h-[32px]">
                {unlockedFor.length === 0 && <span className="text-xs text-gray-400 italic">No unlocked vaults yet</span>}
                {unlockedFor.map((cid) => {
                  const c = companies.find((x) => x.id === cid);
                  return (
                    <span key={cid} className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-signal-soft text-link text-xs font-bold border border-signal/30">
                      {c?.name || cid}
                      <button onClick={() => revoke(cid)} disabled={busy} className="p-0.5 rounded-full hover:bg-red-100 text-red-500" title="Revoke"><X className="w-3 h-3" /></button>
                    </span>
                  );
                })}
              </div>

              <p className="text-xs font-bold font-mono text-gray-400 uppercase tracking-wider mt-5 mb-2">Grant new unlock</p>
              <div className="flex items-center gap-2">
                <select
                  value=""
                  onChange={(e) => e.target.value && grant(e.target.value)}
                  disabled={busy || notUnlocked.length === 0}
                  className="flex-1 p-2.5 border border-gray-200 rounded-xl bg-app-warm text-sm focus:outline-none focus:ring-2 focus:ring-signal/30"
                >
                  <option value="" disabled>Select vault…</option>
                  {notUnlocked.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <span className="text-xs text-gray-400 flex items-center gap-1"><Unlock className="w-3.5 h-3.5 text-amber-deep" /> admin grant</span>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-line flex items-center justify-between">
              <p className="text-xs text-gray-400 font-mono">unlock grant/revoke → /api/unlocks (admin)</p>
              <button onClick={() => setModalUser(null)} className="btn btn-primary px-4 py-2 text-xs">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};