import crypto from 'crypto';
import * as store from './store';
import { AiqSettings, EmailKind, EMAIL_WINDOWS, WELCOME_FRESH_MS, dueEmailKinds } from './engine';
import { EMAIL_FROM, EMAIL_REPLY_TO, emailConfigError, getEmailClient } from '../lib/email/client';
import { renderTemplate } from '../lib/email/render';

/**
 * AIQ India 2027 reminder emails (AIQ_NEXT_LEVEL_PLAN.md §2.3).
 *
 * Kept out of the site's email queue on purpose: that queue writes a row per
 * message into the JSON store, and 15,000 students × 7 emails would bloat it.
 * Here the "sent once" record is `aiq_email_log` in PostgreSQL, and mail goes
 * out through Resend's batch endpoint, 100 per call.
 *
 * Nothing sends while `settings.aiq.emails` is 'off' (the default). A failed
 * batch is not logged, so the next tick retries it; the error is kept for the
 * admin tab.
 */

const SITE = () => (process.env.PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://tieedu.in').replace(/\/+$/, '');
const BATCH = 100;
const MAX_PER_TICK = 1000;
const TICK_MS = 60_000;
const VALID = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ---------------------------------------------------------------------------
// Opt-out links
// ---------------------------------------------------------------------------

const secret = () => process.env.AIQ_EMAIL_SECRET || process.env.JWT_SECRET || 'aiq-dev-secret';

export function optOutToken(userId: string): string {
  return crypto.createHmac('sha256', secret()).update(`aiq-optout:${userId}`).digest('base64url').slice(0, 32);
}

export function checkOptOutToken(userId: string, token: string): boolean {
  const want = Buffer.from(optOutToken(userId));
  const got = Buffer.from(String(token || ''));
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

export const optOutUrl = (userId: string) => `${SITE()}/aiq/unsubscribe?u=${encodeURIComponent(userId)}&t=${optOutToken(userId)}`;

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

const first = (n: string) => String(n || '').trim().split(/\s+/)[0] || '';

export interface EmailCopy { subject: string; body: string; url: string; cta: string; greetName: string }

export function emailCopy(kind: EmailKind, t: Pick<store.EmailTarget, 'name' | 'parent_name'>): EmailCopy {
  const name = first(t.name);
  switch (kind) {
    case 'welcome':
      return {
        subject: "You're in: AIQ India 2027 on Friday 1 January",
        greetName: name,
        body: [
          "You're registered for AIQ India 2027, India's national AI quiz for students.",
          'The test is on Friday 1 January. Start any time between 11:00 am and 1:35 pm IST. 25 questions, 25 minutes, on your phone or computer.',
          'Get ready for free: answer the daily AI question, take the practice test, and play the Warm-up Sundays (13, 20 and 27 December, 7–9 pm).',
          'Bring your friends with your invite link on the dashboard. Five friends who take the test earn you the Squad Leader badge.',
        ].join('\n\n'),
        url: '/aiq/dashboard',
        cta: 'Open my AIQ dashboard',
      };
    case 'parent':
      return {
        subject: `${name || 'Your child'} registered for AIQ India 2027`,
        greetName: first(t.parent_name),
        body: [
          `${name || 'Your child'} has registered for AIQ India 2027, a free national AI quiz for students run by TiEEdu with APD Academy as Knowledge Partner. Your consent was given on the registration form.`,
          'The test is online on Friday 1 January, any time between 11:00 am and 1:35 pm IST, and takes 25 minutes. It is free. There is nothing to pay at any point.',
          "We use this email only to tell you about your child's AIQ. On public leaderboards, students under 18 appear by first name and initial only.",
          'If you did not agree to this registration, reply to this email and we will remove it.',
        ].join('\n\n'),
        url: '/aiq',
        cta: 'About AIQ India 2027',
      };
    case 'd7':
      return {
        subject: 'Five days to go: AIQ India 2027',
        greetName: name,
        body: [
          'AIQ India 2027 is five days away: Friday 1 January, New Year’s Day, any time from 11:00 am to 1:35 pm IST.',
          'The last Warm-up Sunday is tonight, 7–9 pm. Ten questions, ten minutes, and its own leaderboard. It is the best practice for the real test.',
          'Keep your daily AI question streak going until the big day.',
        ].join('\n\n'),
        url: '/aiq/warmup',
        cta: 'Play tonight’s warm-up',
      };
    case 'd1':
      return {
        subject: 'Tomorrow: your AIQ test',
        greetName: name,
        body: [
          'Your AIQ test is tomorrow, Friday 1 January. Start any time between 11:00 am and 1:35 pm IST.',
          'Before you start: charge your phone, find a quiet place for 25 minutes, and keep a steady internet connection. Your answers save as you go.',
          'Stay on the test page. Switching apps or tabs is recorded.',
          'Results come out at 3:30 pm, and the top 15 go live in the Grand Finale at 4:30 pm.',
        ].join('\n\n'),
        url: '/aiq/dashboard',
        cta: 'Open my AIQ dashboard',
      };
    case 't15':
      return {
        subject: 'AIQ opens in 15 minutes',
        greetName: name,
        body: 'The AIQ India 2027 test opens at 11:00 am. Start any time until 1:35 pm. 25 questions, 25 minutes. Good luck!',
        url: '/aiq/dashboard',
        cta: 'Go to my test',
      };
    case 'nonstarter':
      return {
        subject: "You haven't started your AIQ yet",
        greetName: name,
        body: "There is still time. The last start for AIQ India 2027 is 1:35 pm IST today. It takes 25 minutes and you get your AIQ score, national rank and a certificate.",
        url: '/aiq/dashboard',
        cta: 'Start my test now',
      };
    case 'results_parent':
      return {
        subject: `${name || 'Your child'}'s AIQ result is out`,
        greetName: first(t.parent_name),
        body: [
          `The results of AIQ India 2027 are out. ${name || 'Your child'} can see their AIQ score, their title on the AIQ Scale and their rank in India, their state and their institution on their TiEEdu dashboard.`,
          'They can also download a signed certificate. Thank you for supporting them.',
        ].join('\n\n'),
        url: '/aiq',
        cta: 'About AIQ India 2027',
      };
    case 'results':
      return {
        subject: 'Your AIQ is out',
        greetName: name,
        body: [
          'The results of AIQ India 2027 are out. See your AIQ score, your title on the AIQ Scale, and your rank in India, your state and your institution.',
          'Download your signed certificate, share your rank card, and add it to your LinkedIn profile.',
        ].join('\n\n'),
        url: '/aiq/result',
        cta: 'See my AIQ',
      };
  }
}

async function render(kind: EmailKind, t: store.EmailTarget) {
  const c = emailCopy(kind, t);
  const site = SITE();
  const out = await renderTemplate('drive-update', {
    name: c.greetName,
    href: (path: string) => `${site}${path.startsWith('/') ? path : '/'}`,
    unsubUrl: optOutUrl(t.user_id),
    vars: {
      subject: c.subject,
      body: c.body,
      drive_name: 'AIQ India 2027',
      cta_url: c.url,
      cta_label: c.cta,
      note: 'AIQ India 2027 · You get this because you registered for AIQ India 2027 on TiEEdu.',
    },
    // Not transactional: the footer carries the unsubscribe link.
    transactional: false,
  });
  return { subject: c.subject, html: out.html, text: out.text };
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

let lastRun: { at: string; sent: number; error: string | null } | null = null;
export const lastEmailRun = () => lastRun;

/** Sends what is due now, up to MAX_PER_TICK messages. Returns sent counts per kind. */
export async function sendDueEmails(s: AiqSettings, now = Date.now()): Promise<Record<string, number>> {
  const kinds = dueEmailKinds(s, now);
  const sent: Record<string, number> = {};
  if (!kinds.length) return sent;
  const client = getEmailClient();
  if (!client) {
    lastRun = { at: new Date(now).toISOString(), sent: 0, error: emailConfigError() };
    return sent;
  }
  let budget = MAX_PER_TICK;
  try {
    for (const kind of kinds) {
      if (budget <= 0) break;
      const since = kind === 'welcome' || kind === 'parent' ? new Date(now - WELCOME_FRESH_MS).toISOString() : undefined;
      const targets = await store.emailTargets(kind, budget, { since });
      const skipped = targets.filter((t) => !VALID.test(String(kind === 'parent' || kind === 'results_parent' ? t.parent_email : t.email).trim()));
      if (skipped.length) await store.logEmails(skipped.map((t) => ({ user_id: t.user_id, kind, status: 'skipped' })), new Date(now).toISOString());
      const ok = targets.filter((t) => !skipped.includes(t));
      for (let i = 0; i < ok.length; i += BATCH) {
        const chunk = ok.slice(i, i + BATCH);
        const payload = await Promise.all(chunk.map(async (t) => {
          const m = await render(kind, t);
          return {
            from: EMAIL_FROM(),
            to: [String(kind === 'parent' || kind === 'results_parent' ? t.parent_email : t.email).trim().toLowerCase()],
            subject: m.subject,
            html: m.html,
            text: m.text,
            ...(EMAIL_REPLY_TO() ? { replyTo: EMAIL_REPLY_TO() } : {}),
            headers: { 'List-Unsubscribe': `<${optOutUrl(t.user_id)}>` },
          };
        }));
        const res: any = await client.batch.send(payload as any);
        if (res?.error) throw new Error(String(res.error?.message || res.error));
        await store.logEmails(chunk.map((t) => ({ user_id: t.user_id, kind, status: 'sent' })), new Date().toISOString());
        sent[kind] = (sent[kind] || 0) + chunk.length;
        budget -= chunk.length;
        await new Promise((r) => setTimeout(r, 600));
      }
    }
    lastRun = { at: new Date(now).toISOString(), sent: Object.values(sent).reduce((a, b) => a + b, 0), error: null };
  } catch (e: any) {
    lastRun = { at: new Date(now).toISOString(), sent: Object.values(sent).reduce((a, b) => a + b, 0), error: String(e?.message || e).slice(0, 300) };
  }
  return sent;
}

/** Admin: one sample of `kind` to `to`, with placeholder names. Not logged. */
export async function sendSample(kind: EmailKind, to: string): Promise<void> {
  const client = getEmailClient();
  if (!client) throw new Error(emailConfigError() || 'Email is not configured.');
  if (!VALID.test(to)) throw new Error('Enter a valid email address.');
  const m = await render(kind, { user_id: 'sample', name: 'Riya Sharma', email: to, track: 'senior', parent_name: 'Asha Sharma', parent_email: to, created_at: new Date().toISOString() });
  const res: any = await client.emails.send({ from: EMAIL_FROM(), to: [to], subject: `[Sample] ${m.subject}`, html: m.html, text: m.text });
  if (res?.error) throw new Error(String(res.error?.message || res.error));
}

export const EMAIL_KINDS: EmailKind[] = ['welcome', 'parent', 'd7', 'd1', 't15', 'nonstarter', 'results', 'results_parent'];
export const emailWindows = () => EMAIL_WINDOWS;

// ---------------------------------------------------------------------------
// Scheduler
// ---------------------------------------------------------------------------

let started = false;

/** Every minute: send what is due. Idempotent; the timer is unref'd. */
export function startAiqEmailScheduler(readSettings: () => AiqSettings): void {
  if (started) return;
  started = true;
  let running = false;
  const tick = async () => {
    if (running) return;
    const s = readSettings();
    if (s.emails !== 'on') return;
    running = true;
    try { await sendDueEmails(s); } catch { /* lastRun keeps the error */ } finally { running = false; }
  };
  const timer = setInterval(() => { void tick(); }, TICK_MS);
  timer.unref?.();
}
