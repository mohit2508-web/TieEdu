import { getPool } from '../db/client';

/**
 * Runs `fn` inside one transaction whose `app.college_id` is set, so the
 * row-level-security policies on Placement Cloud tables (db/placementCloudMigrate.ts)
 * only ever show this college's rows. `set_config(..., true)` is LOCAL: the
 * value dies with the transaction and can never leak into the next request
 * that borrows the same pooled connection.
 *
 * Pass '*' only for the platform super admin's cross-college reports.
 */
export type TenantQuery = (text: string, params?: any[]) => Promise<{ rows: any[]; rowCount?: number | null }>;

export class TenantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantError';
  }
}

export async function withCollege<T>(collegeId: string, fn: (q: TenantQuery) => Promise<T>): Promise<T> {
  if (typeof collegeId !== 'string' || !collegeId.trim()) {
    throw new TenantError('withCollege needs a college id');
  }
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.college_id', $1, true)`, [collegeId]);
    const out = await fn((text, params) => client.query(text, params) as any);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* the original error matters more */
    }
    throw err;
  } finally {
    client.release();
  }
}
