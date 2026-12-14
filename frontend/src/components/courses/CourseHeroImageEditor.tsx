import React from 'react';
import { uploadCourseHeroImage } from '@/lib/coursesApi';

/**
 * Admin-only: upload or remove the course page's hero picture. The picture
 * fades into the page on its left (desktop) and bottom (phone), so the best
 * images keep their subject on the right with a plain, light left side.
 */
export const CourseHeroImageEditor: React.FC<{
  courseId: string;
  current?: string;
  onChanged: (url: string) => void;
}> = ({ courseId, current, onChanged }) => {
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const run = async (file: File | null) => {
    setBusy(true);
    setError('');
    try {
      const { hero_image_url } = await uploadCourseHeroImage(courseId, file);
      onChanged(hero_image_url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
      <p className="text-[15px] font-semibold text-[var(--ink)]">Hero picture (admin)</p>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        At least 1600×900, 1920×1080 best. Keep the subject on the right; the left side fades into the page.
        {current ? ' A picture is set.' : ' None set: a drawn scene is shown.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0] || null;
            e.target.value = '';
            if (f) void run(f);
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="min-h-[44px] rounded-lg bg-[var(--brand-sky)] px-4 font-display text-sm font-semibold text-[var(--ink)] disabled:opacity-50"
        >
          {busy ? 'Uploading…' : current ? 'Change picture' : 'Upload picture'}
        </button>
        {current && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(null)}
            className="min-h-[44px] rounded-lg border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--ink)] disabled:opacity-50"
          >
            Remove
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-[var(--color-error)]">{error}</p>}
    </div>
  );
};
