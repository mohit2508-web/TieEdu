import React, { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Loading, usePpMe } from '@/components/pp/PpShell';
import { ppGo } from '@/lib/ppHost';

/** Devices now live on the profile page; this address forwards there. */
export default function PpAccount() {
  const { me } = usePpMe();
  const router = useRouter();
  useEffect(() => {
    const first = me?.programmes.find((p) => p.active);
    if (first) ppGo(router, `/pp/${first.slug}/profile`);
    else if (me) ppGo(router, '/pp');
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Loading />;
}
