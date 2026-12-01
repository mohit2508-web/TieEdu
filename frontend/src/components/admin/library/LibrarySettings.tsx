// Admin → Course library → Settings: gifting switch and approximate foreign prices.
import React from 'react';
import { Panel, Loading, ErrorNote, OkNote, Btn, Field, TextInput, Toggle } from '@/components/admin/course/CourseAdminUi';
import { fetchAdminLibrarySettings, saveAdminLibrarySettings } from '@/lib/communityApi';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'AED', 'SGD', 'CAD', 'AUD', 'NPR', 'BDT', 'LKR'];

export const LibrarySettings: React.FC = () => {
  const [gifts, setGifts] = React.useState<boolean | null>(null);
  const [rates, setRates] = React.useState<Record<string, string>>({});
  const [updated, setUpdated] = React.useState<string | null>(null);
  const [error, setError] = React.useState('');
  const [ok, setOk] = React.useState('');

  React.useEffect(() => {
    fetchAdminLibrarySettings()
      .then((r) => {
        setGifts(r.gifts_enabled);
        setRates(Object.fromEntries(Object.entries(r.fx?.rates || {}).map(([k, v]) => [k, String(v)])));
        setUpdated(r.fx?.updated_at || null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);

  const save = async () => {
    setError('');
    setOk('');
    try {
      const fx_rates: Record<string, number> = {};
      for (const [k, v] of Object.entries(rates)) if (v.trim() && Number(v) > 0) fx_rates[k] = Number(v);
      const r = await saveAdminLibrarySettings({ gifts_enabled: !!gifts, fx_rates });
      setUpdated(r.fx?.updated_at || null);
      setOk('Settings saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    }
  };

  if (gifts === null) return error ? <ErrorNote>{error}</ErrorNote> : <Loading label="Loading settings" />;

  return (
    <div className="space-y-5">
      <Panel title="Gift a course" subtitle="When on, the cart offers “This is a gift” for course-only carts. The buyer gets a gift link; the courses open in the recipient's account.">
        <Toggle checked={gifts} onChange={setGifts} label="Gifting is on" />
      </Panel>
      <Panel
        title="Approximate prices abroad"
        subtitle={`Visitors outside India see "≈ $12" next to the rupee price. Enter how much 1 INR is worth in each currency; leave empty to show nothing. Checkout stays in rupees.${updated ? ` Last updated ${new Date(updated).toLocaleDateString('en-IN')}.` : ''}`}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {CURRENCIES.map((c) => (
            <Field key={c} label={`1 INR = ? ${c}`}>
              <TextInput inputMode="decimal" value={rates[c] || ''} onChange={(e) => setRates({ ...rates, [c]: e.target.value })} placeholder="e.g. 0.012" />
            </Field>
          ))}
        </div>
      </Panel>
      {error && <ErrorNote>{error}</ErrorNote>}
      {ok && <OkNote>{ok}</OkNote>}
      <Btn variant="primary" onClick={save}>Save settings</Btn>
    </div>
  );
};
