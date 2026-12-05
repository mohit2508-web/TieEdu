import { Notice } from '@/components/ui';

export interface SebStatus { required: boolean; inSeb: boolean; ok: boolean; configUrl?: string; launchUrl?: string; downloadUrl?: string }

/**
 * Shown in the lobby of an L3 exam when the page is not open inside Safe
 * Exam Browser with this exam's settings (plan §7.5).
 */
export default function SebPanel({ st, onRecheck }: { st: SebStatus; onRecheck: () => void }) {
  if (st.ok) return null;
  return (
    <section className="card space-y-3" aria-labelledby="seb-h">
      <h2 id="seb-h" className="text-lg font-bold">
        This exam runs in Safe Exam Browser
      </h2>
      {st.inSeb ? (
        <Notice kind="warn">Safe Exam Browser is open, but not with this exam&apos;s settings. Quit it, then use the button below to open the exam again.</Notice>
      ) : (
        <p className="text-sm">
          Safe Exam Browser is a free, locked-down browser used by universities worldwide. While it is open, other apps, other websites, copy and paste and screen sharing are blocked. It works on Windows and macOS (not on Linux, Chromebooks or phones).
        </p>
      )}
      <ol className="list-decimal space-y-2 pl-5 text-sm">
        <li>
          Install it once:{' '}
          <a className="text-teal underline" href={st.downloadUrl} target="_blank" rel="noopener noreferrer">
            download Safe Exam Browser
          </a>{' '}
          (official site, free). Do this before the exam day.
        </li>
        <li>
          Open this exam in it:{' '}
          <a className="btn-primary ml-1 inline-block" href={st.launchUrl}>
            Open in Safe Exam Browser
          </a>
        </li>
        <li>
          If the button does nothing,{' '}
          <a className="text-teal underline" href={st.configUrl}>
            download the exam file (.seb)
          </a>{' '}
          and double-click it.
        </li>
        <li>Safe Exam Browser opens our sign-in page: sign in with the same account and come back to this lobby there.</li>
      </ol>
      <button className="btn-ghost" onClick={onRecheck}>
        Check again
      </button>
    </section>
  );
}
