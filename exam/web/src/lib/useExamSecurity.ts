import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * L1 secure mode for the exam runner (TIEEDU_EXAM_PORTAL_PLAN.md §7.1, §7.2).
 * Ported from the main site's useSecureMode, with one big change: the browser
 * only REPORTS what it sees. The server counts strikes and submits at the
 * limit, so editing this code in DevTools does not help.
 *
 * Honest limits (plan §7.2): a web page cannot see browser extensions or a
 * phone on the desk. That is what L2 (webcam) and L3 (lockdown app) are for.
 */
export function useExamSecurity({ active, level, report }: { active: boolean; level: 'L0' | 'L1' | 'L2'; report: (type: string, detail?: Record<string, unknown>) => void }) {
  const [fullscreen, setFullscreen] = useState(true);
  const reportRef = useRef(report);
  reportRef.current = report;

  const enterFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    } catch {
      /* the button is shown again */
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    const r = (type: string, detail?: Record<string, unknown>) => reportRef.current(type, detail);
    const strict = level !== 'L0';
    const block = (type: string) => (e: Event) => {
      if (strict) e.preventDefault();
      r(type);
    };
    const onCopy = block('copy');
    const onPaste = block('paste');
    const onMenu = block('context_menu');
    const onVisibility = () => document.hidden && r('focus_lost', { via: 'tab' });
    const onBlur = () => r('focus_lost', { via: 'window' });
    const onFs = () => {
      const on = !!document.fullscreenElement;
      setFullscreen(on);
      if (!on && strict) r('fullscreen_exit');
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') r('print_screen');
      if (strict && (e.ctrlKey || e.metaKey) && ['p', 's'].includes(e.key.toLowerCase())) {
        e.preventDefault();
      }
    };
    const onOffline = () => r('offline');
    const onOnline = () => r('online');
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('paste', onPaste);
    document.addEventListener('contextmenu', onMenu);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    // Second screen and an open DevTools panel are checked every few seconds.
    let lastExtended = false;
    let lastDevtools = false;
    const poll = setInterval(() => {
      const ext = (screen as Screen & { isExtended?: boolean }).isExtended;
      if (ext === true && !lastExtended) r('multi_screen', { screens: 'extended' });
      lastExtended = ext === true;
      const gap = Math.max(window.outerWidth - window.innerWidth, window.outerHeight - window.innerHeight);
      const devtools = gap > 200 && !document.fullscreenElement;
      if (devtools && !lastDevtools) r('devtools', { gap });
      lastDevtools = devtools;
    }, 4000);
    if (strict) document.body.style.userSelect = 'none';
    setFullscreen(!!document.fullscreenElement || !strict);

    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('contextmenu', onMenu);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      clearInterval(poll);
      document.body.style.userSelect = '';
    };
  }, [active, level]);

  return { fullscreen: level === 'L0' || fullscreen, enterFullscreen };
}
