import { useEffect, useState } from 'react';
import OrgShell, { orgCan, useOrg } from '@/components/OrgShell';
import { Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { FileSignature } from 'lucide-react';

interface Agreement { version: string; text: string; hash: string; acceptedAt: string | null }

function AgreementView() {
  const { home, reload } = useOrg();
  const [a, setA] = useState<Agreement | null>(null);
  const [read, setRead] = useState(false);
  const [error, setError] = useState('');
  const load = () => api<Agreement>('/org/agreement').then(setA, (e) => setError(errText(e)));
  useEffect(() => {
    void load();
  }, []);
  const accept = async () => {
    setError('');
    try {
      await api('/org/agreement', { body: { version: a!.version, hash: a!.hash } });
      await load();
      reload();
    } catch (e) {
      setError(errText(e));
    }
  };
  if (!a) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  return (
    <>
      <PageHead icon={FileSignature} title="Platform agreement" sub={`Version ${a.version}. Accepting it is recorded with the exact text.`} />
      <div className="space-y-4">
        {error && <Notice kind="error">{error}</Notice>}
        {a.acceptedAt && <Notice kind="ok">Accepted on {fmtDate(a.acceptedAt)}.</Notice>}
        <div className="card">
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{a.text}</pre>
        </div>
        {!a.acceptedAt &&
          (orgCan(home, 'org.agreement.accept') ? (
            <div className="card space-y-3">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={read} onChange={(e) => setRead(e.target.checked)} />
                <span>I have read this agreement and I accept it for {home.org.name}.</span>
              </label>
              <button className="btn-primary" disabled={!read} onClick={accept}>
                Accept
              </button>
            </div>
          ) : (
            <Notice kind="info">Only an owner of your organisation can accept the agreement.</Notice>
          ))}
      </div>
    </>
  );
}

export default function OrgAgreementPage() {
  return (
    <OrgShell title="Agreement">
      <AgreementView />
    </OrgShell>
  );
}
