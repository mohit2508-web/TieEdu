import { runFellowshipMigrations } from '../db/fellowshipMigrate';
import { bootstrapHqOwner } from './access';
import { startHqSweep } from './store';
import { startCodingQueue } from './testStore';
import { startDeliveryAlerts } from './deliveryStore';

/**
 * Fellowship HQ boot: schema, owner grant, escalation sweep.
 * PostgreSQL-only, like placement: when the database is missing, HQ answers
 * 503 and the rest of the server is unaffected.
 */
export async function runHqBoot(): Promise<boolean> {
  const ok = await runFellowshipMigrations();
  if (!ok) return false;
  try {
    await bootstrapHqOwner();
    if (process.env.HQ_SWEEP !== '0') {
      startHqSweep();
      startCodingQueue();
      startDeliveryAlerts();
    }
    return true;
  } catch (err: any) {
    console.log(`💡 [HQ] Boot tasks failed after migrations: ${err?.message}`);
    return false;
  }
}
