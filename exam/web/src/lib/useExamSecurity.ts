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
export function useExamSecurity({ active, level, report }: { active: boolean; level: 'L0' | 'L1' | 'L2' | 'L3'; report: (type: string, detail?: Record<string, unknown>) => void }) {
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
    // L3 runs inside Safe Exam Browser, which is always full screen and locks the computer itself.
    const needFullscreen = level === 'L1' || level === 'L2';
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
      if (!on && needFullscreen) r('fullscreen_exit');
    };
    const inField = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') r('print_screen');
      if (!strict) return;
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      // Developer tools and page source
      if (k === 'f12' || (mod && e.shiftKey && ['i', 'j', 'c'].includes(k)) || (mod && e.altKey && ['i', 'j', 'c'].includes(k)) || (mod && k === 'u')) {
        e.preventDefault();
        r('devtools', { via: 'shortcut', key: e.key });
        return;
      }
      // Copy, cut, paste, print, save, find, select all (select all still works inside your own answer box)
      if (mod && ['c', 'x', 'v', 'p', 's', 'f', 'g'].includes(k)) {
        e.preventDefault();
        if (k === 'c' || k === 'x') r('copy', { via: 'shortcut' });
        if (k === 'v') r('paste', { via: 'shortcut' });
      }
      if (mod && k === 'a' && !inField(e.target)) e.preventDefault();
      if (e.shiftKey && k === 'insert') {
        e.preventDefault();
        r('paste', { via: 'shift+insert' });
      }
    };
    // Dragging text in from another window is a paste too.
    const onDrop = (e: DragEvent) => {
      if (!strict) return;
      e.preventDefault();
      r('paste', { via: 'drop' });
    };
    const onDragStart = (e: DragEvent) => strict && e.preventDefault();
    const onBeforeInput = (e: Event) => {
      const t = (e as InputEvent).inputType;
      if (strict && (t === 'insertFromPaste' || t === 'insertFromDrop' || t === 'insertFromPasteAsQuotation')) {
        e.preventDefault();
        r('paste', { via: t });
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
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('drop', onDrop, true);
    document.addEventListener('dragstart', onDragStart, true);
    document.addEventListener('beforeinput', onBeforeInput, true);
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
    setFullscreen(!!document.fullscreenElement || !needFullscreen);

    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('contextmenu', onMenu);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('drop', onDrop, true);
      document.removeEventListener('dragstart', onDragStart, true);
      document.removeEventListener('beforeinput', onBeforeInput, true);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      clearInterval(poll);
      document.body.style.userSelect = '';
    };
  }, [active, level]);

  return { fullscreen: level === 'L0' || level === 'L3' || fullscreen, enterFullscreen };
}
