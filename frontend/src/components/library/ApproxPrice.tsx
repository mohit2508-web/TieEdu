// "≈ $12" next to a rupee price for visitors outside India (COURSE_LIBRARY_PLAN.md §6.3).
//
// Display only: checkout is always in rupees. Shown only when an admin has
// entered a rate for the visitor's currency, so no rate is ever invented, and
// only after hydration, because the visitor's region is a browser fact.
import React from 'react';
import { fetchLibrarySettingsApi } from '@/lib/communityApi';

const REGION_CURRENCY: Record<string, string> = {
  US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', SG: 'SGD', AE: 'AED', SA: 'SAR', QA: 'QAR', JP: 'JPY',
  DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', IE: 'EUR', BE: 'EUR', AT: 'EUR', PT: 'EUR', FI: 'EUR', GR: 'EUR',
  NP: 'NPR', BD: 'BDT', LK: 'LKR', MY: 'MYR', ZA: 'ZAR', KE: 'KES', NG: 'NGN',
};

function visitorCurrency(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return null;
    const region = (navigator.language || '').split('-')[1]?.toUpperCase();
    if (region === 'IN') return null;
    return (region && REGION_CURRENCY[region]) || 'USD';
  } catch {
    return null;
  }
}

export const ApproxPrice: React.FC<{ inr: number; className?: string }> = ({ inr, className = '' }) => {
  const [text, setText] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!(inr > 0)) return;
    const cur = visitorCurrency();
    if (!cur) return;
    let alive = true;
    fetchLibrarySettingsApi()
      .then((s) => {
        const rate = s.fx?.rates?.[cur];
        if (!alive || !rate) return;
        const v = inr * rate;
        const fmt = new Intl.NumberFormat(navigator.language || 'en', { style: 'currency', currency: cur, maximumFractionDigits: v >= 100 ? 0 : 2 });
        setText(`≈ ${fmt.format(v)}`);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [inr]);
  if (!text) return null;
  return (
    <span className={className} title="Approximate. You pay in Indian rupees; your bank converts at its own rate.">
      {text}
    </span>
  );
};
