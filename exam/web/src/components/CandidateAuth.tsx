import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState, type FormEvent } from 'react';
import { api, errText } from '@/lib/api';
import { Field, Notice, Wordmark } from './ui';

/** Candidate sign-up and sign-in share one form (E0: email + password). */
export default function CandidateAuth({ mode }: { mode: 'signup' | 'login' }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/candidate/auth/${mode}`, { body: signup ? form : { email: form.email, password: form.password } });
      const next = typeof router.query.next === 'string' && /^\/(exams|drives|admit|profile)(\/|\?|$)/.test(router.query.next) ? router.query.next : '/exams';
      router.replace(next);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head>
        <title>{signup ? 'Get your Exam ID' : 'Sign in'} · TiEEdu Exam</title>
      </Head>
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <Link href="/">
              <Wordmark />
            </Link>
          </div>
          <form onSubmit={submit} className="card space-y-4">
            <h1 className="text-lg font-bold">{signup ? 'Get your Exam ID' : 'Sign in'}</h1>
            {error && <Notice kind="error">{error}</Notice>}
            {signup && (
              <Field label="Full name (as on your ID card)">
                <input className="input" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
            )}
            <Field label="Email">
              <input className="input" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            {signup && (
              <Field label="Mobile number (optional)">
                <input className="input" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Field>
            )}
            <Field label="Password" hint={signup ? 'At least 8 characters.' : undefined}>
              <input className="input" type="password" autoComplete={signup ? 'new-password' : 'current-password'} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </Field>
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
            </button>
            {signup && (
              <p className="text-center text-xs text-ink-soft">
                Read how we use your data in our{' '}
                <Link href="/privacy" className="underline">
                  privacy notice
                </Link>
                .
              </p>
            )}
            <p className="text-center text-sm text-ink-soft">
              {signup ? (
                <>
                  Already have an Exam ID?{' '}
                  <Link href={{ pathname: '/login', query: router.query.next ? { next: router.query.next } : {} }} className="font-semibold text-teal underline">
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  New here?{' '}
                  <Link href={{ pathname: '/signup', query: router.query.next ? { next: router.query.next } : {} }} className="font-semibold text-teal underline">
                    Get your Exam ID
                  </Link>
                </>
              )}
            </p>
          </form>
        </div>
      </main>
    </>
  );
}
