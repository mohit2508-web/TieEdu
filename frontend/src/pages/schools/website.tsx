import React from 'react';
import { Bell, CalendarDays, Globe2, Image as ImageIcon, Inbox, MapPin, PenLine, Search, Smartphone, Sparkles } from 'lucide-react';
import { SchoolSitePreview } from '@/components/schools/SchoolSitePreview';
import { CtaBand, MorePages, PageHero, SchoolsShell, Ticks, eyebrow, h2, lead, wrap } from '@/components/schools/SchoolsShell';
import { cn } from '@/lib/cn';

/**
 * /schools/website — the personalised school website (plan §14 G18). Not
 * built yet, so the page says "Coming this term" and shows a sample with a
 * live name preview. Plan and domain terms wait for the owner (§12 items 26–28).
 */

const PAGES = [
  { title: 'Home', text: 'Your campus, an “Admissions open” banner, the principal’s message and what makes you different.' },
  { title: 'Admissions', text: 'Seats by class, steps, age rules, documents, campus-visit booking and the enquiry form.' },
  { title: 'AI Lab', text: 'Live from TiEEdu: agents built, top builders this week, certificates and events.' },
  { title: 'Gallery', text: 'Albums for every event, with videos — children’s photos only with their parents’ consent.' },
  { title: 'News and events', text: 'New posts every week from real school activity, without extra work.' },
  { title: 'About, faculty, facilities, contact', text: 'Everything a parent checks before a visit, with a map and a WhatsApp button.' },
];

const FEATURES = [
  { icon: Inbox, title: 'Enquiries to your phone', text: 'Every admission enquiry goes to your leads list and your WhatsApp.' },
  { icon: Sparkles, title: 'Never looks old', text: 'The AI Lab wall and news update by themselves.' },
  { icon: PenLine, title: 'Edit it yourself', text: 'Change text, photos, notices and events. No coding.' },
  { icon: Smartphone, title: 'Fast on every phone', text: 'Most parents open your link on a phone, from WhatsApp.' },
  { icon: Search, title: 'Found on Google', text: 'Built so parents searching for schools near them find you.' },
  { icon: Globe2, title: 'Your own address', text: 'A tieedu.in address, or your own domain.' },
  { icon: Bell, title: 'Notices', text: 'Holidays, exams and events, pinned where parents look first.' },
  { icon: CalendarDays, title: 'Campus-visit booking', text: 'Parents pick a slot; you confirm on WhatsApp.' },
  { icon: MapPin, title: 'Map and directions', text: 'One tap to reach you.' },
];

export default function WebsitePage() {
  return (
    <SchoolsShell title="A premium website for your school | TiEEdu for Schools" description="A modern, fast school website with admissions enquiries, a live AI Lab wall, gallery, news and notices — made and hosted by TiEEdu for partner schools." path="/schools/website">
      <PageHero
        kicker="School website"
        status="coming"
        src="website"
        title={
          <>
            A website that brings <i className="text-[#0E4D3C]">admissions,</i> not just visitors.
          </>
        }
        text="Most school websites are old, slow on phones and never updated. We make partner schools a premium website that updates itself with real student work and sends every enquiry straight to you."
      />

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'grid gap-12 py-20 sm:py-24 lg:grid-cols-[0.8fr_1.2fr] lg:items-start')}>
          <div className="flex flex-col gap-5 lg:sticky lg:top-32">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>Try it with your name</span>
            <h2 className={h2}>See your school’s website in 10 seconds.</h2>
            <p className={lead}>Type your school’s name and pick your colour. This is a sample design — your website uses your logo, your photos and your real numbers.</p>
          </div>
          <SchoolSitePreview />
        </div>
      </section>

      <section className="border-b border-[#E7DDCB] bg-[#F3ECDF]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
              <ImageIcon className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
              The pages
            </span>
            <h2 className={h2}>Everything a parent looks for.</h2>
          </div>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {PAGES.map((p) => (
              <li key={p.title} className="flex flex-col gap-2 rounded-[22px] bg-[#FFFDF8] p-6">
                <span className="al-serif text-[28px] leading-none">{p.title}</span>
                <span className="text-[15px] leading-relaxed text-[#4F5A54]">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>What it does for you</span>
            <h2 className={h2}>Made to fill your admission list.</h2>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-4 rounded-[20px] border border-[#E7DDCB] bg-[#FFFDF8] p-5">
                <f.icon className="h-7 w-7 shrink-0 text-[#0E4D3C]" strokeWidth={1.5} aria-hidden />
                <span className="flex flex-col gap-1">
                  <span className="text-[17px] font-semibold">{f.title}</span>
                  <span className="text-[14px] leading-relaxed text-[#4F5A54]">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB] bg-[#0E4D3C] text-[#FAF6EE]">
        <div className={cn(wrap, 'grid gap-10 py-20 sm:py-24 lg:grid-cols-2 lg:items-center')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#E2BF6E]')}>How we make it</span>
            <h2 className="al-serif text-[42px] leading-[1.02] tracking-[-0.5px] sm:text-[60px]">Done for you.</h2>
          </div>
          <Ticks tone="dark" items={['You send your logo, photos and school details', 'We build and launch the website for you', 'Your team updates notices and photos from then on', 'Your content stays yours — always']} />
        </div>
      </section>

      <CtaBand title="Want this for your school?" text="Ask about the school website in your free demo." src="website" />
      <MorePages current="/schools/website" />
    </SchoolsShell>
  );
}
