import React from 'react';
import s from './pc.module.css';
import type { Band } from '@/lib/placementCloudApi';

/** Readiness bands (plan §8): fixed colours, always with a text label. */
export const BAND_META: Record<Band, { label: string; color: string; pill: string }> = {
  ready: { label: 'Ready', color: 'var(--pc-ok)', pill: s.pOk },
  almost: { label: 'Almost ready', color: 'var(--pc-amb)', pill: s.pAmb },
  building: { label: 'Building', color: 'var(--pc-blu)', pill: s.pBlu },
  not_started: { label: 'Not started', color: 'var(--pc-gry)', pill: '' },
  not_eligible: { label: 'Not eligible', color: 'var(--pc-line)', pill: '' },
};

export const BAND_ORDER: Band[] = ['ready', 'almost', 'building', 'not_started', 'not_eligible'];

export const BandPill: React.FC<{ band: Band }> = ({ band }) => <span className={`${s.pill} ${BAND_META[band].pill}`}>{BAND_META[band].label}</span>;

/** One horizontal bar, a segment per band, widths animate when counts change. */
export const BandBar: React.FC<{ counts: Record<Band, number>; height?: number; hide?: Band[] }> = ({ counts, height = 10, hide = [] }) => {
  const bands = BAND_ORDER.filter((b) => !hide.includes(b));
  const total = bands.reduce((n, b) => n + (counts[b] || 0), 0) || 1;
  return (
    <div
      role="img"
      aria-label={bands.map((b) => `${BAND_META[b].label} ${counts[b] || 0}`).join(', ')}
      style={{ display: 'flex', height, borderRadius: height / 2, overflow: 'hidden', background: 'var(--pc-soft)' }}
    >
      {bands.map((b) => (
        <i
          key={b}
          title={`${BAND_META[b].label}: ${counts[b] || 0}`}
          style={{ display: 'block', height: '100%', width: `${((counts[b] || 0) / total) * 100}%`, background: BAND_META[b].color, transition: 'width .6s cubic-bezier(.2,.7,.2,1)' }}
        />
      ))}
    </div>
  );
};

export const BandLegend: React.FC<{ counts?: Record<Band, number>; hide?: Band[] }> = ({ counts, hide = [] }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: 12, color: 'var(--pc-mut)' }}>
    {BAND_ORDER.filter((b) => !hide.includes(b)).map((b) => (
      <span key={b} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
        <i style={{ width: 9, height: 9, borderRadius: 2, background: BAND_META[b].color, boxShadow: b === 'not_eligible' ? 'inset 0 0 0 1px var(--pc-mut)' : 'none' }} />
        {BAND_META[b].label}
        {counts && <b className="num" style={{ color: 'var(--pc-ink)', fontWeight: 600 }}>{counts[b] || 0}</b>}
      </span>
    ))}
  </div>
);
