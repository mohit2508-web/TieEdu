import React from 'react';
import { Check, Copy, MessageCircle, Share2 } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Native share where the phone has it; WhatsApp and copy-link everywhere. */
export const ShareBar: React.FC<{ url: string; text: string; onInk?: boolean; className?: string }> = ({ url, text, onInk, className }) => {
  const [copied, setCopied] = React.useState(false);
  const [canShare, setCanShare] = React.useState(false);
  React.useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy this link', url);
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Everything TiEEdu', text, url });
    } catch {
      /* dismissed */
    }
  };

  const btn = cn(
    'inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-label transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
    onInk ? 'bg-white/10 text-white hover:bg-white/20' : 'border border-line bg-card text-heading hover:border-line-strong',
  );

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {canShare && (
        <button type="button" onClick={share} className={btn}>
          <Share2 size={16} aria-hidden /> Share
        </button>
      )}
      <a
        className={btn}
        href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MessageCircle size={16} aria-hidden /> WhatsApp
      </a>
      <button type="button" onClick={copy} className={btn} aria-live="polite">
        {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? 'Link copied' : 'Copy link'}
      </button>
    </div>
  );
};

export default ShareBar;
