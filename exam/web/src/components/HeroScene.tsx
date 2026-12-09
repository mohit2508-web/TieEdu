import { useEffect, useRef } from 'react';
import { CloudCheck, Eye, ReceiptText, Users } from 'lucide-react';

/**
 * The home page's live product scene (decorative, aria-hidden): a glass exam
 * card where a cursor answers questions, with floating cards for the camera
 * check, live count, two-person approval and the receipt. The timeline runs
 * by changing classes on the static markup; it stops when the component
 * unmounts. With "reduce motion" it shows one still frame.
 */
const QS = [
  { n: 7, q: 'A train covers 120 km in 2 hours. What is its average speed?', o: ['40 km/h', '60 km/h', '80 km/h', '120 km/h'], a: 1 },
  { n: 8, q: 'Which data structure works as “first in, first out”?', o: ['Stack', 'Queue', 'Tree', 'Graph'], a: 1 },
  { n: 9, q: 'What is 15% of 200?', o: ['15', '20', '30', '45'], a: 2 },
];
const MESH = [[46, 34], [54, 34], [50, 44], [44, 52], [56, 52], [50, 58], [40, 42], [60, 42]];

function paneHtml(i: number, cls = '') {
  const d = QS[i % QS.length];
  const tick = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  return `<div class="hs-pane ${cls}"><div class="hs-qn">Question ${d.n} of 30</div><div class="hs-qt">${d.q}</div>${d.o.map((o, j) => `<div class="hs-opt"><span class="hs-k">${'ABCD'[j]}</span>${o}<span class="hs-tick">${tick}</span></div>`).join('')}</div>`;
}

export default function HeroScene() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sc = root.current;
    if (!sc) return;
    let alive = true;
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((r) => timers.push(window.setTimeout(r, ms)));
    const $ = <T extends HTMLElement>(q: string) => sc.querySelector(q) as T;
    const layers = [...sc.querySelectorAll<HTMLElement>('[data-depth]')];
    const onMove = (e: MouseEvent) => {
      const r = sc.getBoundingClientRect();
      const dx = (e.clientX - r.left) / r.width - 0.5;
      const dy = (e.clientY - r.top) / r.height - 0.5;
      layers.forEach((l) => {
        const d = Number(l.dataset.depth);
        l.style.transform = `translate3d(${-dx * d}px, ${-dy * d}px, 0) rotateY(${dx * 6}deg) rotateX(${-dy * 5}deg)`;
      });
    };
    const onLeave = () => layers.forEach((l) => (l.style.transform = ''));
    const cam = $('.hs-cam'), live = $('.hs-live'), appr = $('.hs-appr'), rec = $('.hs-rec'), cur = $('.hs-cursor');
    const save = $('.hs-save'), bar = $('.hs-prog i'), done = $('.hs-done'), hash = $('.hs-hash'), liveEl = $('[data-live]'), timer = $('[data-timer]');
    const dots = [...sc.querySelectorAll<HTMLElement>('.hs-dots i')];
    const bars = [...sc.querySelectorAll<HTMLElement>('.hs-bars i')];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    [live, cam, appr].forEach((x) => x.classList.add('show'));
    liveEl.textContent = '312';
    bars.forEach((b, i) => (b.style.height = `${30 + ((i * 37) % 60)}%`));
    if (reduce) {
      cam.classList.add('ok');
      sc.querySelector('.hs-pane .hs-opt:nth-of-type(2)')?.classList.add('on');
      return;
    }
    sc.addEventListener('mousemove', onMove);
    sc.addEventListener('mouseleave', onLeave);

    // Pause everything while the scene is off screen or the tab is in the background.
    let onScreen = true;
    let resume: (() => void) | null = null;
    const visible = () => onScreen && document.visibilityState === 'visible';
    const update = () => {
      if (visible() && resume) {
        resume();
        resume = null;
      }
    };
    const gate = () => (visible() ? Promise.resolve() : new Promise<void>((r) => (resume = r)));
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      update();
    });
    io.observe(sc);
    document.addEventListener('visibilitychange', update);

    let secs = 1458;
    const clock = window.setInterval(() => {
      if (!visible()) return;
      secs = Math.max(0, secs - 1);
      timer.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    }, 1000);
    let liveN = 312;
    const countTo = (to: number) => {
      const from = liveN, t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / 900);
        liveN = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
        liveEl.textContent = liveN.toLocaleString('en-IN');
        if (p < 1 && alive) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const bump = () => {
      bars.forEach((b) => (b.style.height = `${20 + Math.random() * 80}%`));
      countTo(280 + Math.floor(Math.random() * 60));
    };
    const pulse = window.setInterval(() => visible() && bump(), 2600);
    const at = (el: HTMLElement, dx: number, dy: number) => {
      let x = 0, y = 0, e: HTMLElement | null = el;
      while (e && e !== sc) {
        x += e.offsetLeft;
        y += e.offsetTop;
        e = e.offsetParent as HTMLElement | null;
      }
      cur.style.transform = `translate(${x + dx}px, ${y + dy}px)`;
    };
    const setDots = (n: number) => dots.forEach((x, i) => {
      x.classList.toggle('a', i < n);
      x.classList.toggle('now', i === n);
    });

    (async () => {
      cur.style.transform = 'translate(520px, 520px)';
      let qi = 0, answered = 6;
      await wait(1400);
      while (alive) {
        await gate();
        if (!alive) return;
        const pane = sc.querySelector<HTMLElement>('.hs-pane:not(.out)')!;
        const opt = pane.querySelectorAll<HTMLElement>('.hs-opt')[QS[qi % QS.length].a];
        at(opt, 150, 18);
        await wait(1050);
        if (!alive) return;
        cur.classList.add('press');
        const rp = document.createElement('span');
        rp.className = 'hs-rip';
        rp.style.left = '135px';
        rp.style.top = '22px';
        opt.appendChild(rp);
        opt.classList.add('on');
        save.classList.add('busy');
        save.querySelector('.t')!.textContent = 'Saving…';
        await wait(160);
        cur.classList.remove('press');
        await wait(700);
        if (!alive) return;
        save.classList.remove('busy');
        save.querySelector('.t')!.textContent = 'All answers saved';
        answered++;
        setDots(answered);
        bar.style.width = `${20 + answered * 7}%`;
        if (qi % 3 === 0) {
          await wait(400);
          cam.classList.add('ok');
          cam.querySelector('.st span')!.textContent = 'Face visible · 1 person';
        }
        if (qi % 3 === 1) {
          await wait(300);
          appr.classList.add('ok');
          appr.querySelector('.ok2 span')!.textContent = 'Approved by two people';
        }
        await wait(1100);
        if (!alive) return;
        if (qi % 3 === 2) {
          cur.style.transform = 'translate(520px, 520px)';
          done.classList.add('show');
          await wait(900);
          rec.classList.add('show');
          const h = '43fd d079 4423 b2e1 9c0a';
          for (let k = 1; k <= h.length; k++) {
            hash.textContent = h.slice(0, k);
            await wait(40);
            if (!alive) return;
          }
          await wait(2600);
          if (!alive) return;
          rec.classList.remove('show');
          hash.textContent = '';
          done.classList.remove('show');
          cam.classList.remove('ok');
          cam.querySelector('.st span')!.textContent = 'Scanning…';
          appr.classList.remove('ok');
          appr.querySelector('.ok2 span')!.textContent = 'Waiting for a second person';
          answered = 6;
          setDots(answered);
          bar.style.width = '20%';
          await wait(400);
        }
        qi++;
        const wrap = $('.hs-q');
        wrap.insertAdjacentHTML('afterbegin', paneHtml(qi, 'in'));
        const incoming = wrap.querySelector<HTMLElement>('.hs-pane.in')!;
        pane.classList.add('out');
        requestAnimationFrame(() => requestAnimationFrame(() => incoming.classList.remove('in')));
        await wait(720);
        pane.remove();
        await wait(250);
      }
    })();

    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      clearInterval(clock);
      clearInterval(pulse);
      sc.removeEventListener('mousemove', onMove);
      sc.removeEventListener('mouseleave', onLeave);
      io.disconnect();
      document.removeEventListener('visibilitychange', update);
      resume?.();
    };
  }, []);

  return (
    <div ref={root} className="hs" aria-hidden>
      <div className="hs-layer" data-depth="22">
        <div className="hs-main brass-edge">
          <div className="hs-in">
            <div className="hs-top">
              <div>
                <small>GRADUATE HIRING · ROUND 1</small>
                <b>Aptitude and reasoning</b>
              </div>
              <span className="hs-timer" data-timer>
                24:18
              </span>
            </div>
            <div className="hs-prog">
              <i />
            </div>
            <div className="hs-q" dangerouslySetInnerHTML={{ __html: paneHtml(0) }} />
            <div className="hs-done">
              <div className="hs-ring">
                <svg viewBox="0 0 80 80" fill="none">
                  <circle cx="40" cy="40" r="35" stroke="#7FD1A2" strokeWidth="3" strokeLinecap="round" transform="rotate(-90 40 40)" />
                  <path d="m27 41 9 9 17-19" stroke="#7FD1A2" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <b>Submitted</b>
              <span>All 30 answers received</span>
            </div>
            <div className="hs-foot">
              <span className="hs-save">
                <CloudCheck className="h-3.5 w-3.5" />
                <span className="sp" />
                <span className="t">All answers saved</span>
              </span>
              <span className="hs-dots">
                {Array.from({ length: 10 }, (_, i) => (
                  <i key={i} className={`${i < 6 ? 'a' : ''} ${i === 6 ? 'now' : ''}`} />
                ))}
              </span>
            </div>
          </div>
        </div>
        <svg className="hs-cursor" viewBox="0 0 24 24">
          <path d="M4 2l15 9-6.5 1.6L9 19z" fill="#fff" stroke="#081325" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="hs-layer" data-depth="36">
        <div className="glass hs-sat hs-cam">
          <div className="lbl">Camera check</div>
          <div className="feed">
            <svg className="p" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            <div className="mesh">
              {MESH.map(([x, y], k) => (
                <i key={k} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${k * 120}ms` }} />
              ))}
            </div>
            <div className="sweep" />
          </div>
          <div className="st">
            <Eye className="h-3.5 w-3.5" />
            <span>Scanning…</span>
          </div>
        </div>
        <div className="glass hs-sat hs-live">
          <div className="lbl">Live now</div>
          <div className="big">
            <span data-live>0</span>
            <small>
              <span className="pd" />
              in exams
            </small>
          </div>
          <div className="hs-bars">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        </div>
        <div className="glass hs-sat hs-appr">
          <div className="lbl">Result release</div>
          <div className="row">
            <span className="av" style={{ background: '#E9C27A' }}>
              PS
            </span>
            <span className="ln">
              <i />
            </span>
            <span className="av" style={{ background: '#7FD1A2' }}>
              AK
            </span>
          </div>
          <div className="ok2">
            <Users className="h-3.5 w-3.5" />
            <span>Waiting for a second person</span>
          </div>
        </div>
        <div className="glass hs-sat hs-rec">
          <span className="ic">
            <ReceiptText className="h-4 w-4" />
          </span>
          <div>
            <b>Receipt issued</b>
            <div className="hs-hash" />
          </div>
        </div>
      </div>
    </div>
  );
}
