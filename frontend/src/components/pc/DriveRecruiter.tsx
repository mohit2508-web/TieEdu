import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Star, UserMinus, UserPlus } from 'lucide-react';
import s from '@/components/pc/pc.module.css';
import { getDriveRecruiters, setDriveRecruiter, type DriveRecruiters } from '@/lib/placementCloudApi';

/**
 * Recruiter access for one drive (P6c). Only TiEEdu-verified recruiters can
 * be added. Each registered student decides whether the company may see
 * their profile; the recruiter then enters results for those students,
 * opens interview slots and rates the batch.
 */

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export const DriveRecruiter: React.FC<{ driveId: string; canWrite: boolean }> = ({ driveId, canWrite }) => {
  const [data, setData] = useState<DriveRecruiters | null>(null);
  const [pick, setPick] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    getDriveRecruiters(driveId).then(setData).catch((e) => setError(e?.message || 'Could not load'));
  }, [driveId]);
  useEffect(load, [load]);

  if (!data) return error ? <div className={s.card}><div className={s.err}>{error}</div></div> : null;
  const active = data.assigned.filter((a) => a.status === 'active');
  const options = data.options.filter((o) => !active.some((a) => a.recruiter_id === o.id));
  const act = (id: string, remove: boolean) =>
    setDriveRecruiter(driveId, id, remove)
      .then(() => {
        setPick('');
        load();
      })
      .catch((e) => setError(e?.message));

  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <h3>Recruiter access</h3>
        <span className={s.note}>TiEEdu-verified recruiters only</span>
      </div>
      {active.length === 0 ? (
        <p className={s.note} style={{ marginTop: 0 }}>
          Give the company&apos;s recruiter their own login to this drive: they enter round results and offers, open interview slots, and rate the batch. They see only students who agree.
        </p>
      ) : (
        active.map((a) => (
          <div key={a.recruiter_id} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', color: 'var(--pc-ink)' }}>
              <BadgeCheck size={15} color="var(--pc-t)" /> {a.company}
            </span>
            {canWrite && (
              <button type="button" className={`${s.btn} ${s.btnGhost} ${s.btnSm}`} onClick={() => act(a.recruiter_id, true)}>
                <UserMinus size={13} /> Remove
              </button>
            )}
          </div>
        ))
      )}
      {canWrite && options.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          <label htmlFor={`rec-${driveId}`} className="sr-only">
            Verified recruiter
          </label>
          <select id={`rec-${driveId}`} className={s.select} value={pick} onChange={(e) => setPick(e.target.value)} style={{ flex: '1 1 180px' }}>
            <option value="">Choose a verified recruiter…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.company}
              </option>
            ))}
          </select>
          <button type="button" className={`${s.btn} ${s.btnTeal}`} disabled={!pick} onClick={() => act(pick, false)}>
            <UserPlus size={15} /> Give access
          </button>
        </div>
      )}
      {canWrite && data.options.length === 0 && <p className={s.note}>No verified recruiters yet. Recruiters apply on tieedu.in/recruiters and TiEEdu checks them.</p>}
      {error && <div className={s.err} style={{ marginTop: 8 }}>{error}</div>}

      {active.length > 0 && (
        <>
          <p className={s.label} style={{ marginTop: 14 }}>Students who registered</p>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 14 }}>
            <span>
              <b className="num">{data.consent.yes}</b> agreed to share
            </span>
            <span>
              <b className="num">{data.consent.no}</b> said no
            </span>
            <span>
              <b className="num">{data.consent.waiting}</b> not answered
            </span>
          </div>
          <p className={s.note} style={{ fontSize: 12, margin: '4px 0 0' }}>
            The recruiter sees name, college email, branch, CGPA and verified skills, never phone numbers. Students who have not answered stay hidden; remind them with a notice.
          </p>
        </>
      )}

      {data.slots.length > 0 && (
        <>
          <p className={s.label} style={{ marginTop: 14 }}>Interview slots</p>
          {data.slots.map((sl) => (
            <div key={sl.id} className={s.kv} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
              <span>
                {when(sl.starts_at)} · {sl.minutes} min{sl.place ? ` · ${sl.place}` : ''}
              </span>
              <b className="num">
                {sl.booked}/{sl.capacity}
              </b>
            </div>
          ))}
        </>
      )}

      {data.feedback.map((f) => (
        <div key={f.recruiter_id} style={{ marginTop: 14, borderTop: '1px solid var(--pc-line, #e6e8ec)', paddingTop: 10 }}>
          <p className={s.label} style={{ margin: 0 }}>Feedback from {f.company}</p>
          <p style={{ margin: '4px 0', display: 'flex', gap: 2 }} aria-label={`${f.rating} out of 5`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Star key={i} size={16} fill={i <= f.rating ? 'currentColor' : 'none'} color="var(--pc-t)" />
            ))}
          </p>
          {f.gaps.length > 0 && (
            <p style={{ margin: '4px 0', fontSize: 14 }}>
              Wants more: {f.gaps.map((g) => g.name).join(', ')}
            </p>
          )}
          {f.note && <p className={s.note} style={{ margin: 0 }}>“{f.note}”</p>}
        </div>
      ))}
    </div>
  );
};
