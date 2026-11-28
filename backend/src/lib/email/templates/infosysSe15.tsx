/**
 * Infosys SE "15 days left" follow-up to the launch mail (infosysSe.tsx).
 *
 * One idea: the full plan costs less than a pizza, and 15 days is enough if
 * you start today. Colour comes from table-cell backgrounds with a bgcolor
 * fallback; the hero gradient is an extra for clients that support it, and
 * the solid colour under it is what Gmail and Outlook show.
 *
 * `days_left` and `price` are vars so the mail never states a stale count or
 * a price that differs from the site; check both before every send.
 */
import React from 'react';
import { Layout, TemplateProps, V, firstName } from './base';

const TEAL = '#0B4F4A';
const TEAL_DEEP = '#073632';
const AMBER = '#FFA41B';
const ORANGE = '#F84109';
const RED = '#D63A2F';
const BLUE = '#3B6FE0';
const PURPLE = '#7C45D0';
const GREEN = '#139A5C';
const DARK = '#2A1E14';
const BODY = '#3B2F25';
const MUTED = '#6B5B4B';
const LINE = '#E8DFD0';
const font =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

const PREP_PATH = '/prep/infosys-systems-engineer';

/** Outlook reads the legacy bgcolor attribute; React's typings do not have it. */
const bg = (colour: string) => ({ bgcolor: colour } as Record<string, string>);

const T: React.FC<{ children: React.ReactNode; style?: React.CSSProperties; width?: string }> = ({ children, style, width = '100%' }) => (
  <table role="presentation" width={width} cellPadding={0} cellSpacing={0} border={0} style={{ borderCollapse: 'separate', ...style }}>
    <tbody>{children}</tbody>
  </table>
);

const txt = (size: number, colour: string, weight: number = 400): React.CSSProperties => ({
  fontFamily: font,
  fontSize: `${size}px`,
  lineHeight: 1.5,
  color: colour,
  fontWeight: weight,
  margin: 0,
});

const Eyebrow: React.FC<{ colour: string; children: React.ReactNode }> = ({ colour, children }) => (
  <p style={{ ...txt(12, colour, 800), letterSpacing: '1.8px', textTransform: 'uppercase', margin: '34px 0 4px', textAlign: 'center' }}>{children}</p>
);

const Heading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p style={{ ...txt(23, DARK, 900), lineHeight: 1.25, margin: '0 0 14px', textAlign: 'center' }}>{children}</p>
);

const Para: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <p style={{ ...txt(15, BODY), lineHeight: 1.65, margin: '0 0 14px', ...style }}>{children}</p>
);

/** A bulletproof button: the cell carries the colour, so Outlook keeps it. */
const BigButton: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <T>
    <tr>
      <td align="center">
        <T width="auto" style={{ margin: '0 auto' }}>
          <tr>
            <td align="center" {...bg(ORANGE)} style={{ background: ORANGE, borderRadius: '12px', borderBottom: '4px solid #B92E04' }}>
              <a
                href={href}
                style={{ display: 'inline-block', padding: '17px 30px', ...txt(17, '#FFFFFF', 800), textDecoration: 'none', borderRadius: '12px' }}
              >
                {children}
              </a>
            </td>
          </tr>
        </T>
      </td>
    </tr>
  </T>
);

/** Spending that costs more than the plan and is gone the same day. */
const OTHERS: { emoji: string; what: string; cost: string }[] = [
  { emoji: '🍿', what: 'Movie + popcorn', cost: '₹350+' },
  { emoji: '☕', what: 'Two café coffees', cost: '₹300+' },
  { emoji: '🍔', what: 'Burger meal', cost: '₹199+' },
];

/** What the price buys, as a two-column grid. */
const GETS: { icon: string; title: string; sub: string; colour: string }[] = [
  { icon: '📘', title: '25 topic lessons', sub: 'Formulas, examples, traps', colour: TEAL },
  { icon: '⏱️', title: 'Full mock tests', sub: '54 Qs · 100 min · timed', colour: ORANGE },
  { icon: '🎯', title: '5 section tests', sub: 'Repeat your weak section', colour: BLUE },
  { icon: '✉️', title: 'Email-writing practice', sub: 'With model answers', colour: PURPLE },
  { icon: '📈', title: 'Readiness score', sub: 'Know where you stand', colour: GREEN },
  { icon: '🗓️', title: 'Day-by-day plan', sub: 'Up to your test date', colour: '#C06A00' },
  { icon: '💻', title: '32 technical answers', sub: 'Project, OOPs, DBMS, SQL', colour: TEAL },
  { icon: '🤝', title: '12 HR answers', sub: 'Relocation, shifts, intro', colour: RED },
];

const PATTERN: { big: string; label: string; colour: string; tint: string }[] = [
  { big: '54', label: 'Questions', colour: TEAL, tint: '#E6F2F0' },
  { big: '100', label: 'Minutes', colour: ORANGE, tint: '#FFEDE4' },
  { big: '5', label: 'Sections', colour: BLUE, tint: '#EBF1FD' },
  { big: '1', label: 'Email task', colour: PURPLE, tint: '#F2EEFC' },
];

/** The 15-day plan as a timeline. */
const PLAN: { days: string; title: string; detail: string; colour: string }[] = [
  { days: '1–5', title: 'Train', detail: 'Finish the 25 topic lessons — 5 a day.', colour: TEAL },
  { days: '6–10', title: 'Section tests', detail: 'One section test a day. Fix your weakest section first.', colour: ORANGE },
  { days: '11–14', title: 'Full mocks', detail: 'One 54-question, 100-minute mock a day + one email task.', colour: BLUE },
  { days: '15', title: 'Revise + interview', detail: 'Re-read your mistakes, then the technical and HR answers.', colour: PURPLE },
];

export const InfosysSe15: React.FC<TemplateProps> = (p) => {
  const start = p.href(PREP_PATH);
  const first = firstName(p);
  const daysLeft = V(p, 'days_left', '15');
  const price = V(p, 'price', '₹169');
  const priceNum = Number(price.replace(/[^\d.]/g, '')) || 169;
  const days = Number(daysLeft) || 15;
  const perDay = Math.ceil(priceNum / days);
  const pizza = 299;
  const saved = pizza - priceNum;
  const senderName = V(p, 'sender_name', 'Team TiEEdu');
  const contactEmail = V(p, 'contact_email', 'contact@tieedu.in');
  const digits = daysLeft.split('');

  return (
    <Layout preview={`${daysLeft} days to Infosys SE. Your full plan is ${price} — less than a pizza 🍕`} unsubUrl={p.unsubUrl}>
      {/* ───────── Hero ───────── */}
      <T style={{ margin: '6px 0 26px' }}>
        <tr>
          <td
            align="center"
            {...bg(TEAL)}
            style={{
              backgroundColor: TEAL,
              backgroundImage: `linear-gradient(160deg, ${TEAL} 0%, ${TEAL_DEEP} 100%)`,
              borderRadius: '18px',
              padding: '30px 20px 28px',
            }}
          >
            <p style={{ ...txt(12, AMBER, 800), letterSpacing: '2.5px', textTransform: 'uppercase' }}>Infosys SE · Online Test</p>

            <T width="auto" style={{ margin: '16px auto 6px' }}>
              <tr>
                {digits.map((d, i) => (
                  <td key={i} style={{ padding: '0 4px' }}>
                    <T width="auto">
                      <tr>
                        <td
                          align="center"
                          {...bg('#FFFFFF')}
                          style={{ background: '#FFFFFF', borderRadius: '12px', borderBottom: `4px solid ${AMBER}`, width: '62px', height: '76px', ...txt(54, ORANGE, 900), lineHeight: '76px' }}
                        >
                          {d}
                        </td>
                      </tr>
                    </T>
                  </td>
                ))}
              </tr>
            </T>
            <p style={{ ...txt(14, '#CFE7E3', 800), letterSpacing: '4px', textTransform: 'uppercase', margin: '6px 0 18px' }}>Days left</p>

            <p style={{ ...txt(26, '#FFFFFF', 900), lineHeight: 1.25 }}>
              Your offer letter costs
              <br />
              <span style={{ color: AMBER }}>less than a pizza.</span>
            </p>
            <p style={{ ...txt(15, '#D8ECE9'), margin: '10px 0 18px' }}>Complete Infosys SE prep on TiEEdu — just {price}.</p>

            <T width="auto" style={{ margin: '0 auto' }}>
              <tr>
                <td {...bg(AMBER)} style={{ background: AMBER, borderRadius: '24px', padding: '9px 20px', ...txt(14, DARK, 800) }}>
                  🍕 Pizza ₹{pizza} &nbsp;vs&nbsp; 🎓 Your prep {price}
                </td>
              </tr>
            </T>
          </td>
        </tr>
      </T>

      <Para>{first ? `Dear ${first},` : 'Dear Student,'}</Para>
      <Para>
        The Infosys SE online test is <strong style={{ color: ORANGE }}>{daysLeft} days away</strong>. Not a lot of
        time — but <strong>enough</strong>, if you start today and use every day well.
      </Para>
      <Para>
        Everything you need to get ready — lessons, mocks, section tests, a readiness score and interview
        answers — is on TiEEdu for <strong style={{ color: TEAL }}>{price}</strong>. Here&rsquo;s how small that really is.
      </Para>

      {/* ───────── VS ───────── */}
      <Eyebrow colour={ORANGE}>Let&rsquo;s compare</Eyebrow>
      <Heading>One pizza or one job offer?</Heading>

      <T>
        <tr>
          <td width="44%" valign="top">
            <T>
              <tr>
                <td align="center" {...bg('#FDEDEB')} style={{ background: '#FDEDEB', border: '1px solid #F4C7C2', borderRadius: '16px', padding: '20px 10px 18px' }}>
                  <p style={txt(40, DARK)}>🍕</p>
                  <p style={{ ...txt(14, DARK, 800), marginTop: '6px' }}>1 medium pizza</p>
                  <p style={{ ...txt(30, RED, 900), lineHeight: 1.2, margin: '6px 0 4px' }}>₹{pizza}</p>
                  <p style={txt(12, MUTED, 700)}>Gone in 20 minutes</p>
                </td>
              </tr>
            </T>
          </td>
          <td width="12%" align="center" valign="middle">
            <T width="auto" style={{ margin: '0 auto' }}>
              <tr>
                <td align="center" {...bg(DARK)} style={{ background: DARK, borderRadius: '20px', width: '40px', height: '40px', ...txt(13, '#FFFFFF', 900), lineHeight: '40px' }}>
                  VS
                </td>
              </tr>
            </T>
          </td>
          <td width="44%" valign="top">
            <T>
              <tr>
                <td align="center" {...bg('#E5F6EC')} style={{ background: '#E5F6EC', border: `2px solid ${GREEN}`, borderRadius: '16px', padding: '19px 10px 17px' }}>
                  <p style={txt(40, DARK)}>🎓</p>
                  <p style={{ ...txt(14, DARK, 800), marginTop: '6px' }}>Full Infosys prep</p>
                  <p style={{ ...txt(30, GREEN, 900), lineHeight: 1.2, margin: '6px 0 4px' }}>{price}</p>
                  <p style={txt(12, GREEN, 700)}>Can help you land a job offer</p>
                </td>
              </tr>
            </T>
          </td>
        </tr>
      </T>

      {saved > 0 ? (
        <p style={{ ...txt(15, DARK, 700), textAlign: 'center', margin: '16px 0 0' }}>
          Choose the prep and you still save <span style={{ color: GREEN, fontWeight: 900 }}>₹{saved}</span>. 😉
        </p>
      ) : null}

      {/* Other spends */}
      <p style={{ ...txt(13, MUTED, 800), textAlign: 'center', letterSpacing: '1px', textTransform: 'uppercase', margin: '22px 0 10px' }}>
        Other things that cost more than {price}
      </p>
      <T>
        <tr>
          {OTHERS.map((o, i) => (
            <td key={o.what} width="33%" valign="top" style={{ padding: i === 0 ? '0 5px 0 0' : i === OTHERS.length - 1 ? '0 0 0 5px' : '0 5px' }}>
              <T>
                <tr>
                  <td align="center" {...bg('#FBF8F3')} style={{ background: '#FBF8F3', border: `1px solid ${LINE}`, borderRadius: '12px', padding: '12px 6px' }}>
                    <p style={txt(24, DARK)}>{o.emoji}</p>
                    <p style={{ ...txt(12, BODY, 700), marginTop: '2px' }}>{o.what}</p>
                    <p style={{ ...txt(15, RED, 900), marginTop: '2px' }}>{o.cost}</p>
                  </td>
                </tr>
              </T>
            </td>
          ))}
        </tr>
      </T>

      {/* Per day */}
      <T style={{ margin: '22px 0 0' }}>
        <tr>
          <td {...bg('#FFF4DF')} style={{ background: '#FFF4DF', border: `2px dashed ${AMBER}`, borderRadius: '16px', padding: '18px 18px' }}>
            <T>
              <tr>
                <td width="96" align="center" valign="middle" style={{ width: '96px' }}>
                  <p style={{ ...txt(34, '#C06A00', 900), lineHeight: 1.1 }}>₹{perDay}</p>
                  <p style={txt(12, '#C06A00', 800)}>a day</p>
                </td>
                <td valign="middle" style={{ paddingLeft: '10px' }}>
                  <p style={txt(16, DARK, 800)}>Less than a chai and samosa ☕</p>
                  <p style={{ ...txt(14, BODY), marginTop: '3px' }}>
                    {price} over {daysLeft} days is about ₹{perDay} a day — for a shot at your first job.
                  </p>
                </td>
              </tr>
            </T>
          </td>
        </tr>
      </T>

      {/* ───────── What you get ───────── */}
      <Eyebrow colour={TEAL}>Everything for {price}</Eyebrow>
      <Heading>What you get on TiEEdu</Heading>
      <T>
        {Array.from({ length: GETS.length / 2 }, (_, r) => (
          <tr key={r}>
            {[GETS[r * 2], GETS[r * 2 + 1]].map((g, c) => (
              <td key={g.title} width="50%" valign="top" style={{ padding: c === 0 ? '0 5px 10px 0' : '0 0 10px 5px' }}>
                <T>
                  <tr>
                    <td {...bg('#FFFFFF')} style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderTop: `4px solid ${g.colour}`, borderRadius: '12px', padding: '12px 12px' }}>
                      <T>
                        <tr>
                          <td width="34" valign="top" style={{ width: '34px', ...txt(22, DARK) }}>{g.icon}</td>
                          <td valign="top">
                            <p style={txt(14, DARK, 800)}>{g.title}</p>
                            <p style={{ ...txt(12, MUTED), marginTop: '1px' }}>{g.sub}</p>
                          </td>
                        </tr>
                      </T>
                    </td>
                  </tr>
                </T>
              </td>
            ))}
          </tr>
        ))}
      </T>

      {/* Exam pattern strip */}
      <p style={{ ...txt(13, MUTED, 800), textAlign: 'center', letterSpacing: '1px', textTransform: 'uppercase', margin: '14px 0 10px' }}>
        Practise in the exact Infosys pattern
      </p>
      <T>
        <tr>
          {PATTERN.map((s, i) => (
            <td key={s.label} width="25%" valign="top" style={{ padding: i === 0 ? '0 4px 0 0' : i === PATTERN.length - 1 ? '0 0 0 4px' : '0 4px' }}>
              <T>
                <tr>
                  <td align="center" {...bg(s.tint)} style={{ background: s.tint, borderRadius: '12px', padding: '12px 4px' }}>
                    <p style={{ ...txt(24, s.colour, 900), lineHeight: 1.15 }}>{s.big}</p>
                    <p style={txt(11, DARK, 700)}>{s.label}</p>
                  </td>
                </tr>
              </T>
            </td>
          ))}
        </tr>
      </T>

      {/* ───────── Plan ───────── */}
      <Eyebrow colour={BLUE}>Your {daysLeft}-day plan</Eyebrow>
      <Heading>Exactly what to do, day by day</Heading>
      <T>
        {PLAN.map((s, i) => (
          <tr key={s.days}>
            <td width="64" valign="top" align="center" style={{ width: '64px' }}>
              <T width="auto" style={{ margin: '0 auto' }}>
                <tr>
                  <td align="center" {...bg(s.colour)} style={{ background: s.colour, borderRadius: '26px', width: '52px', height: '52px', lineHeight: '1.1' }}>
                    <p style={{ ...txt(9, '#FFFFFF', 800), letterSpacing: '1px', lineHeight: 1.1, paddingTop: '2px' }}>DAY</p>
                    <p style={{ ...txt(s.days.length > 3 ? 13 : 16, '#FFFFFF', 900), lineHeight: 1.15 }}>{s.days}</p>
                  </td>
                </tr>
              </T>
              {i < PLAN.length - 1 ? (
                <T width="auto" style={{ margin: '0 auto' }}>
                  <tr>
                    <td {...bg(LINE)} style={{ background: LINE, width: '3px', height: '26px', fontSize: '1px', lineHeight: '1px' }}>&nbsp;</td>
                  </tr>
                </T>
              ) : null}
            </td>
            <td valign="top" style={{ padding: '4px 0 0 8px' }}>
              <p style={txt(16, s.colour, 900)}>{s.title}</p>
              <p style={{ ...txt(14, BODY), marginTop: '2px' }}>{s.detail}</p>
            </td>
          </tr>
        ))}
      </T>
      <p style={{ ...txt(14, MUTED), margin: '14px 0 0', textAlign: 'center' }}>
        Just <strong style={{ color: DARK }}>2 hours a day</strong>. Set your test date and the plan adjusts itself.
      </p>

      {/* ───────── CTA ───────── */}
      <T style={{ margin: '28px 0 10px' }}>
        <tr>
          <td>
            <BigButton href={start}>Start my {daysLeft}-day plan — {price} &rarr;</BigButton>
          </td>
        </tr>
      </T>
      <p style={{ ...txt(13, MUTED), textAlign: 'center', margin: '0 0 4px' }}>
        ✅ The first lesson of every section is free — try one first.
      </p>

      {/* Closing banner */}
      <T style={{ margin: '26px 0 20px' }}>
        <tr>
          <td align="center" {...bg(DARK)} style={{ background: DARK, borderRadius: '16px', padding: '24px 22px' }}>
            <p style={txt(30, '#FFFFFF')}>🍕 → 🎓</p>
            <p style={{ ...txt(19, '#FFFFFF', 800), lineHeight: 1.4, marginTop: '8px' }}>
              The pizza will be gone tonight.
              <br />
              <span style={{ color: AMBER }}>The offer letter stays with you.</span>
            </p>
          </td>
        </tr>
      </T>

      <T style={{ margin: '0 0 20px' }}>
        <tr>
          <td {...bg('#FDECEC')} style={{ background: '#FDECEC', borderLeft: `5px solid ${RED}`, borderRadius: '12px', padding: '14px 18px' }}>
            <p style={{ ...txt(14, RED, 800), margin: '0 0 4px' }}>⚠️ Infosys never charges a fee</p>
            <p style={txt(13, BODY)}>
              Infosys recruitment is free. The {price} is only for TiEEdu&rsquo;s prep — it is not a fee for the
              drive and does not get you a test slot. Do not trust anyone who asks for money in Infosys&rsquo;s name.
            </p>
          </td>
        </tr>
      </T>

      <Para>
        Questions? Just reply to this email or write to{' '}
        <a href={`mailto:${contactEmail}`} style={{ color: TEAL, fontWeight: 700 }}>
          {contactEmail}
        </a>
        .
      </Para>
      <Para>{daysLeft} days. One plan. Let&rsquo;s crack Infosys together! 💪</Para>

      <p style={{ ...txt(15, BODY), margin: '20px 0 0' }}>Warm regards,</p>
      <p style={{ ...txt(16, DARK, 800), margin: '4px 0 0' }}>{senderName}</p>
      <p style={{ ...txt(14, ORANGE, 800), margin: '2px 0 0' }}>TiEEdu · tieedu.in</p>

      <p style={{ ...txt(14, BODY), margin: '22px 0 0', paddingTop: '14px', borderTop: `1px solid ${LINE}` }}>
        <strong style={{ color: ORANGE }}>P.S.</strong> Every day you wait, your plan gets one day shorter. Start tonight —{' '}
        <a href={start} style={{ color: TEAL, fontWeight: 700 }}>
          even one free lesson counts
        </a>
        .
      </p>
    </Layout>
  );
};
