import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Footer } from '@/components/layout/Footer';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { AIQ_CHALLENGES } from '@/components/aiq/aiqContent';

const CHALLENGE = new Map(AIQ_CHALLENGES.map((c) => [c.id, c]));

/**
 * AIQ India 2027: syllabus and prep hub (AIQ_NEXT_LEVEL_PLAN.md §1.4).
 * Static, indexable. The sample questions here are public; never copy
 * questions from the real test bank into this page.
 */

interface Sample { q: string; options: string[]; answer: number; why: string }
interface Topic { id: string; name: string; covers: string; ideas: string[]; samples: Sample[] }

const TOPICS: Topic[] = [
  {
    id: 'basics',
    name: 'AI basics',
    covers: 'What AI is, how machines learn from examples, and what generative AI does.',
    ideas: [
      'AI is software that does tasks we used to think needed human thinking: seeing, listening, writing, deciding.',
      'Machine learning means a computer learns patterns from many examples (data), instead of following only fixed rules.',
      'A model is first trained on data, then used to make predictions or create new content.',
      'Generative AI creates new text, images, audio or code. Chatbots are one kind of generative AI.',
      'AI can be wrong. Its answers depend on the data it learned from and on how you ask.',
    ],
    samples: [
      {
        q: "A spam filter gets better after seeing thousands of emails marked 'spam'. This is an example of…",
        options: ['Machine learning', 'A database', 'Cloud storage', 'Hard-coded rules'],
        answer: 0,
        why: 'The filter learns the pattern of spam from labelled examples. That is machine learning.',
      },
      {
        q: "What does the 'G' in ChatGPT stand for?",
        options: ['Generative', 'Global', 'Graphic', 'General'],
        answer: 0,
        why: 'GPT stands for Generative Pre-trained Transformer. "Generative" means it creates new text.',
      },
    ],
  },
  {
    id: 'daily_life',
    name: 'AI in daily life and in India',
    covers: 'Where AI already works around you: phones, apps, payments, farms, hospitals and languages.',
    ideas: [
      'Recommendations on video, music and shopping apps come from AI that learns what you like.',
      'Maps use AI to predict traffic. Banks and payment apps use it to catch fraud.',
      'Voice assistants turn speech into text, and translation tools turn one language into another.',
      'In India, AI is used for crop advice to farmers, health screening and translation between Indian languages.',
      'AI usually helps people decide; for important decisions a human should still check.',
    ],
    samples: [
      {
        q: 'When a video app suggests what to watch next, it is using a…',
        options: ['Recommendation system', 'Calculator', 'Firewall', 'Spreadsheet'],
        answer: 0,
        why: 'A recommendation system learns from what you and people like you watched, and suggests more.',
      },
      {
        q: 'Bhashini, an Indian government initiative, uses AI mainly to…',
        options: ['Translate between Indian languages', 'Forecast the weather', 'Count votes', 'Mine cryptocurrency'],
        answer: 0,
        why: 'Bhashini is the National Language Translation Mission. It uses AI so people can use the internet in their own language.',
      },
    ],
  },
  {
    id: 'prompting',
    name: 'Using AI tools well',
    covers: 'How to ask AI good questions, check what it says, and use it honestly.',
    ideas: [
      'A good prompt says the task, who it is for, the format you want, and any limits.',
      'Give context and an example when you can. Then improve the answer by asking follow-up questions.',
      'Always check facts, numbers and quotes from AI against a trusted source.',
      'Never paste passwords, phone numbers or other private data into an AI tool.',
      'For school work, use AI to understand and practise, then write in your own words and follow your school rules.',
    ],
    samples: [
      {
        q: 'Which detail improves a prompt the most?',
        options: ['Using capital letters', 'Saying who the answer is for and in what format', 'Adding "please" three times', 'Making it as short as possible'],
        answer: 1,
        why: 'Telling the AI the audience and the format (for example "5 bullet points for a Class 9 student") gives far more useful answers.',
      },
      {
        q: 'An AI writes a full answer for your school project. What is the right way to use it?',
        options: ['Submit it as it is', 'Use it to understand, then write in your own words, check the facts and follow school rules', 'Share it with the whole class', 'Translate it and submit'],
        answer: 1,
        why: 'AI is a study helper. The work you hand in should be yours, and facts should be checked.',
      },
    ],
  },
  {
    id: 'ethics',
    name: 'AI safety and ethics',
    covers: 'Bias, made-up answers, deepfakes, privacy and who is responsible when AI is wrong.',
    ideas: [
      'Bias: if the training data is unfair or one-sided, the AI can be unfair too.',
      'Hallucination: an AI can state false things confidently, even with fake sources.',
      'Deepfakes are AI-made videos, images or voices that look real. Check before you believe or share.',
      'Privacy: personal data should be used only with consent and kept safe.',
      'People, not the AI, stay responsible for decisions made with AI.',
    ],
    samples: [
      {
        q: 'A face recognition system works well for some groups but poorly for others because its training photos were mostly of one group. This is…',
        options: ['Bias', 'Encryption', 'Latency', 'Compression'],
        answer: 0,
        why: 'Unbalanced training data leads to biased results. The fix starts with fairer, more varied data and testing.',
      },
      {
        q: 'You receive a video of a famous person saying something shocking. What should you do first?',
        options: ['Share it quickly', 'Check trusted news sources first, because it may be a deepfake', 'Comment on it', 'Forward it to family groups'],
        answer: 1,
        why: 'Shocking clips are a common form of deepfake. Verify with trusted sources before believing or sharing.',
      },
    ],
  },
  {
    id: 'news',
    name: 'AI in the news',
    covers: 'Big AI moments in India and the world: new tools, laws and missions.',
    ideas: [
      'New AI models and tools launch every few months. Know the big names and what they do.',
      'Countries are writing AI rules. The European Union passed the EU AI Act in 2024.',
      'India approved the IndiaAI Mission in 2024 to build computing power, datasets and skills for AI.',
      'Read one reliable AI headline a day. The daily AIQ question often comes from the news.',
      'Ask of every headline: who made this, what can it do, and what are the risks?',
    ],
    samples: [
      {
        q: "The European Union's law that sorts AI systems by their level of risk is called…",
        options: ['The EU AI Act', 'GDPR', 'The Digital India Act', 'The Net Neutrality Rule'],
        answer: 0,
        why: 'The EU AI Act (2024) puts stricter rules on higher-risk AI. GDPR is about personal data protection.',
      },
      {
        q: 'The IndiaAI Mission, approved by the Union Cabinet in 2024, aims to…',
        options: ['Build India’s AI ecosystem, including computing power for startups and researchers', 'Ban AI in schools', 'Replace teachers with robots', 'Launch a social media app'],
        answer: 0,
        why: 'The mission funds AI computing, datasets, startups and skilling so India can build and use AI.',
      },
    ],
  },
];

const PREP: [string, string][] = [
  ['Answer the daily AI question', 'A new question every day from 26 November. Keep a 7-day streak for a badge.'],
  ['Take the free practice test', '10 questions with answers explained, as many times as you like.'],
  ['Read one AI headline a day', 'News questions come from the last few months.'],
  ['Try an AI tool, carefully', 'Ask it to explain a topic you are studying, then check what it says.'],
];

const L = 'ABCD';

export default function AiqSyllabus() {
  const title = 'AIQ India 2027 Syllabus: The Five AI Challenges and Sample Questions | TiEEdu';
  const description = 'The AIQ India 2027 syllabus as five challenges: AI Genius (AI basics), AI Around You (AI in daily life and India), Prompt Master (using AI tools), AI Ethics Guardian (safety and ethics) and AI News Navigator (AI in the news). Key ideas and sample questions with answers for Class 8 to college.';
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href="https://tieedu.in/aiq/syllabus" />
        <meta property="og:title" content="AIQ India 2027: the five AI challenges" />
        <meta property="og:description" content={description} />
        <meta property="og:url" content="https://tieedu.in/aiq/syllabus" />
        <meta property="og:image" content="https://tieedu.in/aiq/og-card.png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:image" content="https://tieedu.in/aiq/og-card.png" />
        <meta name="theme-color" content="#FFFFFF" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-5xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq" className="text-sm font-semibold text-[#5B6B7F] hover:text-[#021C29]">← AIQ India 2027</Link>
          <p className={`${aiqEyebrow} mt-6`}>Syllabus and prep</p>
          <h1 className="mt-2 font-display text-[40px] leading-[1] tracking-[-0.04em] sm:text-[64px]">Five challenges.<br />One AIQ.</h1>
          <p className="mt-4 max-w-3xl text-lg text-[#40566D]">
            The AIQ test is one paper of 25 questions in 25 minutes, no coding. Its questions come from five challenges, and every track faces all five.
            Junior questions use simpler words and pictures; College questions go deeper into using AI at work. Your result shows how you did in each challenge.
          </p>

          <nav aria-label="Topics" className="mt-8 flex flex-wrap gap-2">
            {TOPICS.map((t) => {
              const c = CHALLENGE.get(t.id);
              return (
                <a key={t.id} href={`#${t.id}`} className="rounded-full px-4 py-2 text-sm font-semibold transition hover:brightness-95" style={{ background: c?.tint || '#E8F0FB', color: c?.ink || '#2950DA' }}>
                  {c?.short || t.name}
                </a>
              );
            })}
          </nav>

          <div className="mt-8 space-y-6">
            {TOPICS.map((t, n) => (
              <section key={t.id} id={t.id} className={`${aiqCard} scroll-mt-24 overflow-hidden p-6 sm:p-8`}>
                {(() => {
                  const c = CHALLENGE.get(t.id);
                  return (
                    <div className="-mx-6 -mt-6 mb-6 rounded-t-[20px] px-6 pb-6 pt-6 sm:-mx-8 sm:-mt-8 sm:px-8 sm:pt-8" style={{ background: c?.tint || '#E8F0FB' }}>
                      <p className="text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: c?.ink || '#2950DA' }}>Challenge {n + 1} · {c?.topic || t.name}</p>
                      <h2 className="mt-2 font-display text-[30px] leading-[1.05] tracking-[-0.03em] sm:text-[40px]">{c?.name || t.name}</h2>
                      {c ? <p className="mt-1 font-display text-lg" style={{ color: c.ink }}>{c.tagline}</p> : null}
                    </div>
                  );
                })()}
                <p className="text-[#40566D]">{t.covers}</p>
                <h3 className="mt-6 font-display text-lg font-extrabold">Key ideas</h3>
                <ul className="mt-3 space-y-2">
                  {t.ideas.map((i) => (
                    <li key={i} className="flex gap-3 text-[#1E3448]"><span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#305EFF]" />{i}</li>
                  ))}
                </ul>
                <h3 className="mt-6 font-display text-lg font-extrabold">Sample questions</h3>
                <div className="mt-3 space-y-3">
                  {t.samples.map((s) => (
                    <details key={s.q} className="group rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-4">
                      <summary className="cursor-pointer list-none marker:hidden">
                        <p className="font-semibold">{s.q}</p>
                        <ol className="mt-2 grid gap-1 text-[#40566D] sm:grid-cols-2">
                          {s.options.map((o, k) => <li key={o}><b className="text-[#5B6B7F]">{L[k]}.</b> {o}</li>)}
                        </ol>
                        <span className="mt-3 inline-block text-sm font-semibold text-[#2950DA] group-open:hidden">Show the answer</span>
                      </summary>
                      <p className="mt-3 text-[#40566D]"><b className="text-[#047857]">Answer: {L[s.answer]}. {s.options[s.answer]}</b> {s.why}</p>
                    </details>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <section className={`${aiqCard} mt-8 p-6 sm:p-8`}>
            <p className={aiqEyebrow}>How to prepare</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold">Four habits until 1 January</h2>
            <ol className="mt-5 grid gap-4 sm:grid-cols-2">
              {PREP.map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="font-display text-3xl font-extrabold text-[#305EFF]">{i + 1}</span>
                  <span><b className="block font-display text-lg">{t}</b><span className="text-[#40566D]">{d}</span></span>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/aiq/register" className={aiqBtn}>Register free</Link>
              <Link href="/aiq/practice" className={aiqBtnGhost}>Practice test</Link>
            </div>
          </section>

          <section className={`${aiqCard} mt-6 p-6 sm:p-8`}>
            <p className={aiqEyebrow}>Learn more</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold">Want to go further than the quiz?</h2>
            <p className="mt-2 text-[#40566D]">AI.FIRST is TiEEdu&apos;s full AI course for students: how AI works, using AI tools at work, and building with AI. The top 1% of AIQ get it free.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/courses/ai-first" className={aiqBtnGhost}>See AI.FIRST</Link>
              <Link href="/courses" className={aiqBtnGhost}>Browse free courses</Link>
            </div>
          </section>
        </div>
      </AiqShell>
      <Footer />
    </>
  );
}
