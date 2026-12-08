import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Printer } from 'lucide-react';
import { CARD_STYLE, MISSIONS, ROLE_BADGES, agentCards, conceptOf, getUnit, lessonFor, notesFor, type Lesson, type Unit } from '@/lib/agentkit';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { AnswerKey } from '@/components/teach/AnswerKey';
import { SchoolReportView } from '@/components/teach/SchoolReportView';
import { parentCards, schoolReport, type SchoolReport } from '@/lib/classroom/api';

/**
 * /teach/print/[kind]: printables for A4 (phase 4 part 2).
 *   ?m=<mission>  lesson · workbook · exit
 *   ?u=<unit>     answers · cards · board · badges · guide
 *   ?c=<class>    parents (parent cards: code + QR)
 *   ?s=<school>   school (the principal's report, aggregates only)
 * Everything a child reads is in English and Hindi.
 */

const CSS = `
.pr{max-width:210mm;margin:0 auto;padding:12mm;background:#fff;color:#1b1b1b;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:13px;line-height:1.45}
.pr h1{font-size:24px;font-weight:800;margin:0 0 4px;color:#1b1b1b}.pr h2{font-size:16px;font-weight:800;margin:14px 0 6px;color:#1b1b1b}.pr h3{font-size:14px;font-weight:700;margin:8px 0 4px;color:#1b1b1b}
.pr .muted{color:#555}.pr ul,.pr ol{margin:0;padding-left:18px}.pr .row{display:grid;gap:10px}.pr .two{grid-template-columns:1fr 1fr}.pr .three{grid-template-columns:1fr 1fr 1fr}
.pr .box{border:1.5px solid #333;border-radius:10px;padding:8px 10px}.pr .dash{border:1.5px dashed #777;border-radius:10px;padding:8px 10px;break-inside:avoid}
.pr .line{border-bottom:1.5px solid #999;height:26px}.pr .hi{color:#444}.pr .tag{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;background:#f2efe8}
.pr .card{border:2px solid #333;border-radius:12px;overflow:hidden;break-inside:avoid;min-height:62mm;display:flex;flex-direction:column}
.pr .card .band{color:#fff;font-weight:800;padding:4px 10px;font-size:13px;letter-spacing:.05em}.pr .card .body{padding:8px 10px;flex:1;display:flex;flex-direction:column;gap:4px}
.pr .room{border:3px solid #333;border-radius:14px;padding:10px;min-height:105mm;display:flex;flex-direction:column;gap:8px}
.pr .room .items{font-size:22px;display:flex;flex-wrap:wrap;gap:10px}.pr .badge{border:2px solid #333;border-radius:50%;width:62mm;height:62mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8mm;break-inside:avoid;margin:auto}
.pr table{border-collapse:collapse;width:100%}.pr td,.pr th{border:1px solid #999;padding:4px 6px;text-align:left;vertical-align:top}
.pr .page{break-after:page}
.pr .qr svg{width:100%!important;height:100%!important;display:block}
@page{size:A4;margin:10mm}
@media print{.no-print{display:none!important}body{background:#fff!important}.pr{padding:0;max-width:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;

const Bi = ({ en, hi }: { en: string; hi?: string }) => (
  <>
    {en}
    {hi && hi !== en && <span className="hi"> · {hi}</span>}
  </>
);

function LessonSheet({ l }: { l: Lesson }) {
  return (
    <>
      <p className="muted">
        {l.unit.title.en} · Lesson {l.number} of {l.unit.missions.length} · {l.unit.grades} · 40 minutes
      </p>
      <h1>{l.mission.title}</h1>
      <p>
        <b>New idea: {l.concept}.</b> {l.notes.bigIdea}
      </p>
      <div className="row two">
        <div className="box">
          <h3>Goal</h3>
          <ul>{l.goals.map((g) => <li key={g.en}>{g.en}</li>)}</ul>
          <h3>Safety</h3>
          <ul>{l.safety.length ? l.safety.map((s) => <li key={s.en}>{s.en}</li>) : <li>None in this mission.</li>}</ul>
        </div>
        <div className="box">
          <h3>Words to know</h3>
          <p>{l.notes.vocabulary.join(', ')}</p>
          <h3>You need</h3>
          <ul>{l.materials.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      </div>
      <h2>Plan</h2>
      <table>
        <tbody>
          {l.sections.map((s) => (
            <tr key={s.title}>
              <th style={{ width: '22%' }}>
                {s.title}
                <br />
                <span className="muted">{s.minutes} min</span>
              </th>
              <td>
                <ul>{s.teacher.map((t) => <li key={t}>{t}</li>)}</ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Answer key</h2>
      <AnswerKey lines={l.answerKey} dark={false} />
      <h2>For fast finishers</h2>
      <ul>{l.extension.map((x) => <li key={x}>{x}</li>)}</ul>
    </>
  );
}

function Workbook({ l }: { l: Lesson }) {
  const m = l.mission;
  return (
    <>
      <div className="row two">
        <div>
          Name · नाम: <span className="line" style={{ display: 'inline-block', width: '60%' }} />
        </div>
        <div>
          Class · कक्षा: <span className="line" style={{ display: 'inline-block', width: '50%' }} />
        </div>
      </div>
      <h1>
        <Bi en={m.title} hi={m.hi?.title} />
      </h1>
      <p>
        <Bi en={m.story?.en || m.pitch} hi={m.story?.hi || m.hi?.pitch} />
      </p>
      <div className="box">
        <b>🎯 Goal · लक्ष्य:</b>{' '}
        {l.goals.map((g) => (
          <span key={g.en}>
            <Bi en={g.en} hi={g.hi} />.{' '}
          </span>
        ))}
      </div>
      <h2>Plan your agent before you build · बनाने से पहले योजना बनाओ</h2>
      <div className="row" style={{ gap: 8 }}>
        <div className="box" style={{ borderColor: CARD_STYLE.when.color, borderWidth: 3 }}>
          <b>WHEN · जब</b>
          <div className="line" />
        </div>
        <div className="box" style={{ borderColor: CARD_STYLE.tool.color, borderWidth: 3 }}>
          <b>DO, in order · क्रम से करो</b>
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} style={{ display: 'flex', gap: 8, alignItems: 'end' }}>
              <span>{n}.</span>
              <div className="line" style={{ flex: 1 }} />
            </div>
          ))}
        </div>
        <div className="box" style={{ borderColor: CARD_STYLE.shield.color, borderWidth: 3 }}>
          <b>🛡 SHIELD: never… · ढाल: कभी नहीं…</b>
          <div className="line" />
        </div>
      </div>
      <h2>My stars · मेरे स्टार</h2>
      <p>☐ ⭐ The goal is met · लक्ष्य पूरा &nbsp; ☐ ⭐ Safe · सुरक्षित &nbsp; ☐ ⭐ {m.par} steps or fewer · {m.par} या कम कदम</p>
      <h2>Think · सोचो</h2>
      <p>
        <Bi en={l.notes.exit.q.en} hi={l.notes.exit.q.hi} />
      </p>
      <div>
        {l.notes.exit.options.map((o, j) => (
          <div key={o.en}>
            ◯ {String.fromCharCode(65 + j)}. <Bi en={o.en} hi={o.hi} />
          </div>
        ))}
      </div>
    </>
  );
}

function ExitSlips({ l }: { l: Lesson }) {
  const e = l.notes.exit;
  return (
    <>
      <p className="muted no-print">Cut along the dashed lines. Answer key: {String.fromCharCode(65 + e.answer)} ({e.options[e.answer].en}). {e.why}</p>
      <div className="row two">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="dash">
            <b>{l.mission.title}</b> · Name: ____________
            <p style={{ margin: '4px 0' }}>
              <Bi en={e.q.en} hi={e.q.hi} />
            </p>
            {e.options.map((o, j) => (
              <div key={o.en}>
                ◯ {String.fromCharCode(65 + j)}. <Bi en={o.en} hi={o.hi} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function Cards({ u }: { u: Unit }) {
  return (
    <>
      <h1>Agent Cards · {u.title.en}</h1>
      <p className="muted">Cut out the cards. Lay a yellow WHEN card first, then the cards under it in order. Red SHIELD cards sit to the side and stop any step that breaks them. Print 2 sets per group.</p>
      <div className="row three">
        {agentCards(u.id).map((c, i) => (
          <div key={i} className="card">
            <div className="band" style={{ background: CARD_STYLE[c.kind].color }}>
              {CARD_STYLE[c.kind].name.en} · {CARD_STYLE[c.kind].name.hi}
            </div>
            <div className="body">
              <b style={{ fontSize: 17 }}>{c.title.en}</b>
              {c.title.hi !== c.title.en && <span className="hi" style={{ fontSize: 15 }}>{c.title.hi}</span>}
              <span className="muted" style={{ marginTop: 'auto', fontSize: 11 }}>{c.body.en}</span>
            </div>
          </div>
        ))}
        {['say …', 'remember …', 'WHEN …'].map((t) => (
          <div key={t} className="card">
            <div className="band" style={{ background: '#777' }}>BLANK · खाली</div>
            <div className="body">
              <b>Write your own:</b>
              <div className="line" />
              <div className="line" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Board({ u }: { u: Unit }) {
  return (
    <>
      <h1>
        <Bi en={u.board.title.en} hi={u.board.title.hi} />
      </h1>
      <div className="row two">
        {u.board.cells.map((c) => (
          <div key={c.name.en} className="room">
            <b style={{ fontSize: 20 }}>
              <Bi en={c.name.en} hi={c.name.hi} />
            </b>
            <div className="items">
              {c.items.map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="muted">{u.board.note}</p>
    </>
  );
}

function Badges() {
  return (
    <>
      <h1>Role badges · भूमिका बैज</h1>
      <p className="muted">Cut out one set per group. Swap roles every round.</p>
      <div className="row two">
        {ROLE_BADGES.map((b) => (
          <div key={b.id} className="badge">
            <span style={{ fontSize: 48 }}>{b.emoji}</span>
            <b style={{ fontSize: 20 }}>{b.title.en}</b>
            <span className="hi" style={{ fontSize: 16 }}>{b.title.hi}</span>
            <span style={{ fontSize: 11, marginTop: 6 }}>{b.job.en}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Guide({ u }: { u: Unit }) {
  const a = u.unplugged;
  return (
    <>
      <p className="muted">
        Teacher guide · {u.band} · {u.grades}
      </p>
      <h1>{u.title.en}</h1>
      <p>{u.overview}</p>
      <h2>Children will</h2>
      <ul>{u.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
      <h2>Curriculum links (draft)</h2>
      <ul>{u.standards.map((o) => <li key={o}>{o}</li>)}</ul>
      <h2>
        Unplugged activity: {a.title} ({a.minutes} min)
      </h2>
      <h3>Set up</h3>
      <ol>{a.setup.map((x) => <li key={x}>{x}</li>)}</ol>
      <h3>Play</h3>
      <ol>{a.play.map((x) => <li key={x}>{x}</li>)}</ol>
      <h3>Talk about it</h3>
      <ul>{a.debrief.map((x) => <li key={x}>{x}</li>)}</ul>
      <h2>Lessons</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Mission</th>
            <th>Idea</th>
            <th>Warm-up (no screens)</th>
          </tr>
        </thead>
        <tbody>
          {u.missions.map((id, i) => {
            const m = MISSIONS.find((x) => x.id === id)!;
            return (
              <tr key={id}>
                <td>{i + 1}</td>
                <td>{m.title}</td>
                <td>{conceptOf(m)}</td>
                <td>{notesFor(m).warmUp}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

function Answers({ u }: { u: Unit }) {
  return (
    <>
      <h1>Answer keys · {u.title.en}</h1>
      <p className="muted">One three-star solution per mission. Any agent that meets the goal safely is right.</p>
      {u.missions.map((id, i) => {
        const l = lessonFor(id)!;
        return (
          <div key={id} style={{ breakInside: 'avoid', marginBottom: 10 }}>
            <h2>
              {i + 1}. {l.mission.title} <span className="tag">{l.concept}</span>
            </h2>
            <AnswerKey lines={l.answerKey} dark={false} />
            <p className="muted">
              Exit ticket: {String.fromCharCode(65 + l.notes.exit.answer)} ({l.notes.exit.options[l.notes.exit.answer].en})
            </p>
          </div>
        );
      })}
    </>
  );
}

function useLoad<T>(fn: (() => Promise<T>) | null) {
  const [v, setV] = useState<T | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!fn) return;
    fn().then(setV, (e) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { v, err };
}

function ParentCardsSheet({ classId }: { classId: string }) {
  const { v, err } = useLoad(() => parentCards(classId));
  if (err) return <p>{err}</p>;
  if (!v) return <p className="muted">Loading…</p>;
  return (
    <>
      <p className="muted no-print">Cut along the dashed lines and send one card home with each child. Keep the code private: anyone with it can see that child&apos;s progress and change consent. If a card is lost, use &quot;New parent code&quot; on the Students page.</p>
      <div className="row two">
        {v.cards.map((c) => (
          <div key={c.code} className="dash" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {/* The SVG comes from our own server's QR encoder. */}
            <div className="qr" style={{ width: 104, height: 104, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: c.qr_svg }} />
            <div>
              <div style={{ fontSize: 11 }}>
                TiEEdu Agent Playground · {v.class_name} · For the parent of
              </div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{c.name}</div>
              <div style={{ fontSize: 11 }}>Scan, or go to tieedu.in/playground/parent and type:</div>
              <div style={{ fontFamily: 'monospace', fontSize: 18, fontWeight: 800, letterSpacing: 2 }}>{c.code}</div>
              <div style={{ fontSize: 10 }} className="hi">
                स्कैन करें या tieedu.in/playground/parent पर कोड डालें। प्रगति देखें और असली AI दिमाग के लिए सहमति दें।
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function SchoolSheet({ schoolId }: { schoolId: string }) {
  const { v, err } = useLoad<SchoolReport>(() => schoolReport(schoolId));
  if (err) return <p>{err}</p>;
  if (!v) return <p className="muted">Loading…</p>;
  return (
    <>
      <p className="muted">Agent Playground · school report</p>
      <h1>
        {v.school.name}
        {v.school.city ? `, ${v.school.city}` : ''}
      </h1>
      <SchoolReportView r={v} print />
    </>
  );
}

const TITLES: Record<string, string> = { lesson: 'Lesson plan', workbook: 'Workbook page', exit: 'Exit tickets', answers: 'Answer keys', cards: 'Agent Cards', board: 'World board', badges: 'Role badges', guide: 'Teacher guide', parents: 'Parent cards', school: 'School report' };

function Printable({ kind, m, u, c, sc }: { kind: string; m: string; u: string; c: string; sc: string }) {
  const lesson = m ? lessonFor(m) : null;
  const unit = getUnit(u) || lesson?.unit || null;
  let body: React.ReactNode = null;
  if (lesson && kind === 'lesson') body = <LessonSheet l={lesson} />;
  else if (lesson && kind === 'workbook') body = <Workbook l={lesson} />;
  else if (lesson && kind === 'exit') body = <ExitSlips l={lesson} />;
  else if (unit && kind === 'answers') body = <Answers u={unit} />;
  else if (unit && kind === 'cards') body = <Cards u={unit} />;
  else if (unit && kind === 'board') body = <Board u={unit} />;
  else if (unit && kind === 'badges') body = <Badges />;
  else if (unit && kind === 'guide') body = <Guide u={unit} />;
  else if (c && kind === 'parents') body = <ParentCardsSheet classId={c} />;
  else if (sc && kind === 'school') body = <SchoolSheet schoolId={sc} />;
  return (
    <div style={{ background: '#e9e6df', minHeight: '100dvh' }}>
      <Head>
        <title>{`${TITLES[kind] || 'Printable'}${lesson ? ` · ${lesson.mission.title}` : unit ? ` · ${unit.title.en}` : ''} | TiEEdu`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <style>{CSS}</style>
      <div className="no-print sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-card px-4 py-2">
        <Link href={lesson ? `/teach/lessons/${lesson.mission.id}` : c ? `/teach/${c}` : sc ? `/principal/${sc}` : '/teach/lessons'} className="inline-flex items-center gap-1 text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </Link>
        <span className="text-sm font-bold text-heading">{TITLES[kind] || 'Printable'}</span>
        {body && (
          <button type="button" onClick={() => window.print()} className="ml-auto inline-flex items-center gap-1 rounded-xl bg-heading px-4 py-2 text-sm font-bold text-card">
            <Printer className="h-4 w-4" aria-hidden /> Print
          </button>
        )}
      </div>
      <article className="pr">{body || <p>This printable does not exist. Go back to the lessons.</p>}</article>
    </div>
  );
}

export default function PrintPage() {
  const router = useRouter();
  if (!router.isReady) return null;
  const q = router.query;
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  return (
    <RequireAuth>
      <Printable kind={s(q.kind)} m={s(q.m)} u={s(q.u)} c={s(q.c)} sc={s(q.s)} />
    </RequireAuth>
  );
}
