import { useEffect, useRef } from 'react';
import type { NextRouter } from 'next/router';
import { API_BASE_URL } from '@/lib/assetUrl';
import { hasConsent, onConsentChange } from '@/lib/consent';

/**
 * Investor Dashboard reach + attribution (INVESTOR_DASHBOARD_PLAN.md §3, §4).
 *
 * 1. Ref code: a visitor who lands on `?ref=INV-XXXX` keeps that code for 60
 *    days in this browser, and checkout sends it so the payment is credited to
 *    the investor. The code is removed from the address bar either way.
 * 2. Page-view beacon: one anonymous count per route change — path, the
 *    referring site and UTM source on the first view of a tab session, and the
 *    ref code. No cookie, no user id.
 *
 * Both run only with Analytics consent, like every other measurement on the
 * site (lib/consent.ts). A code that arrives before consent waits in this
 * tab's sessionStorage and is kept only if consent is given.
 */

const REF_KEY = 'tieedu_inv_ref';
const PENDING_REF = 'tieedu_inv_ref_pending';
const ENTRY_KEY = 'tieedu_inv_entry';
const REF_DAYS = 60;
const REF_RE = /^INV-[A-Z0-9]{4,8}$/;
const SKIP = ['/admin', '/console', '/investor', '/hq', '/tpo', '/track', '/login', '/signup', '/api', '/_next', '/account', '/school', '/parent'];

function keepRef(code: string) {
  try {
    localStorage.setItem(REF_KEY, JSON.stringify({ code, until: Date.now() + REF_DAYS * 86_400_000 }));
  } catch {
    /* storage blocked */
  }
}

/** The investor ref code to send with an order, if one is current. */
export function currentInvestorRef(): string | undefined {
  if (typeof window === 'undefined' || !hasConsent('analytics')) return undefined;
  try {
    const raw = localStorage.getItem(REF_KEY);
    if (!raw) return undefined;
    const { code, until } = JSON.parse(raw);
    if (typeof code !== 'string' || !REF_RE.test(code) || !(until > Date.now())) {
      localStorage.removeItem(REF_KEY);
      return undefined;
    }
    return code;
  } catch {
    return undefined;
  }
}

function send(path: string, entry: boolean) {
  try {
    const body: Record<string, unknown> = { path, entry };
    if (entry) {
      body.referrer = document.referrer || '';
      body.utm = new URLSearchParams(window.location.search).get('utm_source') || '';
      body.ref = currentInvestorRef() || '';
    }
    const payload = JSON.stringify(body);
    const url = `${API_BASE_URL}/investor/beacon`;
    const blob = new Blob([payload], { type: 'application/json' });
    if (!navigator.sendBeacon || !navigator.sendBeacon(url, blob)) {
      void fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
    }
  } catch {
    /* counting is expendable */
  }
}

export function useInvestorTracking(router: NextRouter) {
  const booted = useRef(false);
  const started = useRef(false);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;

    // Take the ref code out of the URL at once, consent or not.
    const url = new URL(window.location.href);
    const ref = (url.searchParams.get('ref') || '').toUpperCase();
    if (REF_RE.test(ref)) {
      url.searchParams.delete('ref');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      try {
        sessionStorage.setItem(PENDING_REF, ref);
      } catch {
        /* ignore */
      }
    }

    const start = () => {
      if (started.current || !hasConsent('analytics')) return;
      started.current = true;
      try {
        const pending = sessionStorage.getItem(PENDING_REF);
        if (pending) {
          keepRef(pending);
          sessionStorage.removeItem(PENDING_REF);
        }
      } catch {
        /* ignore */
      }
      const path = window.location.pathname;
      let entry = false;
      try {
        entry = !sessionStorage.getItem(ENTRY_KEY);
        sessionStorage.setItem(ENTRY_KEY, '1');
      } catch {
        entry = true;
      }
      if (!SKIP.some((p) => path === p || path.startsWith(`${p}/`))) send(path, entry);
      else if (entry) {
        // The session began on a private page; let the next public page carry the source.
        try {
          sessionStorage.removeItem(ENTRY_KEY);
        } catch {
          /* ignore */
        }
      }
    };

    start();
    return onConsentChange(() => start());
  }, []);

  useEffect(() => {
    const onDone = (u: string, opts?: { shallow?: boolean }) => {
      if (opts?.shallow || !started.current || !hasConsent('analytics')) return;
      const path = u.split(/[?#]/)[0];
      if (SKIP.some((p) => path === p || path.startsWith(`${p}/`))) return;
      let entry = false;
      try {
        entry = !sessionStorage.getItem(ENTRY_KEY);
        sessionStorage.setItem(ENTRY_KEY, '1');
      } catch {
        /* ignore */
      }
      send(path, entry);
    };
    router.events.on('routeChangeComplete', onDone);
    return () => router.events.off('routeChangeComplete', onDone);
  }, [router]);
}
