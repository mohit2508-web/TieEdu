import type { Db } from '../db/db';
import { JudgeWorker, type CodeExecutor } from './judge';
import { autoSubmitDue, contentForAttempt, finalizeScore } from '../services/attempts';
import { lapseTerminations } from '../services/control';
import { integrityDue, purgeMedia } from '../services/integrity';
import type { MediaStore } from '../media/storage';
import { flushOutbox } from '../services/bridge';
import type { BridgeConfig } from '../config';
import { purgeErasedMedia, retentionSweep } from '../services/privacy';

/**
 * Wires the runner's background work: the judge queue, scoring after a
 * submit or a finished grading run, and auto-submit when time is up.
 */
export interface RunnerEngine {
  worker: JudgeWorker;
  onSubmitted: (attemptId: string) => Promise<void>;
  autoSubmit: (now: Date) => Promise<number>;
  flushBridge: (now: Date) => Promise<{ sent: number; failed: number }>;
  /** E4c: rate closed sittings; delete pictures past their retention date. */
  housekeeping: (now: Date) => Promise<{ rated: number; deleted: number; erased: number; swept: boolean }>;
  /** E9b: when the auto-submit loop last finished (the monitor's heartbeat). */
  lastTickAt(): Date | null;
  start(): void;
  stop(): void;
}

export function createRunnerEngine(db: Db, dataKey: Buffer, executor: CodeExecutor, concurrency = 2, bridge: BridgeConfig | null = null, media: MediaStore | null = null): RunnerEngine {
  const score = (attemptId: string) => finalizeScore(db, attemptId, dataKey);
  const worker = new JudgeWorker(db, executor, (q, attemptId, itemId) => contentForAttempt(q, attemptId, itemId, dataKey), score, concurrency);
  let timer: NodeJS.Timeout | null = null;
  let bridgeTimer: NodeJS.Timeout | null = null;
  let houseTimer: NodeJS.Timeout | null = null;
  let lastTick: Date | null = null;
  let lastSweep: Date | null = null;
  const engine: RunnerEngine = {
    lastTickAt: () => lastTick,
    worker,
    onSubmitted: score,
    // Termination holds nobody decided in time are released first (E4b), then time-ups are submitted.
    autoSubmit: async (now) => {
      await lapseTerminations(db, now);
      return autoSubmitDue(db, now, score);
    },
    flushBridge: (now) => flushOutbox(db, bridge, now),
    housekeeping: async (now) => {
      const rated = await integrityDue(db, dataKey, now);
      const deleted = await purgeMedia(db, media, now);
      // E9c: pictures of deleted accounts go at once; the retention schedule runs once a day.
      const erased = await purgeErasedMedia(db, media, now);
      let swept = false;
      if (!lastSweep || now.getTime() - lastSweep.getTime() >= 24 * 3600_000) {
        lastSweep = now;
        const r = await retentionSweep(db, media, now);
        swept = true;
        if (r.attemptsStripped || r.accountsAnonymised) console.log(`[exam-api] retention: ${JSON.stringify(r)}`);
      }
      return { rated, deleted, erased, swept };
    },
    start() {
      worker.start(500);
      if (!timer) {
        timer = setInterval(
          () =>
            void engine.autoSubmit(new Date()).then(
              () => (lastTick = new Date()),
              (e) => console.error('[exam-api] auto-submit failed:', e?.message || e)
            ),
          5_000
        );
        timer.unref();
      }
      if (!houseTimer) {
        houseTimer = setInterval(() => void engine.housekeeping(new Date()).catch((e) => console.error('[exam-api] housekeeping failed:', e?.message || e)), 60_000);
        houseTimer.unref();
      }
      if (bridge && !bridgeTimer) {
        bridgeTimer = setInterval(() => void engine.flushBridge(new Date()).catch((e) => console.error('[exam-api] bridge outbox failed:', e?.message || e)), 10_000);
        bridgeTimer.unref();
      }
    },
    stop() {
      worker.stop();
      if (timer) clearInterval(timer);
      if (bridgeTimer) clearInterval(bridgeTimer);
      if (houseTimer) clearInterval(houseTimer);
      houseTimer = null;
      timer = null;
      bridgeTimer = null;
    },
  };
  return engine;
}
