import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Clock, MessageCircle, Phone, School } from 'lucide-react';
import { SchoolLeadForm } from '@/components/schools/SchoolLeadForm';
import { SchoolsShell, Ticks, eyebrow, wrap } from '@/components/schools/SchoolsShell';
import { SCHOOLS_CONTACT } from '@/lib/schools/content';
import { cn } from '@/lib/cn';

/**
 * /schools/demo — the demo form on its own page, for posters (QR), WhatsApp
 * links and every "Book a free demo" button on the detail pages. `?src=`
 * says where the lead came from (plan §6).
 */
export default function DemoPage() {
  const { query, isReady } = useRouter();
  const src = String(query.src || 'demo').replace(/[^\w-]/g, '').slice(0, 40) || 'demo';

  return (
    <SchoolsShell title="Book a free demo of the AI Lab for your school | TiEEdu for Schools" description="Book a free 30-minute demo of the TiEEdu AI Lab for your school — online or on your campus. We call within one working day." path="/schools/demo">
      <section className="bg-[#0E4D3C]">
        <div className={cn(wrap, 'grid gap-12 py-14 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:items-start')}>
          <div className="flex flex-col gap-6 text-[#FAF6EE] lg:sticky lg:top-32">
            <nav aria-label="Breadcrumb" className="text-[14px] text-[#CFE0D7]">
              <Link href="/schools" className="underline-offset-4 hover:underline">
                TiEEdu for Schools
              </Link>{' '}
              / <span className="text-[#FAF6EE]">Free demo</span>
            </nav>
            <span className={cn(eyebrow, 'text-[#E2BF6E]')}>Free demo · no obligation</span>
            <h1 className="al-serif text-[48px] leading-[0.98] tracking-[-1px] sm:text-[68px]">See the AI Lab running in your school.</h1>
            <p className="text-[18px] leading-relaxed text-[#D6E4DC]">Tell us a little about your school. We call within one working day and fix a 30-minute demo — online or on your campus — for you and your computer teacher.</p>
            <Ticks tone="dark" items={['A live demo of the Lab, teacher tools and parent updates', 'A plan for your classes and timetable', 'A proposal made for your school']} />
            <div className="flex flex-col gap-2 border-t border-[#2C6B57] pt-6 text-[15px]">
              <span className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#E2BF6E]" aria-hidden /> Takes two minutes
              </span>
              <a href={SCHOOLS_CONTACT.tel} className="inline-flex items-center gap-2 hover:underline">
                <Phone className="h-4 w-4 text-[#E2BF6E]" aria-hidden /> {SCHOOLS_CONTACT.phone}
              </a>
              <a href={SCHOOLS_CONTACT.whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:underline">
                <MessageCircle className="h-4 w-4 text-[#E2BF6E]" aria-hidden /> WhatsApp us
              </a>
              <a href={`mailto:${SCHOOLS_CONTACT.email}`} className="inline-flex items-center gap-2 hover:underline">
                <School className="h-4 w-4 text-[#E2BF6E]" aria-hidden /> {SCHOOLS_CONTACT.email}
              </a>
            </div>
          </div>
          {/* Wait for the query so the lead keeps its source (e.g. ?src=poster). */}
          {isReady ? <SchoolLeadForm key={src} source={src} /> : <div className="min-h-[600px] rounded-[28px] bg-[#FFFDF8]/10" aria-hidden />}
        </div>
      </section>
    </SchoolsShell>
  );
}
