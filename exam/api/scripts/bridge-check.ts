import crypto from 'node:crypto';
import { loadConfig } from '../src/config';
import { signedHeaders } from '../src/bridge/tieedu';

/**
 * npm run bridge:check: is the link with tieedu.in working? Sends two signed requests
 * that change nothing on tieedu.in:
 *   - introspect with a random token: "invalid_token" means the introspect secret matches;
 *   - ack with no event id: "missing_event_id" means the webhook secret matches.
 * "invalid_signature" or "unknown_provider" means the two sides do not have the same settings.
 * Exit code 1 when anything is wrong.
 */
type Probe = { name: string; path: string; secret: string; body: Record<string, unknown>; okError: string };

(async () => {
  const c = loadConfig();
  const b = c.bridge;
  if (!b) {
    console.log('❌ Not configured: EXAM_TIEEDU_BRIDGE_URL is not set in exam/api/.env (run exam/ops/link-tieedu.sh).');
    process.exit(1);
  }
  let bad = 0;
  try {
    const r = await fetch(`${b.baseUrl}/health`, { signal: AbortSignal.timeout(10_000) });
    const j = (await r.json().catch(() => ({}))) as { active_providers?: number };
    if (r.ok) console.log(`✅ tieedu.in bridge answers (${j.active_providers ?? '?'} active provider(s))`);
    else { bad++; console.log(`❌ tieedu.in bridge health answered HTTP ${r.status}`); }
  } catch (e) {
    bad++;
    console.log(`❌ tieedu.in bridge not reachable at ${b.baseUrl}: ${(e as Error).message}`);
  }
  const probes: Probe[] = [
    { name: 'Launch sign-in (introspect secret)', path: '/introspect', secret: b.introspectSecret, body: { token: `bridge_check_${crypto.randomBytes(16).toString('hex')}` }, okError: 'invalid_token' },
    { name: 'Results back to tieedu.in (webhook secret)', path: '/ack', secret: b.webhookSecret, body: {}, okError: 'missing_event_id' },
  ];
  for (const p of probes) {
    const body = JSON.stringify(p.body);
    try {
      const r = await fetch(`${b.baseUrl}${p.path}`, { method: 'POST', headers: signedHeaders(b.provider, p.secret, body, Date.now()), body, signal: AbortSignal.timeout(10_000) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; reason?: string };
      if (j.error === p.okError) console.log(`✅ ${p.name}: signature accepted`);
      else {
        bad++;
        const why = j.error === 'invalid_signature' ? 'the secrets differ between the two .env files'
          : j.error === 'unknown_provider' ? `tieedu.in has no active provider "${b.provider}"`
          : j.error === 'provider_not_configured' || r.status === 503 ? 'tieedu.in has no secrets for this provider (restart tiedu-backend after editing backend/.env)'
          : `unexpected answer HTTP ${r.status} ${j.error || ''} ${j.reason || ''}`.trim();
        console.log(`❌ ${p.name}: ${why}`);
      }
    } catch (e) {
      bad++;
      console.log(`❌ ${p.name}: ${(e as Error).message}`);
    }
  }
  console.log(bad ? `\nLINK NOT WORKING: ${bad} problem(s).` : '\nLINK OK: tieedu.in and TiEEdu Exam trust each other.');
  if (bad) process.exitCode = 1;
})().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
