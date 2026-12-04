import type { Db } from '../db/db';
import { JudgeWorker, type CodeExecutor } from './judge';
import { autoSubmitDue, contentForAttempt, finalizeScore } from '../services/attempts';

/**
 * Wires the runner's background work: the judge queue, scoring after a
 * submit or a finished grading run, and auto-submit when time is up.
 */
export interface RunnerEngine {
  worker: JudgeWorker;
  onSubmitted: (attemptId: string) => Promise<void>;
  autoSubmit: (now: Date) => Promise<number>;
  start(): void;
  stop(): void;
}

export function createRunnerEngine(db: Db, dataKey: Buffer, executor: CodeExecutor, concurrency = 2): RunnerEngine {
  const score = (attemptId: string) => finalizeScore(db, attemptId, dataKey);
  const worker = new JudgeWorker(db, executor, (q, attemptId, itemId) => contentForAttempt(q, attemptId, itemId, dataKey), score, concurrency);
  let timer: NodeJS.Timeout | null = null;
  const engine: RunnerEngine = {
    worker,
    onSubmitted: score,
    autoSubmit: (now) => autoSubmitDue(db, now, score),
    start() {
      worker.start(500);
      if (!timer) {
        timer = setInterval(() => void engine.autoSubmit(new Date()).catch((e) => console.error('[exam-api] auto-submit failed:', e?.message || e)), 5_000);
        timer.unref();
      }
    },
    stop() {
      worker.stop();
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
  return engine;
}
