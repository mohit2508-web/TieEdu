/**
 * Infosys SE "15 days left" follow-up to the launch mail (infosysSe.tsx).
 *
 * One idea: the full plan costs less than a pizza, and 15 days is enough if
 * you start today. Colour comes only from table-cell backgrounds (Gmail and
 * Outlook drop CSS gradients), so no new hosted art is needed.
 *
 * `days_left` and `price` are vars so the mail never states a stale count or
 * a price that differs from the site; check both before every send.
 */
import React from 'react';
import { Button, H2, Layout, P, TemplateProps, V, firstName } from './base';

const TEAL = '#0B4F4A';
const AMBER = '#FFA41B';
const ORANGE = '#F84109';
const RED = '#C62828';
const BLUE = '#4078E6';
const PURPLE = '#8A4CD6';
const GREEN = '#16A064';
const DARK = '#2A1E14';
const BODY = '#3B2F25';
const MUTED = '#6B5B4B';
const font =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

const PREP_PATH = '/prep/infosys-systems-engineer';

/** Outlook reads the legacy bgcolor attribute; React's typings do not have it. */
const bg = (colour: string) => ({ bgcolor: colour } as Record<string, string>);

const T: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0} style={{ borderCollapse: 'separate', ...style }}>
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
  <p style={{ ...txt(12, colour, 800), letterSpacing: '1.5px', textTransform: 'uppercase', margin: '30px 0 0' }}>{children}</p>
);

/** Things students happily spend the same money on, for the comparison. */
const SPENDS: { emoji: string; what: string; cost: string; lasts: string }[] = [
  { emoji: '🍕', what: 'One medium pizza', cost: '₹299+', lasts: 'Gone in 20 minutes' },
  { emoji: '🍿', what: 'One movie ticket + popcorn', cost: '₹350+', lasts: 'Over in 3 hours' },
  { emoji: '☕', what: 'Two café coffees', cost: '₹300+', lasts: 'Gone in an hour' },
  { emoji: '🍔', what: 'One burger meal', cost: '₹199+', lasts: 'Gone in 15 minutes' },
];

/** The 15-day plan, split into four coloured blocks. */
const PLAN: { days: string; title: string; detail: string; colour: string; tint: string }[] = [
  { days: 'Day 1–5', title: 'Train', detail: 'Finish the 25 topic lessons — 5 a day. Formulas, worked examples, traps.', colour: TEAL, tint: '#E9F4F2' },
  { days: 'Day 6–10', title: 'Section tests', detail: 'One section test a day. Fix your weakest section first.', colour: ORANGE, tint: '#FFF0E8' },
  { days: 'Day 11–14', title: 'Full mocks', detail: 'One 54-question, 100-minute mock a day, plus one email-writing task.', colour: BLUE, tint: '#EBF1FD' },
  { days: 'Day 15', title: 'Revise + interview', detail: 'Re-read your mistakes, then 32 technical and 12 HR answers.', colour: PURPLE, tint: '#F2EEFC' },
];

export const InfosysSe15: React.FC<TemplateProps> = (p) => {
  const start = p.href(PREP_PATH);
  const first = firstName(p);
  const daysLeft = V(p, 'days_left', '15');
  const price = V(p, 'price', '₹169');
  const priceNum = Number(price.replace(/[^\d.]/g, '')) || 169;
  const days = Number(daysLeft) || 15;
  const perDay = Math.ceil(priceNum / days);
  const senderName = V(p, 'sender_name', 'Team TiEEdu');
  const contactEmail = V(p, 'contact_email', 'contact@tieedu.in');

  return (
    <Layout preview={`${daysLeft} days to Infosys SE. The full plan is ${price} — less than a pizza.`} unsubUrl={p.unsubUrl}>
      {/* Hero: countdown */}
      <T style={{ margin: '8px 0 22px' }}>
        <tr>
          <td align="center" {...bg(TEAL)} style={{ background: TEAL, borderRadius: '16px', padding: '26px 20px 24px' }}>
            <p style={{ ...txt(12, AMBER, 800), letterSpacing: '2px', textTransform: 'uppercase' }}>Infosys System Engineer</p>
            <p style={{ ...txt(64, '#FFFFFF', 900), lineHeight: 1.05, margin: '8px 0 0' }}>{daysLeft}</p>
            <p style={{ ...txt(20, '#FFFFFF', 800), margin: '2px 0 12px' }}>days left</p>
            <T style={{ width: 'auto' }}>
              <tr>
                <td {...bg(AMBER)} style={{ background: AMBER, borderRadius: '20px', padding: '7px 16px', ...txt(14, DARK, 800) }}>
                  Enough time — if you start today
                </td>
              </tr>
            </T>
          </td>
        </tr>
      </T>

      <P>{first ? `Dear ${first},` : 'Dear Student,'}</P>
      <P>
        Only <strong style={{ color: ORANGE }}>{daysLeft} days</strong> are left for the Infosys SE online test. That is
        not a lot of time — but it is <strong>enough</strong>, if you use every day well.
      </P>
      <P>
        Your complete Infosys plan on TiEEdu — lessons, section tests, full mocks, readiness score and
        interview answers — costs just <strong style={{ color: TEAL }}>{price}</strong>.
      </P>

      {/* Comparison */}
      <Eyebrow colour={ORANGE}>Let&rsquo;s compare</Eyebrow>
      <H2>{price} is less than a pizza &#127829;</H2>
      <P>Think about where the same money usually goes:</P>

      <T style={{ margin: '6px 0 0' }}>
        {SPENDS.map((s, i) => (
          <tr key={s.what}>
            <td {...bg(i % 2 ? '#FFFFFF' : '#FBF8F3')} style={{ background: i % 2 ? '#FFFFFF' : '#FBF8F3', padding: '12px 14px', borderLeft: `4px solid ${MUTED}`, borderTop: i ? '1px solid #E8DFD0' : 'none' }}>
              <T>
                <tr>
                  <td width="38" valign="middle" style={{ width: '38px', ...txt(24, DARK) }} >{s.emoji}</td>
                  <td valign="middle">
                    <p style={txt(15, DARK, 700)}>{s.what}</p>
                    <p style={txt(13, MUTED)}>{s.lasts}</p>
                  </td>
                  <td align="right" valign="middle" style={{ ...txt(16, RED, 800), whiteSpace: 'nowrap' }}>{s.cost}</td>
                </tr>
              </T>
            </td>
          </tr>
        ))}
      </T>

      {/* The winner row */}
      <T style={{ margin: '0 0 8px' }}>
        <tr>
          <td {...bg('#E6F5EC')} style={{ background: '#E6F5EC', border: `2px solid ${GREEN}`, borderRadius: '0 0 12px 12px', padding: '16px 14px' }}>
            <T>
              <tr>
                <td width="38" valign="middle" style={{ width: '38px', ...txt(24, DARK) }}>&#127891;</td>
                <td valign="middle">
                  <p style={txt(16, DARK, 800)}>Complete Infosys SE prep on TiEEdu</p>
                  <p style={txt(13, GREEN, 700)}>Can help you land a job offer</p>
                </td>
                <td align="right" valign="middle" style={{ ...txt(24, GREEN, 900), whiteSpace: 'nowrap' }}>{price}</td>
              </tr>
            </T>
          </td>
        </tr>
      </T>

      {/* Per-day stat tiles */}
      <T style={{ margin: '18px 0 6px' }}>
        <tr>
          <td valign="top" width="33%" style={{ paddingRight: '5px' }}>
            <T>
              <tr>
                <td align="center" {...bg('#FFF1D9')} style={{ background: '#FFF1D9', borderRadius: '12px', padding: '14px 8px' }}>
                  <p style={txt(24, '#C06A00', 900)}>₹{perDay}</p>
                  <p style={txt(12, DARK, 700)}>a day for {daysLeft} days</p>
                </td>
              </tr>
            </T>
          </td>
          <td valign="top" width="34%" style={{ padding: '0 5px' }}>
            <T>
              <tr>
                <td align="center" {...bg('#E9F4F2')} style={{ background: '#E9F4F2', borderRadius: '12px', padding: '14px 8px' }}>
                  <p style={txt(24, TEAL, 900)}>25</p>
                  <p style={txt(12, DARK, 700)}>topic lessons</p>
                </td>
              </tr>
            </T>
          </td>
          <td valign="top" width="33%" style={{ paddingLeft: '5px' }}>
            <T>
              <tr>
                <td align="center" {...bg('#F2EEFC')} style={{ background: '#F2EEFC', borderRadius: '12px', padding: '14px 8px' }}>
                  <p style={txt(24, PURPLE, 900)}>44</p>
                  <p style={txt(12, DARK, 700)}>interview answers</p>
                </td>
              </tr>
            </T>
          </td>
        </tr>
      </T>
      <p style={{ ...txt(14, BODY), margin: '10px 0 0', textAlign: 'center' }}>
        Skip <strong>one</strong> pizza. Prepare for the job that pays for the next hundred.
      </p>

      {/* 15-day plan */}
      <Eyebrow colour={TEAL}>Your {daysLeft}-day plan</Eyebrow>
      <H2>Exactly what to do, day by day</H2>
      {PLAN.map((s) => (
        <T key={s.days} style={{ margin: '10px 0' }}>
          <tr>
            <td {...bg(s.tint)} style={{ background: s.tint, borderLeft: `5px solid ${s.colour}`, borderRadius: '12px', padding: '14px 16px' }}>
              <T>
                <tr>
                  <td width="92" valign="top" style={{ width: '92px' }}>
                    <T style={{ width: 'auto' }}>
                      <tr>
                        <td {...bg(s.colour)} style={{ background: s.colour, borderRadius: '8px', padding: '5px 9px', ...txt(12, '#FFFFFF', 800), whiteSpace: 'nowrap' }}>
                          {s.days}
                        </td>
                      </tr>
                    </T>
                  </td>
                  <td valign="top">
                    <p style={txt(16, DARK, 800)}>{s.title}</p>
                    <p style={{ ...txt(14, BODY), marginTop: '2px' }}>{s.detail}</p>
                  </td>
                </tr>
              </T>
            </td>
          </tr>
        </T>
      ))}
      <p style={{ ...txt(14, MUTED), margin: '6px 0 0' }}>
        Just <strong style={{ color: DARK }}>2 hours a day</strong>. Set your test date on TiEEdu and the plan adjusts itself.
      </p>

      {/* CTA */}
      <T style={{ margin: '24px 0 8px' }}>
        <tr>
          <td align="center">
            <Button href={start}>Start my {daysLeft}-day plan for {price} &rarr;</Button>
          </td>
        </tr>
      </T>
      <p style={{ ...txt(13, MUTED), textAlign: 'center', margin: '0 0 6px' }}>
        Not sure yet? The first lesson of every section is free — try one first.
      </p>

      {/* Closing banner */}
      <T style={{ margin: '22px 0' }}>
        <tr>
          <td align="center" {...bg(ORANGE)} style={{ background: ORANGE, borderRadius: '12px', padding: '20px 22px' }}>
            <p style={{ ...txt(17, '#FFFFFF', 800), lineHeight: 1.45 }}>
              The pizza will be gone tonight.
              <br />
              <span style={{ color: '#FFF1D9' }}>The offer letter stays with you.</span>
            </p>
          </td>
        </tr>
      </T>

      <T style={{ margin: '18px 0' }}>
        <tr>
          <td {...bg('#FDECEC')} style={{ background: '#FDECEC', border: `1px solid ${RED}`, borderRadius: '12px', padding: '14px 18px' }}>
            <p style={{ ...txt(15, RED, 800), margin: '0 0 6px' }}>Remember: Infosys never charges a fee</p>
            <p style={txt(14, BODY)}>
              Infosys recruitment is free. The {price} is only for TiEEdu&rsquo;s prep — it is not a fee for the
              drive, and paying it does not get you a test slot. Do not trust anyone who asks for money in
              Infosys&rsquo;s name.
            </p>
          </td>
        </tr>
      </T>

      <P>
        Questions? Just reply to this email or write to{' '}
        <a href={`mailto:${contactEmail}`} style={{ color: TEAL, fontWeight: 700 }}>
          {contactEmail}
        </a>
        .
      </P>
      <P>{daysLeft} days. One plan. Let&rsquo;s crack Infosys together!</P>

      <p style={{ ...txt(15, BODY), margin: '22px 0 0' }}>Warm regards,</p>
      <p style={{ ...txt(16, DARK, 800), margin: '4px 0 0' }}>{senderName}</p>
      <p style={{ ...txt(14, ORANGE, 800), margin: '2px 0 0' }}>TiEEdu · tieedu.in</p>
    </Layout>
  );
};
