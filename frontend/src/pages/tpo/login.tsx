import React, { useState, useEffect, useRef, FormEvent } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { TieEduLogo } from '@/components/common/TieEduLogo';
import { placementMe, setStoredCollegeId } from '@/lib/placementApi';
import { mainSiteUrl } from '@/lib/tpoHost';
import { Mail, Lock, ArrowRight, Briefcase, Loader2, ExternalLink, LogOut } from 'lucide-react';
import { LoginArt } from '@/components/pp/PpAuthFrame';
import pcs from '@/components/pc/pc.module.css';

/**
 * Campus TPO Portal sign-in.
 *
 * Same credentials as the student portal (one account per person), but unlike
 * `/admin/login` a successful password is NOT the finish line: the account
 * must also hold an active placement grant. Verification is a real
 * `GET /api/placement/me` call, not a client-side role guess — placement
 * authority lives in `placement_access` rows, not in the JWT, so the server
 * is the only place that can answer.
 *
 * Failure modes are deliberately distinct:
 *  - 403 → "ask your T&P Head for an invite" (their account, no grant)
 *  - 503 → "placement backend unavailable" (infrastructure, retry later)
 * A student who wanders in here is told what this portal is rather than
 * being logged out — their session is valid everywhere else.
 */

const isSafeNext = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('/tpo') && !value.startsWith('//');

export default function TpoLoginPage() {
  const { user, loading, login, logout } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // A fresh login MUST finish its /me verification before any redirect: the
  // moment `login()` populates the auth context, the effect below would fire
  // and ship an unverified account into the portal (or, on 403, race the
  // error notice). Setting the ref before `login()` tells the effect "a
  // verification is in charge of navigation now".
  const verifying = useRef(false);

  const nextPath = isSafeNext(router.query.next) ? router.query.next : '/tpo';

  useEffect(() => {
    if (loading || !user || verifying.current) return;
    // Arrived with a session already (invite link, bookmark) — the destination
    // guard does the placement check, same as every other TPO screen.
    router.replace(nextPath);
  }, [loading, user, router, nextPath]);

  const handleSwitchAccount = async () => {
    await logout();
    verifying.current = false;
    setNotice(null);
    setError(null);
    setEmail('');
    setPassword('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password');
      return;
    }
    setSubmitting(true);
    verifying.current = true;
    try {
      await login(email.trim(), password);
      // Account switch: the previous account's college choice (if any) must
      // not be presented against this one's grants — `/me` would 404 it and
      // the shell would show a confusing error for a perfectly valid login.
      setStoredCollegeId(null);
      try {
        await placementMe();
        router.replace(nextPath);
      } catch (err: any) {
        // `verifying` STAYS true: with a session now in the auth context the
        // redirect effect would otherwise fire on this re-render and ship an
        // unverified (403) account into the portal. Only handleSwitchAccount
        // releases it — staying here is the whole point of the error notice.
        const status = err?.status;
        if (status === 403) {
          setNotice(
            'This account does not have Campus TPO portal access yet. Ask your Training & Placement Head to invite you from the admin console.'
          );
        } else if (status === 503) {
          setError('The placement data store is unavailable right now — try again in a moment.');
        } else {
          setError(err?.message || 'Could not verify placement access — please try again.');
        }
        setSubmitting(false);
      }
    } catch (err: any) {
      setError(err?.message || 'Sign-in failed — please try again');
      setSubmitting(false);
    }
  };

  return (
    <>
      <Head>
        <title>Campus TPO Portal — TiEEdu</title>
        <meta name="robots" content="noindex, nofollow" />
        <link rel="preload" href="/fonts/jakarta/plus-jakarta-sans-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </Head>

      {/* Ivory & Emerald, the same look as the student portal (owner's choice, 2026-12-10). */}
      <div className={`${pcs.root} !block`} style={{ display: 'block' }}>
      <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
        <div className="relative hidden overflow-hidden bg-[#0e3b2e] p-12 text-[#e8f2ec] lg:flex lg:flex-col">
          <LoginArt className="absolute inset-0 h-full w-full object-cover object-top" />
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#0e3b2e] via-[#0e3b2e]/85 to-transparent" />
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#0e3b2e]/70 to-transparent" />
          <div className="relative text-lg font-extrabold">TiEEdu Placement Cloud</div>
          <div className="relative mt-auto max-w-md">
            <h2 className="text-[38px] font-extrabold leading-[1.08] tracking-[-1px]" style={{ color: '#ffffff' }}>Every student&apos;s readiness, company by company.</h2>
            <p className="mt-4 text-lg text-[#cfe3d9]">Live training progress, mock results and who needs attention, for your college only.</p>
            <div className="mt-8 grid grid-cols-3 gap-3 text-sm">
              <div className="rounded-2xl bg-[#134a3a]/85 p-4 backdrop-blur-sm"><div className="text-lg font-extrabold text-[#d9c36a]">Ready</div>by company</div>
              <div className="rounded-2xl bg-[#134a3a]/85 p-4 backdrop-blur-sm"><div className="text-lg font-extrabold text-[#d9c36a]">Live</div>training</div>
              <div className="rounded-2xl bg-[#134a3a]/85 p-4 backdrop-blur-sm"><div className="text-lg font-extrabold text-[#d9c36a]">Logged</div>every view</div>
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-center bg-[#f4f5f1] px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-8 flex">
            <TieEduLogo size="sm" />
          </div>

          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#0e5e45] px-3 py-1 text-xs font-bold text-white">
              <Briefcase className="h-3.5 w-3.5 text-[#d9c36a]" /> Campus TPO
            </div>
            <h1 className="mb-1.5 text-[32px] font-extrabold leading-tight tracking-[-0.5px] text-[#10201a]">Placement portal</h1>
            <p className="mb-7 text-[15px] text-[#5c6e66]">
              For Training &amp; Placement cells, data officers and campus leadership. Your regular TiEEdu
              account works here — if your college has given you placement access.
            </p>

            {notice && (
              <div className="mb-5 px-4 py-3 rounded-xl bg-signal-soft border border-signal/30 text-brand-ink text-sm font-semibold">
                {notice}
                <div className="mt-2 flex flex-wrap gap-3">
                  <a href={mainSiteUrl('/')} suppressHydrationWarning className="inline-flex items-center gap-1 font-bold text-link">
                    Go to TiEEdu home <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    className="inline-flex items-center gap-1 font-bold text-danger hover:underline"
                  >
                    Sign in as someone else <LogOut className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="mb-5 px-4 py-3 rounded-xl bg-signal-soft border border-signal/30 text-danger text-sm font-semibold">
                {error}
              </div>
            )}

            {!notice && (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="tpo-email" className="mb-1.5 block text-[13px] font-bold text-[#33463e]">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[--text-muted] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="tpo-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tpo@college.edu"
                      className="h-12 w-full rounded-xl border border-[#cfd8d3] bg-white pl-10 pr-4 text-[15px] text-[#10201a] placeholder:text-[#8a9a92] focus:border-[#0e5e45] focus:outline-none focus:ring-2 focus:ring-[#cfe3d9]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="tpo-password" className="mb-1.5 block text-[13px] font-bold text-[#33463e]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[--text-muted] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="tpo-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-12 w-full rounded-xl border border-[#cfd8d3] bg-white pl-10 pr-4 text-[15px] text-[#10201a] placeholder:text-[#8a9a92] focus:border-[#0e5e45] focus:outline-none focus:ring-2 focus:ring-[#cfe3d9]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#0e5e45] text-[15px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      Open placement portal <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            <p className="mt-6 text-sm text-[#5c6e66]">
              Are you a student?{' '}
              <a href={mainSiteUrl('/login')} suppressHydrationWarning className="font-bold text-[#0e5e45] hover:underline">
                Sign in to TiEEdu
              </a>
            </p>
          </div>
        </div>
        </div>
      </div>
      </div>
    </>
  );
}
