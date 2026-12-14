import React from 'react';

/** Splits text into speakable chunks (browsers cut very long utterances short). */
export function speechChunks(text: string): string[] {
  const parts = text.replace(/\s+/g, ' ').match(/[^.!?।]+[.!?।]?/g) || [];
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length > 220) {
      if (cur) out.push(cur.trim());
      cur = p;
    } else cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export type SpeakState = 'idle' | 'playing' | 'paused';

/**
 * Read the lesson aloud with the browser's own speech (no cost, nothing sent
 * anywhere). Reads the text inside `area`, chunk by chunk.
 */
export function useReadAloud(area: React.RefObject<HTMLElement>, rate: number) {
  const [state, setState] = React.useState<SpeakState>('idle');
  const queue = React.useRef<string[]>([]);
  const [supported, setSupported] = React.useState(false);

  React.useEffect(() => {
    const ok = typeof window !== 'undefined' && 'speechSynthesis' in window;
    setSupported(ok);
    return () => {
      if (ok) window.speechSynthesis.cancel();
    };
  }, []);

  const speakNext = React.useCallback(() => {
    const text = queue.current.shift();
    if (!text) {
      setState('idle');
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    u.lang = document.documentElement.lang || 'en-IN';
    u.onend = () => speakNext();
    u.onerror = () => setState('idle');
    window.speechSynthesis.speak(u);
  }, [rate]);

  const play = React.useCallback(() => {
    if (!supported || !area.current) return;
    if (state === 'paused') {
      window.speechSynthesis.resume();
      setState('playing');
      return;
    }
    window.speechSynthesis.cancel();
    queue.current = speechChunks(area.current.innerText || '');
    setState('playing');
    speakNext();
  }, [supported, area, state, speakNext]);

  const pause = React.useCallback(() => {
    window.speechSynthesis.pause();
    setState('paused');
  }, []);

  const stop = React.useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
    queue.current = [];
    setState('idle');
  }, [supported]);

  return { supported, state, play, pause, stop };
}
