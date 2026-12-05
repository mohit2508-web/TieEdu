import Link from 'next/link';
import QRCode from 'qrcode';
import { useCallback, useEffect, useState } from 'react';
import { Notice } from '@/components/ui';
import { api, errText } from '@/lib/api';

interface Mine { centre: { name: string; city: string; address: string; contact: string | null } | null; seat?: string | null; code?: string | null; qr?: string | null; checkedIn?: boolean }

/** Candidate (L4): where to go, the seat, and the door QR; the exam opens after check-in. */
export function CandidateCentre({ sittingId, onCheckedIn }: { sittingId: string; onCheckedIn: (v: boolean) => void }) {
  const [m, setM] = useState<Mine | null>(null);
  const [img, setImg] = useState('');
  const load = useCallback(() => {
    api<Mine>(`/candidate/sittings/${sittingId}/centre`).then(setM, () => {});
  }, [sittingId]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    onCheckedIn(!!m?.checkedIn);
    if (m?.qr) void QRCode.toDataURL(m.qr, { margin: 1, width: 220 }).then(setImg);
  }, [m, onCheckedIn]);
  if (!m?.centre) return null;
  return (
    <section className="card space-y-3" aria-labelledby="centre-h">
      <h2 id="centre-h" className="text-lg font-bold">
        Your test centre
      </h2>
      <p className="text-sm">
        <strong>{m.centre.name}</strong>, {m.centre.city}
        <br />
        {m.centre.address}
        {m.centre.contact && (
          <>
            <br />
            Contact on the day: {m.centre.contact}
          </>
        )}
      </p>
      {m.seat ? (
        m.checkedIn ? (
          <Notice kind="ok">You are checked in. Sit at seat {m.seat} and start when the exam opens.</Notice>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {img && <img src={img} alt={`Door QR code, seat ${m.seat}`} className="h-44 w-44 rounded-lg border border-rule" />}
            <div className="space-y-1 text-sm">
              <p>
                Seat <strong className="text-2xl">{m.seat}</strong>
              </p>
              <p>
                Door code: <strong className="font-mono text-lg tracking-widest">{m.code}</strong>
              </p>
              <p className="text-ink-soft">Show this QR code (or the code) and a photo ID to the invigilator at the door. The exam opens on your seat&apos;s PC after you are checked in.</p>
            </div>
          </div>
        )
      ) : (
        <p className="text-sm text-ink-soft">Your seat is not assigned yet. Check again later.</p>
      )}
    </section>
  );
}

/** Exam team (L4): seats, the door app, the printable seat list. */
export function StaffCentre({ sittingId, manage }: { sittingId: string; manage: boolean }) {
  const [v, setV] = useState<{ centre: { name: string; city: string; networks: string[]; usable: string[] }; counts: { seated: number; unseated: number; checkedIn: number } } | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    api<typeof v>(`/ops/sittings/${sittingId}/centre`).then(setV, (e) => setErr(errText(e)));
  }, [sittingId]);
  useEffect(() => load(), [load]);
  const allocate = async () => {
    setErr('');
    setMsg('');
    try {
      const r = await api<{ allocated: number; total: number; free: number }>(`/ops/sittings/${sittingId}/seats/allocate`, { body: {} });
      setMsg(`${r.allocated} seat(s) given; ${r.total} seated, ${r.free} free.`);
      load();
    } catch (e) {
      setErr(errText(e));
    }
  };
  if (!v) return err ? <Notice kind="error">{err}</Notice> : null;
  return (
    <section className="card mb-6 space-y-3" aria-labelledby="sc-h">
      <h2 id="sc-h" className="font-bold">
        Test centre (L4): {v.centre.name}, {v.centre.city}
      </h2>
      <p className="text-sm">
        {v.counts.seated} seated{v.counts.unseated ? `, ${v.counts.unseated} without a seat` : ''} · {v.counts.checkedIn} checked in · {v.centre.usable.length} usable seats
        {v.centre.networks.length === 0 && <span className="text-danger"> · no lab network set (any network accepted)</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        {manage && (
          <button className="btn-primary" onClick={allocate}>
            Give seats to the roster
          </button>
        )}
        <Link className="btn-ghost" href={`/ops/door/${sittingId}`}>
          Open door check-in
        </Link>
        <a className="btn-ghost" href={`/v1/ops/sittings/${sittingId}/seats.csv`}>
          Seat list (CSV, with door codes)
        </a>
      </div>
      {msg && <Notice kind="ok">{msg}</Notice>}
      {err && <Notice kind="error">{err}</Notice>}
    </section>
  );
}
