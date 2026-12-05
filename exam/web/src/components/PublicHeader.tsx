import Link from 'next/link';
import { Wordmark } from '@/components/ui';

/** The header of public pages (contests, organisations). */
export default function PublicHeader() {
  return (
    <header className="border-b border-rule bg-card">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <Link href="/">
          <Wordmark />
        </Link>
        <nav className="flex flex-wrap gap-3 text-sm font-semibold" aria-label="Main">
          <Link href="/contests" className="text-teal underline">
            Contests
          </Link>
          <Link href="/companies" className="text-teal underline">
            Organisations
          </Link>
          <Link href="/login" className="text-teal underline">
            Candidate sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}
