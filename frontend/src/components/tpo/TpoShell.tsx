'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { usePlacement } from '@/context/PlacementContext';
import { READINESS_NAV, READINESS_NAV_TIEEDU, TPO_FULL, tpoPathAllowed } from '@/lib/tpoModules';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  BellRing,
  BarChart3,
  LogOut,
  History,
  Megaphone,
  FileText,
  Upload,
  ShieldCheck,
  Search,
  ArrowLeft,
  Sparkles,
  Building2,
  Route,
  Siren,
  Landmark,
  BookOpenCheck,
  BadgeCheck,
  Globe,
  Newspaper,
  GraduationCap,
  Network,
  FileCheck2,
} from 'lucide-react';
import s from '@/components/pc/pc.module.css';
import { pcFont } from '@/styles/placementFonts';
import { twofaSignout } from '@/lib/placementCloudApi';

/**
 * Chrome for every /tpo/* screen: TiEEdu Placement Cloud
 * (TPO_PLACEMENT_CLOUD_PLAN.md §7–8).
 *
 *  - Left rail grouped by job (Overview, Students, Placements, Reports, Admin);
 *    on phones it becomes a scrollable strip under the top bar.
 *  - Permission-shaped: an item renders only when the active grant holds its
 *    permission. A trainer never sees an "Imports" item they cannot open.
 *  - Top bar: where you are, a global student search (Ctrl+K), sign-out.
 *  - Two-step sign-in is handled above the page (RequirePlacement → TwofaBoundary).
 */

export interface TpoNavItem {
  id: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  group: 'Overview' | 'Students' | 'Placements' | 'Reports' | 'Admin';
}

export const TPO_NAV_ITEMS: TpoNavItem[] = [
  { id: 'dashboard', href: '/tpo', label: 'Command Center', icon: LayoutDashboard, permission: 'placement.dashboard.read', group: 'Overview' },
  { id: 'programmes', href: '/tpo/programmes', label: 'Training programmes', icon: GraduationCap, permission: 'placement.students.read', group: 'Overview' },
  { id: 'students', href: '/tpo/students', label: 'Students', icon: Users, permission: 'placement.students.read', group: 'Students' },
  { id: 'skills', href: '/tpo/skills', label: 'Skills', icon: Sparkles, permission: 'placement.dashboard.read', group: 'Students' },
  { id: 'analytics', href: '/tpo/analytics', label: 'Readiness', icon: BarChart3, permission: 'placement.analytics.read', group: 'Students' },
  { id: 'risk', href: '/tpo/early-warning', label: 'Early warning', icon: Siren, permission: 'placement.dashboard.read', group: 'Students' },
  { id: 'alerts', href: '/tpo/alerts', label: 'Alerts', icon: BellRing, permission: 'placement.alerts.read', group: 'Students' },
  { id: 'companies', href: '/tpo/companies', label: 'Companies', icon: Building2, permission: 'placement.dashboard.read', group: 'Placements' },
  { id: 'driveroom', href: '/tpo/drive-room', label: 'Drive Room', icon: Route, permission: 'placement.drives.read', group: 'Placements' },
  { id: 'vault', href: '/tpo/vault', label: 'Interview Vault', icon: BookOpenCheck, permission: 'placement.interviews.read', group: 'Placements' },
  { id: 'pool', href: '/tpo/pool', label: 'Pool drives', icon: Network, permission: 'placement.drives.read', group: 'Placements' },
  { id: 'offers', href: '/tpo/offers', label: 'Offer proof', icon: BadgeCheck, permission: 'placement.offers.write', group: 'Placements' },
  { id: 'training', href: '/tpo/training', label: 'Training & vendors', icon: GraduationCap, permission: 'placement.training.read', group: 'Placements' },
  { id: 'drives', href: '/tpo/drives', label: 'Mock drives', icon: CalendarCheck, permission: 'placement.drives.read', group: 'Placements' },
  { id: 'intel', href: '/tpo/campus-intel', label: 'Campus intel', icon: History, permission: 'placement.dashboard.read', group: 'Placements' },
  { id: 'nudges', href: '/tpo/nudges', label: 'Nudges', icon: Megaphone, permission: 'placement.nudges.write', group: 'Placements' },
  { id: 'accreditation', href: '/tpo/accreditation', label: 'Accreditation', icon: Landmark, permission: 'placement.reports.read', group: 'Reports' },
  { id: 'stats', href: '/tpo/stats', label: 'Public record', icon: Globe, permission: 'placement.reports.read', group: 'Reports' },
  { id: 'brochure', href: '/tpo/brochure', label: 'Recruiter brochure', icon: Newspaper, permission: 'placement.reports.read', group: 'Reports' },
  { id: 'reports', href: '/tpo/reports', label: 'Reports', icon: FileText, permission: 'placement.reports.read', group: 'Reports' },
  { id: 'imports', href: '/tpo/imports', label: 'Imports', icon: Upload, permission: 'placement.imports.write', group: 'Admin' },
  { id: 'datarights', href: '/tpo/data-rights', label: 'Data requests', icon: FileCheck2, permission: 'placement.students.read', group: 'Admin' },
  { id: 'security', href: '/tpo/security', label: 'Security', icon: ShieldCheck, permission: 'placement.audit.read', group: 'Admin' },
  { id: 'network', href: '/tpo/network', label: 'Network Control', icon: Network, permission: '*', group: 'Admin' },
];

const GROUPS: TpoNavItem['group'][] = ['Overview', 'Students', 'Placements', 'Reports', 'Admin'];

const initials = (name?: string | null) =>
  (name || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

const CollegeBlock: React.FC = () => {
  const { me, activeCollegeId, setActiveCollegeId, hasPermission } = usePlacement();
  const colleges = me?.colleges || [];
  const active = colleges.find((c) => c.college_id === activeCollegeId);
  const canSwitch = colleges.length > 1 || hasPermission('*');
  return (
    <div className={s.college}>
      <i style={{ background: active?.theme_color || 'var(--pc-hero)' }}>{(active?.short_name || active?.name || 'All').slice(0, 2).toUpperCase()}</i>
      <div style={{ minWidth: 0, flex: 1 }}>
        {canSwitch ? (
          <>
            <label htmlFor="pc-college" className="sr-only">
              Active college
            </label>
            <select id="pc-college" value={activeCollegeId || ''} onChange={(e) => e.target.value && setActiveCollegeId(e.target.value)}>
              <option value="" disabled>
                Select college
              </option>
              {colleges.map((c) => (
                <option key={c.college_id} value={c.college_id}>
                  {c.short_name || c.name}
                </option>
              ))}
            </select>
          </>
        ) : (
          <span>{active?.name || 'All colleges'}</span>
        )}
        <small>Training &amp; placement</small>
      </div>
    </div>
  );
};

/** Super admins land here until they choose a college. */
const CollegePicker: React.FC = () => {
  const { me, setActiveCollegeId } = usePlacement();
  const colleges = me?.colleges || [];
  return (
    <div className={s.page} style={{ maxWidth: 760 }}>
      <div className={s.card} style={{ padding: 24 }}>
        <h1 style={{ fontSize: 26, marginBottom: 6 }}>Which college are you reviewing?</h1>
        <p className={s.note} style={{ marginTop: 0 }}>
          You hold platform-wide access, so every screen needs a college. Data stays scoped to the one you pick.
        </p>
        <div className={`${s.grid} ${s.g2}`} style={{ marginTop: 14 }}>
          {colleges.map((c) => (
            <button
              key={c.college_id}
              type="button"
              onClick={() => setActiveCollegeId(c.college_id)}
              className={`${s.college} ${s.collegePick}`}
              style={{ cursor: 'pointer', textAlign: 'left', font: 'inherit', margin: 0 }}
            >
              <i style={{ background: c.theme_color }}>{(c.short_name || c.name).slice(0, 2).toUpperCase()}</i>
              <div>
                <span>{c.name}</span>
                <small>{c.slug}</small>
              </div>
            </button>
          ))}
        </div>
        {colleges.length === 0 && <p className={s.note}>No colleges exist yet. Create one in the admin console.</p>}
      </div>
    </div>
  );
};

export const TpoShell: React.FC<{ children: React.ReactNode; title?: string; back?: { href: string; label: string } }> = ({
  children,
  title,
  back,
}) => {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { me, activeCollegeId, hasPermission } = usePlacement();
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  // A TiEEdu platform admin: '*' for the active college, or the college-less
  // super_admin grant (its permission list is empty until a college is picked,
  // but Network Control does not belong to any one college).
  const isPlatform = hasPermission('*') || !!me?.grants?.some((g) => !g.college_id && g.role === 'super_admin');
  const items = useMemo(
    () =>
      TPO_NAV_ITEMS.filter((i) => (TPO_FULL || (isPlatform ? READINESS_NAV_TIEEDU : READINESS_NAV).has(i.id)) && (!i.permission || hasPermission(i.permission) || (i.id === 'network' && isPlatform))).map((i) =>
        !TPO_FULL && i.id === 'dashboard' ? { ...i, label: 'Company readiness' } : i
      ),
    [hasPermission, isPlatform]
  );
  // Readiness mode: pages outside the launch scope send the user home.
  useEffect(() => {
    if (router.isReady && me && !tpoPathAllowed(router.pathname, isPlatform)) void router.replace('/tpo');
  }, [router, router.isReady, router.pathname, me, isPlatform]);
  const activeRole = me?.grants?.find((g) => g.college_id === activeCollegeId)?.role_label || me?.grants?.[0]?.role_label || '';
  const canSearch = hasPermission('placement.students.read');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = async () => {
    try {
      await twofaSignout();
    } catch {
      /* the main sign-out still ends the session */
    }
    await logout();
    router.replace('/tpo/login');
  };

  const isActive = (href: string) =>
    href === '/tpo' ? router.pathname === '/tpo' : router.pathname === href || router.pathname.startsWith(href + '/');

  const navButton = (item: TpoNavItem, wide = false) => {
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        className={s.navItem}
        aria-current={isActive(item.href) ? 'page' : undefined}
        onClick={() => router.push(item.href)}
        style={wide ? { width: '100%' } : undefined}
      >
        <Icon />
        {item.label}
      </button>
    );
  };

  return (
    <div className={`${pcFont.variable} ${s.root}`}>
      <aside className={s.rail} aria-label="Placement Cloud">
        <div className={s.brand}>
          <span>
            TiE<b>E</b>du Placement Cloud
          </span>
        </div>
        <CollegeBlock />
        <nav aria-label="Sections">
          {GROUPS.map((g) => {
            const list = items.filter((i) => i.group === g);
            if (!list.length) return null;
            return (
              <div key={g}>
                <div className={s.group}>{g}</div>
                {list.map((item) => navButton(item, true))}
              </div>
            );
          })}
        </nav>
        <div className={s.railFoot}>
          <div className={s.who}>
            <span className={s.avatar}>{initials(user?.name || user?.email)}</span>
            <div style={{ minWidth: 0 }}>
              <span>{user?.name || user?.email}</span>
              <small>{activeRole}</small>
            </div>
          </div>
          <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={handleLogout}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      <div className={s.main}>
        <header className={s.top}>
          {back && (
            <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={() => router.push(back.href)}>
              <ArrowLeft size={15} /> {back.label}
            </button>
          )}
          <div className={s.crumb}>
            <b>{title || 'Command Center'}</b>
          </div>
          <div className={s.spacer} />
          {canSearch && (
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                router.push({ pathname: '/tpo/students', query: q.trim() ? { q: q.trim() } : {} });
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                border: '1px solid var(--pc-line)',
                borderRadius: 10,
                padding: '0 10px',
                background: 'var(--pc-card)',
                minWidth: 0,
              }}
            >
              <Search size={15} style={{ color: 'var(--pc-mut)', flex: 'none' }} />
              <label htmlFor="pc-search" className="sr-only">
                Search students
              </label>
              <input
                id="pc-search"
                ref={searchRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name or roll no."
                style={{ border: 0, outline: 0, background: 'transparent', color: 'var(--pc-ink)', font: 'inherit', fontSize: 16, minHeight: 36, width: 'min(240px, 38vw)' }}
              />
              <kbd className={s.hideSm} style={{ fontSize: 11, border: '1px solid var(--pc-line)', borderRadius: 5, padding: '0 5px', color: 'var(--pc-mut)', fontFamily: 'inherit' }}>
                Ctrl K
              </kbd>
            </form>
          )}
        </header>
        <nav className={s.mobileNav} aria-label="Sections">
          {items.map((item) => navButton(item))}
        </nav>

        {!activeCollegeId && (me?.colleges?.length || 0) > 0 && !router.pathname.startsWith('/tpo/network') ? (
          <CollegePicker />
        ) : (
          <main style={{ flex: 1 }}>{children}</main>
        )}

        <footer className={s.foot}>TiEEdu Placement Cloud · data is scoped to the selected college · every student record you open is logged</footer>
      </div>
    </div>
  );
};
