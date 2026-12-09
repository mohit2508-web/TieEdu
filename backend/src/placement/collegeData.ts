import { getPool } from '../db/client';
import { withCollege } from './tenant';
import { decryptPii } from './pii';
import { invalidateCompanyFacts } from './companies';

/**
 * A college's whole Placement Cloud footprint, for the end of a contract
 * (TPO_PLACEMENT_CLOUD_PLAN.md §9; the DPA's return-and-delete clause).
 *
 * Every placement_* / pc_* table with a college_id column belongs to the
 * college; the list is read from the database, so a table added later is
 * covered without touching this file. Global tables (company DNA, pool
 * definitions) hold no student data and stay.
 */

const SAFE = /^[a-z_0-9]+$/;
const PII_COLUMNS = new Set(['mobile', 'father_mobile', 'mother_mobile', 'phone', 'alt_mobile']);

export async function collegeTables(): Promise<string[]> {
  const r = await getPool().query(
    `SELECT DISTINCT table_name FROM information_schema.columns
      WHERE column_name = 'college_id' AND table_schema = current_schema()
        AND (table_name LIKE 'placement\\_%' OR table_name LIKE 'pc\\_%')
      ORDER BY table_name`
  );
  return r.rows.map((x: any) => String(x.table_name)).filter((t: string) => SAFE.test(t));
}

export async function findCollege(slug: string): Promise<{ college_id: string; slug: string; name: string } | null> {
  const r = await getPool().query(`SELECT college_id, slug, name FROM placement_college WHERE slug = $1`, [slug]);
  return r.rows[0] || null;
}

/** Every row the college owns, table by table. Phones decrypted only when asked. */
export async function exportCollegeData(collegeId: string, opts: { decrypt?: boolean } = {}) {
  const tables = await collegeTables();
  const out: Record<string, any[]> = {};
  await withCollege(collegeId, async (q) => {
    for (const t of tables) {
      const r = await q(`SELECT * FROM ${t} WHERE college_id = $1`, [collegeId]);
      out[t] = r.rows.map((row: any) => {
        if (!opts.decrypt) return row;
        const copy = { ...row };
        for (const k of Object.keys(copy)) if (PII_COLUMNS.has(k) && typeof copy[k] === 'string') copy[k] = decryptPii(copy[k]);
        return copy;
      });
    }
  });
  const counts = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length]));
  return { exported_at: new Date().toISOString(), college_id: collegeId, phones: opts.decrypt ? 'decrypted' : 'encrypted as stored', counts, tables: out };
}

/** Deletes every row the college owns, then the college itself. Irreversible. */
export async function deleteCollegeData(collegeId: string): Promise<{ rows: number; tables: Record<string, number> }> {
  const tables = (await collegeTables()).filter((t) => t !== 'placement_college');
  // Children before parents: offers point at companies and old drives.
  const order = (t: string) => (t === 'placement_offer' ? 0 : t === 'placement_company' || t === 'placement_drive' ? 2 : 1);
  tables.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  const counts: Record<string, number> = {};
  let rows = 0;
  await withCollege(collegeId, async (q) => {
    for (const t of tables) {
      const r = await q(`DELETE FROM ${t} WHERE college_id = $1`, [collegeId]);
      counts[t] = r.rowCount || 0;
      rows += counts[t];
    }
  });
  const c = await getPool().query(`DELETE FROM placement_college WHERE college_id = $1`, [collegeId]);
  counts.placement_college = c.rowCount || 0;
  invalidateCompanyFacts(collegeId);
  return { rows: rows + counts.placement_college, tables: counts };
}
