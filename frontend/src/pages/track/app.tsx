import { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { API_BASE_URL } from '@/lib/api';
import { usePWAInstall } from '@/hooks/usePWAInstall';

interface Brand { name: string; short_name: string; logo_url: string; theme_color: string }
type Device = 'android' | 'ios' | 'desktop' | null;

/**
 * /track/app — "Get the app". The training portal installs from the browser
 * (it is a web app, not a Play Store app): one tap on Android Chrome, Add to
 * Home Screen on iPhone. Public, so it can be shared as a plain link
 * (?org=<code> shows the college's name and logo).
 */
export default function TrackGetApp() {
  const router = useRouter();
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const [brand, setBrand] = useState<Brand | null>(null);
  const [device, setDevice] = useState<Device>(null);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);

  const org = typeof router.query.org === 'string' ? router.query.org : '';
  const loginHref = `/track/login${org ? `?org=${encodeURIComponent(org)}` : ''}`;

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setDevice(ios ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop');
  }, []);

  useEffect(() => {
    if (!org) return;
    fetch(`${API_BASE_URL}/track/brand/${encodeURIComponent(org)}`).then((r) => (r.ok ? r.json() : null)).then(setBrand).catch(() => {});
  }, [org]);

  const accent = brand?.theme_color || '#1F6F5C';
  const title = brand?.short_name || brand?.name || 'Training portal';

  const install = async () => {
    if (await promptInstall()) setDone(true);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked: the link is shown on the page anyway */ }
  };

  const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <li className="flex gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ background: accent }}>{n}</span>
      <span className="pt-0.5 text-sm text-body">{children}</span>
    </li>
  );

  return (
    <div className="min-h-screen bg-[#FFF8EE] px-5 py-10 text-body">
      <Head>
        <title>{`Get the app · ${title}`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="theme-color" content={accent} />
      </Head>
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center gap-3">
          {brand?.logo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={brand.logo_url} alt="" className="h-11 w-11 rounded-xl bg-white object-contain p-1" />
            : <span className="grid h-11 w-11 place-items-center rounded-xl text-lg font-bold text-white" style={{ background: accent }}>{title.slice(0, 1)}</span>}
          <span className="text-lg font-semibold text-heading">{title}</span>
        </div>

        <h1 className="mt-8 text-2xl font-bold text-heading">Get the app on your phone</h1>
        <p className="mt-1 text-sm text-muted">Mark attendance, enter marks and call students from your home screen. No Play Store download needed; it installs straight from this page and takes a few seconds.</p>

        <div className="mt-6 rounded-2xl border border-black/10 bg-white p-5 shadow-sm">
          {isInstalled || done ? (
            <>
              <p className="font-semibold text-heading">The app is installed</p>
              <p className="mt-1 text-sm text-muted">Open it from your home screen. It is called “Training”.</p>
            </>
          ) : device === 'android' ? (
            <>
              {isInstallable ? (
                <button type="button" onClick={install} className="w-full rounded-xl py-3 text-base font-semibold text-white shadow-sm transition hover:brightness-110" style={{ background: accent }}>
                  Install the app
                </button>
              ) : (
                <ol className="space-y-3">
                  <Step n={1}>Open this page in <b>Chrome</b>.</Step>
                  <Step n={2}>Tap the menu <b>⋮</b> at the top right.</Step>
                  <Step n={3}>Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.</Step>
                </ol>
              )}
            </>
          ) : device === 'ios' ? (
            <ol className="space-y-3">
              <Step n={1}>Open this page in <b>Safari</b>.</Step>
              <Step n={2}>Tap the <b>Share</b> button (the square with an arrow) at the bottom.</Step>
              <Step n={3}>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</Step>
            </ol>
          ) : device === 'desktop' ? (
            <>
              <p className="text-sm text-body">Open this link on your phone to install the app there:</p>
              <p className="mt-2 break-all rounded-xl bg-[#FFF8EE] px-3 py-2 font-mono text-xs text-heading">{typeof window !== 'undefined' ? window.location.href : ''}</p>
              <button type="button" onClick={copyLink} className="mt-3 w-full rounded-xl border border-black/10 py-2.5 text-sm font-semibold text-heading hover:bg-[#FFF8EE]">
                {copied ? 'Link copied' : 'Copy link'}
              </button>
              {isInstallable && (
                <button type="button" onClick={install} className="mt-2 w-full rounded-xl py-2.5 text-sm font-semibold text-white" style={{ background: accent }}>
                  Install on this computer
                </button>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">Loading…</p>
          )}
        </div>

        <Link href={loginHref} className="mt-6 block text-center text-sm font-semibold text-link hover:underline">
          Sign in in the browser instead
        </Link>
        <p className="mt-8 text-center text-xs text-muted">Powered by TiEEdu</p>
      </div>
    </div>
  );
}
