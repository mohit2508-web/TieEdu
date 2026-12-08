import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { alertsFor, dueAlerts, type Reading } from '../src/services/opsHealth';

/**
 * npm run monitor: cron every minute on the exam server (plan §9.5).
 *
 *   EXAM_MONITOR_URL     the API, e.g. http://127.0.0.1:5100 (default)
 *   EXAM_HEALTH_TOKEN    the same token the API has
 *   EXAM_ALERT_WEBHOOK   where to POST alerts (JSON {text}; Slack/Discord/a
 *                        WhatsApp or Telegram relay). Without it alerts are only printed.
 *   EXAM_MONITOR_STATE   file remembering what was sent (default /tmp/tieedu-exam-monitor.json)
 *
 * An alert is sent once, again after 30 minutes if it is still there, and a
 * "cleared" message when it goes away. Exit code 2 when anything is critical.
 */
async function main() {
  const base = (process.env.EXAM_MONITOR_URL || 'http://127.0.0.1:5100').replace(/\/+$/, '');
  const token = process.env.EXAM_HEALTH_TOKEN || '';
  const statePath = process.env.EXAM_MONITOR_STATE || path.join(os.tmpdir(), 'tieedu-exam-monitor.json');

  let health: Reading['health'] = null;
  try {
    const r = await fetch(`${base}/v1/health/deep`, { headers: { 'x-health-token': token }, signal: AbortSignal.timeout(8000) });
    if (r.status === 200 || r.status === 503) health = await r.json();
  } catch {
    health = null;
  }
  let diskFreePct = 100;
  try {
    const st = fs.statfsSync(process.env.EXAM_MONITOR_DISK || '/');
    diskFreePct = (100 * st.bavail) / st.blocks;
  } catch {
    /* not available on this system */
  }
  // EXAM_MONITOR_HOST=off: check only the API (tests; or when the host is watched by something else).
  const host = process.env.EXAM_MONITOR_HOST !== 'off';
  const reading: Reading = {
    health,
    cpuLoad1: host ? os.loadavg()[0] : 0,
    cpus: os.cpus().length,
    memUsedPct: host ? (100 * (os.totalmem() - os.freemem())) / os.totalmem() : 0,
    diskFreePct: host ? diskFreePct : 100,
  };
  const alerts = alertsFor(reading);
  let last: Record<string, number> = {};
  try {
    last = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  } catch {
    last = {};
  }
  const { send, cleared, next } = dueAlerts(alerts, last, Date.now());
  fs.writeFileSync(statePath, JSON.stringify(next));

  const lines = [
    ...send.map((a) => `${a.level === 'critical' ? '🔴' : '🟠'} TiEEdu Exam: ${a.text}`),
    ...cleared.map((k) => `🟢 TiEEdu Exam: cleared (${k}).`),
  ];
  for (const l of lines) console.log(l);
  const hook = process.env.EXAM_ALERT_WEBHOOK;
  if (hook && lines.length) {
    await fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: lines.join('\n') }), signal: AbortSignal.timeout(8000) }).catch((e) => console.error(`alert webhook failed: ${e?.message || e}`));
  }
  if (!lines.length) console.log(`ok: ${alerts.length ? `${alerts.length} known alert(s), already sent` : 'all clear'}`);
  if (alerts.some((a) => a.level === 'critical')) process.exitCode = 2;
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
