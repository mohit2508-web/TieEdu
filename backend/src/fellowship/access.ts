import { getPool } from '../db/client';
import { loadDb, User } from '../data/db';
import { expandHqGrant, HqRole, HqTrack, HQ_WILDCARD } from './permissions';

/**
 * Fellowship HQ — grant loading and request authority (plan §2).
 *
 * Same contract as placement/access.ts: a session is the coarse gate, a
 * visible, revocable `fellow_access` row is the fine one, and permissions are
 * resolved per request from the table (10-second cache, cleared by every
 * writer) so a revoked grant takes effect at once, not at token expiry.
 *
 * Unlike placement, one person may hold several HQ roles at once (a College
 * Advisor who also mentors a pod). Their authority is the UNION of grants:
 * permissions are merged, and the college scope is every college any grant
 * covers (null when any grant is national).
 */

export interface HqGrant {
  access_id: string;
  user_id: string;
  email: string;
  name: string;
  role: HqRole;
  college_ids: string[] | null;
  track: HqTrack | null;
  permissions: string[];
  status: 'active' | 'disabled';
  expires_at: string | null;
}

export interface HqAuthority {
  userId: string;
  email: string;
  grants: HqGrant[];
  roles: HqRole[];
  permissions: Set<string>;
  /** null = every college. */
  collegeScope: string[] | null;
  tracks: HqTrack[] | null;
}

const CACHE_TTL_MS = 10_000;
const cache = new Map<string, { at: number; grants: HqGrant[] }>();

export function invalidateHqCache(userId?: string): void {
  if (userId) cache.delete(userId);
  else cache.clear();
}

const parseJson = <T>(v: unknown, fallback: T): T => {
  if (v === null || v === undefined) return fallback;
  if (typeof v !== 'string') return v as T;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
};

export const rowToGrant = (r: any): HqGrant => ({
  access_id: r.access_id,
  user_id: r.user_id,
  email: r.email,
  name: r.name || '',
  role: r.hq_role,
  college_ids: r.college_ids === null || r.college_ids === undefined ? null : parseJson<string[]>(r.college_ids, []),
  track: r.track ?? null,
  permissions: parseJson<string[]>(r.permissions, []),
  status: r.status,
  expires_at: r.expires_at ? new Date(r.expires_at).toISOString() : null,
});

export async function loadHqGrants(userId: string): Promise<HqGrant[]> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.grants;
  const res = await getPool().query(
    `SELECT * FROM fellow_access
      WHERE user_id = $1 AND status = 'active' AND (expires_at IS NULL OR expires_at > NOW())
      ORDER BY created_at ASC`,
    [userId]
  );
  const grants = (res.rows || []).map(rowToGrant);
  cache.set(userId, { at: Date.now(), grants });
  return grants;
}

/** Pure: merges grants into one authority. Exported for tests. */
export function buildHqAuthority(userId: string, email: string, grants: HqGrant[]): HqAuthority {
  const permissions = new Set<string>();
  for (const g of grants) for (const p of expandHqGrant({ role: g.role, permissions: g.permissions })) permissions.add(p);

  const national = grants.some((g) => g.college_ids === null) || permissions.has(HQ_WILDCARD);
  const collegeScope = national ? null : [...new Set(grants.flatMap((g) => g.college_ids || []))];

  const anyTrackless = grants.some((g) => g.track === null);
  const tracks = anyTrackless ? null : [...new Set(grants.map((g) => g.track as HqTrack))];

  return {
    userId,
    email,
    grants,
    roles: [...new Set(grants.map((g) => g.role))],
    permissions,
    collegeScope,
    tracks,
  };
}

/** The JSON-ledger account for an email, or null. Accounts are never created from HQ. */
export function findUserByEmail(email: string): User | null {
  const needle = String(email || '').trim().toLowerCase();
  if (!needle) return null;
  const db = loadDb();
  return (db.users || []).find((u: User) => String(u.email || '').toLowerCase() === needle && !u.disabled) || null;
}

export function findUserById(id: string): User | null {
  const db = loadDb();
  return (db.users || []).find((u: User) => u.id === id) || null;
}

export interface HqAuditEntry {
  actor_id: string;
  actor_email: string;
  action: string;
  object_type: string;
  object_id: string;
  college_id?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
}

/**
 * Writes an audit row. Throws on failure: an HQ write whose audit row could
 * not be stored should fail loudly rather than leave an unexplained change.
 * Callers write the audit row in the same transaction client when they have one.
 */
export async function writeHqAudit(entry: HqAuditEntry, client: { query: (q: string, p?: any[]) => Promise<any> } = getPool()): Promise<void> {
  await client.query(
    `INSERT INTO fellow_audit (actor_id, actor_email, action, object_type, object_id, college_id, before, after, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      entry.actor_id,
      entry.actor_email,
      entry.action,
      entry.object_type,
      entry.object_id,
      entry.college_id ?? null,
      entry.before === undefined ? null : JSON.stringify(entry.before),
      entry.after === undefined ? null : JSON.stringify(entry.after),
      entry.reason ?? null,
    ]
  );
}

/**
 * Gives the platform admin account an `hq_owner` grant at boot, the same way
 * placement bootstraps its super admin, so the owner can open HQ and staff it.
 */
export async function bootstrapHqOwner(): Promise<void> {
  const db = loadDb();
  const admin = (db.users || []).find((u: User) => u.role === 'admin' && !u.disabled);
  if (!admin) return;
  const existing = await getPool().query(
    `SELECT access_id, status FROM fellow_access WHERE user_id = $1 AND hq_role = 'hq_owner'`,
    [admin.id]
  );
  if (existing.rows?.length) {
    if (existing.rows[0].status !== 'active') {
      await getPool().query(`UPDATE fellow_access SET status = 'active', updated_at = NOW() WHERE access_id = $1`, [existing.rows[0].access_id]);
      invalidateHqCache(admin.id);
    }
    return;
  }
  await getPool().query(
    `INSERT INTO fellow_access (user_id, email, name, hq_role, college_ids, status, granted_by)
     VALUES ($1, $2, $3, 'hq_owner', NULL, 'active', 'system')`,
    [admin.id, admin.email, admin.name || 'Platform admin']
  );
  await writeHqAudit({
    actor_id: 'system',
    actor_email: 'system',
    action: 'grant.bootstrap',
    object_type: 'access',
    object_id: admin.id,
    after: { role: 'hq_owner' },
  });
  invalidateHqCache(admin.id);
  console.log(`🔑 [HQ] Bootstrapped hq_owner grant for ${admin.email}.`);
}
