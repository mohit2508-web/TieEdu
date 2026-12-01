import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Award, CheckCircle2, Circle, Download, ExternalLink, GraduationCap } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { MAKER_CHECK, MAKER_CERT, getMission } from '@/lib/agentkit';
import { useLabAccount } from '@/lib/agentlab/account';
import { downloadMakerCert, getMakerCert, issueMakerCert, takeMakerCheck, type MakerCertStatus, type MakerCheckResult } from '@/lib/agentlab/certificate';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * /agent-lab/certificate (Maker band, R4): earn the signed Maker Certificate
 * by building (all Help Desk missions with 3 stars), testing (a passed Test
 * Bench) and the Maker Check (10 questions, 8 to pass).
 */

const T = {
  en: {
    kicker: 'Maker Certificate',
    title: 'Earn your Maker Certificate',
    sub: 'A real, signed certificate that anyone can check with its QR code. You earn it by building a knowledge agent, testing it, and showing you understand the ideas.',
    step1: 'Build',
    step1Sub: (d: number, t: number) => `Every School Help Desk mission with 3 stars (${d} of ${t})`,
    step2: 'Test',
    step2Sub: 'Pass a Test Bench in any Help Desk mission (5 tests, one your agent should not know)',
    step3: 'Maker Check',
    step3Sub: `${MAKER_CHECK.length} questions about the ideas. ${MAKER_CERT.checkPass} right to pass. Try as often as you like.`,
    go: 'Go',
    missing: 'Still to do',
    start: 'Start the Maker Check',
    submit: 'Check my answers',
    score: (s: number, t: number) => `${s} of ${t} right`,
    passed: 'Passed!',
    again: `Not yet. You need ${MAKER_CERT.checkPass}. Read the wrong ones again and retry.`,
    nameTitle: 'Your name on the certificate',
    nameSub: 'Write it in English letters, the way it should be printed. On the public check page, learners under 18 show only their first name and an initial.',
    issue: 'Get my certificate',
    issued: 'Your certificate',
    download: 'Download PDF',
    verify: 'Open the check page',
    serial: 'Certificate ID',
    signIn: 'Sign in to earn your certificate',
    passport: 'Make your Lab Passport first.',
    grownUp: 'A grown-up says yes first. Open your Passport to send them a link.',
    open: 'Open my Passport',
    xp: (n: number) => `+${n} XP`,
  },
  hi: {
    kicker: 'मेकर सर्टिफ़िकेट',
    title: 'अपना मेकर सर्टिफ़िकेट कमाओ',
    sub: 'एक असली, साइन किया हुआ सर्टिफ़िकेट जिसे कोई भी QR कोड से जाँच सकता है। नॉलेज एजेंट बनाकर, उसे टेस्ट करके, और विचार समझकर इसे कमाओ।',
    step1: 'बनाओ',
    step1Sub: (d: number, t: number) => `स्कूल हेल्प डेस्क के हर मिशन में 3 स्टार (${t} में से ${d})`,
    step2: 'टेस्ट करो',
    step2Sub: 'किसी भी हेल्प डेस्क मिशन में टेस्ट बेंच पास करो (5 टेस्ट, एक ऐसा जो एजेंट को नहीं पता होना चाहिए)',
    step3: 'मेकर चेक',
    step3Sub: `विचारों पर ${MAKER_CHECK.length} सवाल। पास के लिए ${MAKER_CERT.checkPass} सही। जितनी बार चाहो कोशिश करो।`,
    go: 'चलो',
    missing: 'अभी बाकी',
    start: 'मेकर चेक शुरू करो',
    submit: 'मेरे जवाब जाँचो',
    score: (s: number, t: number) => `${t} में से ${s} सही`,
    passed: 'पास!',
    again: `अभी नहीं। ${MAKER_CERT.checkPass} चाहिए। गलत वाले फिर से पढ़ो और दोबारा कोशिश करो।`,
    nameTitle: 'सर्टिफ़िकेट पर तुम्हारा नाम',
    nameSub: 'अंग्रेज़ी अक्षरों में लिखो, जैसे छपना चाहिए। सार्वजनिक जाँच पेज पर 18 से कम उम्र वालों का सिर्फ़ पहला नाम और एक अक्षर दिखता है।',
    issue: 'मेरा सर्टिफ़िकेट दो',
    issued: 'तुम्हारा सर्टिफ़िकेट',
    download: 'PDF डाउनलोड करो',
    verify: 'जाँच पेज खोलो',
    serial: 'सर्टिफ़िकेट ID',
    signIn: 'सर्टिफ़िकेट कमाने के लिए साइन इन करो',
    passport: 'पहले अपना लैब पासपोर्ट बनाओ।',
    grownUp: 'पहले कोई बड़ा हाँ कहे। उन्हें लिंक भेजने के लिए पासपोर्ट खोलो।',
    open: 'मेरा पासपोर्ट खोलो',
    xp: (n: number) => `+${n} XP`,
  },
};

export default function MakerCertificatePage() {
  const { me, state } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [status, setStatus] = useState<MakerCertStatus | null>(null);
  const [quiz, setQuiz] = useState(false);
  const [answers, setAnswers] = useState<number[]>(() => MAKER_CHECK.map(() => -1));
  const [result, setResult] = useState<MakerCheckResult | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [gain, setGain] = useState(0);
  const allowed = !!me?.profile.display_name && !!me.can_share;

  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (state === 'ready' && me?.profile.display_name) getMakerCert().then(setStatus, (e) => setErr(e.message));
  }, [state, me?.profile.display_name]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const check = () =>
    act(async () => {
      const r = await takeMakerCheck(answers);
      setResult(r);
      setGain((g) => g + r.xp_gained);
      if (r.passed) setStatus(await getMakerCert());
    });
  const issue = () =>
    act(async () => {
      const r = await issueMakerCert(name);
      setGain((g) => g + r.xp_gained);
      setStatus(await getMakerCert());
    });

  const steps = status
    ? [
        { done: status.missions.done === status.missions.total, title: t.step1, sub: t.step1Sub(status.missions.done, status.missions.total), href: '/playground#world-helpdesk' },
        { done: status.bench, title: t.step2, sub: t.step2Sub, href: `/playground/m/${status.missions.missing[0] || MAKER_CERT.missions[0]}` },
        { done: status.check, title: t.step3, sub: t.step3Sub, href: '' },
      ]
    : [];

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Maker Certificate | TiEEdu Agent Lab</title>
        <meta name="description" content="Class 9 to 12 learners earn a signed TiEEdu Maker Certificate by building and testing a knowledge agent. Anyone can verify it." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[880px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="al-dots flex flex-col gap-3 rounded-[36px] p-7 text-white sm:p-10" style={{ background: '#0E5A6B' }}>
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
            <GraduationCap className="h-4 w-4" aria-hidden /> {t.kicker}
          </span>
          <h1 className="text-[34px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[46px]">{t.title}</h1>
          <p className="max-w-2xl text-[17px] text-[#D5F1F5]">{t.sub}</p>
        </section>

        {state === 'signed-out' && (
          <Link href={`/login?next=${encodeURIComponent('/agent-lab/certificate')}`} className="self-start rounded-2xl bg-[#FFA41B] px-6 py-4 text-lg font-extrabold shadow-[0_5px_0_#C77700]">
            {t.signIn}
          </Link>
        )}
        {me && !allowed && (
          <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-[#FFF1D6] p-5" data-testid="cert-gate">
            <p className="flex-1 text-[16px] font-semibold">{!me.profile.display_name ? t.passport : t.grownUp}</p>
            <Link href={me.profile.display_name ? '/agent-lab' : '/agent-lab/start'} className="rounded-2xl bg-[#5B3F9E] px-5 py-3 font-extrabold text-white">
              {t.open}
            </Link>
          </div>
        )}
        {err && (
          <p role="alert" className="rounded-2xl bg-[#FFE3DA] px-4 py-3 text-[15px] font-semibold text-[#9A2A12]" data-testid="cert-error">
            {err}
          </p>
        )}
        {gain > 0 && <p className="self-start rounded-full bg-[#5B3F9E] px-4 py-1.5 font-extrabold text-white" data-testid="cert-xp">{t.xp(gain)}</p>}

        {status?.certificate ? (
          <section className="flex flex-col items-center gap-3 rounded-[28px] border-[3px] border-[#FFA41B] bg-[#FFFFFF] p-7 text-center" data-testid="cert-issued">
            <Award className="h-14 w-14 text-[#C77700]" aria-hidden />
            <p className="text-[14px] font-bold uppercase tracking-wide text-[#0E5A6B]">{t.issued}</p>
            <b className="text-[30px] font-extrabold leading-tight">{status.certificate.name}</b>
            <p className="text-[15px]">{MAKER_CERT.title} · {new Date(status.certificate.issued_at).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <p className="font-mono text-[14px] text-[#6B5B4B]">
              {t.serial}: {status.certificate.serial}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" disabled={busy} onClick={() => void act(() => downloadMakerCert(status.certificate!.serial))} className="inline-flex items-center gap-2 rounded-2xl bg-[#0E5A6B] px-5 py-3 font-extrabold text-white" data-testid="cert-download">
                <Download className="h-5 w-5" aria-hidden /> {t.download}
              </button>
              <a href={`/verify/${status.certificate.serial}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#EADFCC] px-5 py-3 font-bold">
                <ExternalLink className="h-5 w-5" aria-hidden /> {t.verify}
              </a>
            </div>
          </section>
        ) : (
          status &&
          allowed && (
            <>
              <ol className="flex flex-col gap-3" data-testid="cert-steps">
                {steps.map((s, i) => (
                  <li key={s.title} className={cn('flex items-center gap-3 rounded-[24px] border-2 bg-[#FFFFFF] p-4', s.done ? 'border-[#9FD8B5]' : 'border-[#EADFCC]')} data-testid="cert-step" data-done={String(s.done)}>
                    {s.done ? <CheckCircle2 className="h-8 w-8 shrink-0 text-[#146C45]" aria-label="done" /> : <Circle className="h-8 w-8 shrink-0 text-[#EADFCC]" aria-label="to do" />}
                    <span className="min-w-0 flex-1">
                      <b className="block text-[18px]">
                        {i + 1}. {s.title}
                      </b>
                      <span className="text-[14px] text-[#5A4A3B]">{s.sub}</span>
                    </span>
                    {!s.done && s.href && (
                      <Link href={s.href} className="rounded-xl bg-[#0E5A6B] px-4 py-2 font-extrabold text-white">
                        {t.go}
                      </Link>
                    )}
                    {!s.done && !s.href && !quiz && (
                      <button type="button" onClick={() => setQuiz(true)} className="rounded-xl bg-[#0E5A6B] px-4 py-2 font-extrabold text-white" data-testid="cert-start-check">
                        {t.start}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              {status.missions.missing.length > 0 && (
                <p className="text-[14px] text-[#6B5B4B]">
                  {t.missing}: {status.missions.missing.map((id) => getMission(id)?.title || id).join(', ')}
                </p>
              )}

              {quiz && !status.check && (
                <section className="flex flex-col gap-4 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="mc-h" data-testid="cert-check">
                  <h2 id="mc-h" className="text-[22px] font-extrabold">
                    {t.step3}
                  </h2>
                  {MAKER_CHECK.map((q, qi) => (
                    <fieldset key={q.id} className={cn('flex flex-col gap-2 rounded-2xl p-3', result ? (result.right[qi] ? 'bg-[#EEF8E8]' : 'bg-[#FFE3DA]') : 'bg-[#FBF6EC]')}>
                      <legend className="sr-only">{q.q[lang]}</legend>
                      <p className="text-[16px] font-bold" aria-hidden>
                        {qi + 1}. {q.q[lang]}
                      </p>
                      {q.options.map((o, oi) => (
                        <label key={oi} className={cn('flex cursor-pointer items-center gap-2 rounded-xl border-2 bg-[#FFFFFF] px-3 py-2 text-[15px]', answers[qi] === oi ? 'border-[#0E5A6B]' : 'border-transparent')}>
                          <input type="radio" name={q.id} checked={answers[qi] === oi} onChange={() => (setAnswers((a) => a.map((x, j) => (j === qi ? oi : x))), setResult(null))} className="h-4 w-4 accent-[#0E5A6B]" data-testid={`mc-${qi}-${oi}`} />
                          {o[lang]}
                        </label>
                      ))}
                    </fieldset>
                  ))}
                  <button type="button" disabled={busy || answers.some((a) => a < 0)} onClick={() => void check()} className="h-12 rounded-2xl bg-[#FFA41B] text-[17px] font-extrabold text-[#2A1E14] shadow-[0_4px_0_#C77700] disabled:opacity-50" data-testid="cert-submit-check">
                    {t.submit}
                  </button>
                  {result && (
                    <p role="status" className={cn('rounded-2xl px-4 py-3 text-center text-[16px] font-extrabold', result.passed ? 'bg-[#EEF8E8] text-[#146C45]' : 'bg-[#FFF1D6] text-[#7A4B00]')} data-testid="cert-check-result">
                      {t.score(result.score, result.total)} · {result.passed ? t.passed : t.again}
                    </p>
                  )}
                </section>
              )}

              {status.ready && (
                <section className="flex flex-col gap-3 rounded-[28px] border-[3px] border-[#FFA41B] bg-[#FFFFFF] p-5" aria-labelledby="cn-h" data-testid="cert-name">
                  <h2 id="cn-h" className="text-[22px] font-extrabold">
                    {t.nameTitle}
                  </h2>
                  <p className="text-[14px] text-[#5A4A3B]">{t.nameSub}</p>
                  <input value={name} maxLength={MAKER_CERT.name.max} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label={t.nameTitle} className="h-12 rounded-2xl border-2 border-[#EADFCC] px-4 text-[18px] font-semibold" data-testid="cert-name-input" />
                  <button type="button" disabled={busy || name.trim().length < MAKER_CERT.name.min} onClick={() => void issue()} className="h-12 rounded-2xl bg-[#0E5A6B] text-[17px] font-extrabold text-white disabled:opacity-50" data-testid="cert-issue">
                    {t.issue}
                  </button>
                </section>
              )}
            </>
          )
        )}
      </main>
    </div>
  );
}
