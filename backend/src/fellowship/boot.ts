import { runFellowshipMigrations } from '../db/fellowshipMigrate';
import { bootstrapHqOwner } from './access';
import { startHqSweep } from './store';
import { startCodingQueue } from './testStore';
import { startDeliveryAlerts } from './deliveryStore';
import { lapseExtensions } from './certifyStore';
import { alertStaleEmployers } from './demandStore';
import { runSalesSweep } from './salesStore';
import { runFinanceSweep } from './financeStore';
import { runSupportSweep } from './supportStore';
// Registers the bulk-send approval effect.
import './campaignStore';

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
      // Phase 6: lapse extension rounds, nudge owners of stale employers.
      const t = setInterval(() => {
        void lapseExtensions().catch(() => undefined);
        void alertStaleEmployers().catch(() => undefined);
        void runSalesSweep().catch(() => undefined);
        void runFinanceSweep().catch(() => undefined);
      }, 60 * 60_000);
      t.unref?.();
      // Support response times can be 4 hours, so check them every 15 minutes.
      const ts = setInterval(() => void runSupportSweep().catch(() => undefined), 15 * 60_000);
      ts.unref?.();
    }
    return true;
  } catch (err: any) {
    console.log(`💡 [HQ] Boot tasks failed after migrations: ${err?.message}`);
    return false;
  }
}
