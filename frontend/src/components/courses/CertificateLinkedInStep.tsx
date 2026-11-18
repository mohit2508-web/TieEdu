import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Linkedin, Lock } from 'lucide-react';
import type { CertificateLinkedIn, CertificateSummary } from '@/types';
import { submitCertificateLinkedInPost } from '@/lib/coursesApi';

/**
 * The LinkedIn step shown after a certificate is issued, on courses that ask for
 * it (`course.linkedin_share`). Three moves: add to profile, post with the
 * ready-made text tagging the organisation, paste the post link. Where the
 * course requires it, the PDF download unlocks after the link is saved — the
 * certificate itself is valid and verifiable from the moment it is issued.
 *
 * Honest limit: the server checks that the link is a LinkedIn post URL. It
 * cannot read the post, so the tag is asked for, not verified.
 */
export const CertificateLinkedInStep: React.FC<{
  serial: string;
  linkedin: CertificateLinkedIn;
  onSaved: (c: CertificateSummary) => void;
}> = ({ serial, linkedin, onSaved }) => {
  const [url, setUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // LinkedIn's share-offsite endpoint only takes a URL; the feed composer link
  // pre-fills text. The text is also offered for copy, because LinkedIn can
  // change either behaviour without notice.
  const postHref = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(linkedin.post_text)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(linkedin.post_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy — select the text and copy it manually.');
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      onSaved(await submitCertificateLinkedInPost(serial, url.trim()));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (linkedin.post_url) {
    return (
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--brand-sky)]/30 bg-white p-3 text-xs text-[var(--text-body)]">
        <Check size={14} className="mt-0.5 shrink-0 text-link" />
        <span>
          Shared on LinkedIn —{' '}
          <a href={linkedin.post_url} target="_blank" rel="noopener noreferrer" className="underline">
            view your post
          </a>
          . Thank you for tagging {linkedin.organization_name}!
        </span>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-white p-3.5">
      <p className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
        <Linkedin size={16} className="text-link" />
        Share it on LinkedIn{linkedin.required ? ' to unlock your PDF' : ''}
      </p>
      <ol className="mt-2 space-y-2.5 text-xs leading-relaxed text-[var(--text-body)]">
        <li>
          <strong>1. Add it to your profile</strong> under Licenses &amp; certifications.
          <div className="mt-1.5">
            <a
              href={linkedin.add_to_profile_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--brand-sky)] px-3 py-2 text-xs font-bold text-white hover:bg-[var(--brand-sky-strong)]"
            >
              <Linkedin size={14} /> Add to LinkedIn profile <ExternalLink size={12} />
            </a>
          </div>
        </li>
        <li>
          <strong>2. Post about it and tag @{linkedin.organization_name}.</strong> Type &ldquo;@{linkedin.organization_name}&rdquo; in the post and pick the{' '}
          <a href={linkedin.organization_url} target="_blank" rel="noopener noreferrer" className="underline">
            {linkedin.organization_name} page
          </a>{' '}
          from the list.
          <pre className="mt-1.5 max-h-32 overflow-auto whitespace-pre-wrap rounded-md bg-[var(--bg-sky-soft)] p-2 font-sans text-xs text-[var(--text-body)]">
            {linkedin.post_text}
          </pre>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-bold text-[var(--ink)] hover:bg-[var(--bg-sky-soft)]"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy post text'}
            </button>
            <a
              href={postHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--brand-sky)] px-3 py-2 text-xs font-bold text-white hover:bg-[var(--brand-sky-strong)]"
            >
              <Linkedin size={14} /> Write the post <ExternalLink size={12} />
            </a>
          </div>
        </li>
        <li>
          <strong>3. Paste the link to your post.</strong> On LinkedIn open the post, tap ⋯ → Copy link to post.
          <form onSubmit={save} className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <label htmlFor={`li-${serial}`} className="sr-only">
              LinkedIn post link
            </label>
            <input
              id={`li-${serial}`}
              type="url"
              inputMode="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.linkedin.com/posts/…"
              className="min-h-[40px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-xs text-[var(--ink)]"
            />
            <button
              type="submit"
              disabled={saving || !url.trim()}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[var(--brand-sky)] px-3 py-2 text-xs font-bold text-white hover:bg-[var(--brand-sky-strong)] disabled:opacity-50"
            >
              {saving ? 'Saving…' : linkedin.required ? 'Unlock my PDF' : 'Save link'}
            </button>
          </form>
        </li>
      </ol>
      {error && (
        <p role="alert" className="mt-2 text-xs text-amber-900">
          {error}
        </p>
      )}
      {linkedin.required && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Lock size={12} /> Your certificate is already valid and verifiable. Only the PDF download waits for this step.
        </p>
      )}
    </div>
  );
};
