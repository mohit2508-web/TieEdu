import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import s from '@/components/pc/pc.module.css';
import { StudentProfile } from '@/components/pc/StudentProfile';
import { getStudent, type Student360 } from '@/lib/placementCloudApi';

/** Student 360, full page (TPO_PLACEMENT_CLOUD_PLAN.md M1). Same data as the drawer. */
const Body: React.FC = () => {
  const router = useRouter();
  const roll = typeof router.query.roll === 'string' ? router.query.roll : '';
  const [data, setData] = useState<Student360 | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!roll) return;
    setData(null);
    setError(null);
    getStudent(roll)
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not open this student'));
  }, [roll]);

  return (
    <TpoShell title={data?.student.name || 'Student'} back={{ href: '/tpo/students', label: 'Students' }}>
      <Head>
        <title>{data ? `${data.student.name} · ` : ''}Student 360 · Placement Cloud</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={s.page} style={{ maxWidth: 1080 }}>
        {error ? (
          <div className={s.err} role="alert">
            {error}
          </div>
        ) : data ? (
          <StudentProfile data={data} />
        ) : (
          <div className={s.grid}>
            <div className={s.skel} style={{ height: 60 }} />
            <div className={s.skel} style={{ height: 80 }} />
            <div className={s.skel} style={{ height: 220 }} />
          </div>
        )}
      </div>
    </TpoShell>
  );
};

const StudentPage: React.FC = () => (
  <RequirePlacement>
    <Body />
  </RequirePlacement>
);

export default StudentPage;
