import { EmailLead, loadDb, saveDb } from '../data/db';
import { queueMessage } from '../lib/email/send';

/**
 * Fellowship marketing mail (sales sequences, student campaigns) through the
 * existing email queue. Every recipient gets an email-lead row, so the mail
 * carries a signed unsubscribe link and a later unsubscribe stops it at send
 * time. Rows created here are scoped 'fellowship': general campaigns and
 * automations never pick them up.
 */

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const validEmail = (e: string) => EMAIL_RE.test(String(e || '').trim());

export interface FellowMail {
  to: string;
  name?: string;
  subject: string;
  body: string;
  ctaUrl?: string;
  ctaLabel?: string;
  note?: string;
  source: string;
  tags?: string[];
}

/** Find or create the recipient's email lead. Returns null when the address may not be mailed. */
export function leadFor(db: any, email: string, name: string | undefined, source: string, tags: string[] = []): EmailLead | null {
  const e = email.trim().toLowerCase();
  if (!validEmail(e)) return null;
  db.email_leads = db.email_leads || [];
  const found: EmailLead | undefined = db.email_leads.find((l: EmailLead) => l && l.email === e);
  if (found) return found.status === 'active' ? found : null;
  const now = new Date().toISOString();
  const lead: EmailLead = {
    id: `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    email: e,
    name: name || undefined,
    status: 'active',
    source,
    tags: ['fellowship', ...tags].slice(0, 20),
    consent_at: now,
    created_at: now,
    updated_at: now,
    scope: 'fellowship',
  };
  db.email_leads.push(lead);
  return lead;
}

/** The address is on the list and has unsubscribed, bounced or complained. */
export function isSuppressed(db: any, email: string): boolean {
  const l = (db.email_leads || []).find((x: EmailLead) => x && x.email === email.trim().toLowerCase());
  return !!l && l.status !== 'active' && l.status !== 'converted';
}

/** Queue one mail on an already-loaded db (the caller saves). Returns the message id or null. */
export function queueFellowMail(db: any, m: FellowMail): string | null {
  const lead = leadFor(db, m.to, m.name, m.source, m.tags);
  if (!lead) return null;
  const msg = queueMessage(db, {
    email: lead.email,
    lead_id: lead.id,
    template_id: 'fellowship-note',
    subject: m.subject.slice(0, 150),
    vars: {
      subject: m.subject.slice(0, 150),
      body: m.body.slice(0, 4000),
      cta_url: m.ctaUrl && m.ctaUrl.startsWith('/') ? m.ctaUrl : '',
      cta_label: (m.ctaLabel || 'Open the Fellowship page').slice(0, 80),
      ...(m.note ? { note: m.note.slice(0, 200) } : {}),
    },
  });
  return msg.id;
}

/** Load, queue many, save once. */
export function queueFellowMails(list: FellowMail[]): Array<string | null> {
  const db = loadDb();
  const ids = list.map((m) => queueFellowMail(db, m));
  saveDb(db);
  return ids;
}
