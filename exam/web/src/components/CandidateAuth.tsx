import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useId, useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api, errText } from '@/lib/api';
import AuthLayout from './AuthLayout';
import { Field, Notice, Spinner } from './ui';

/** A password box with a show / hide button (its label is "Password", as before). */
export function PasswordField({ value, onChange, autoComplete, hint }: { value: string; onChange: (v: string) => void; autoComplete: string; hint?: string }) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">
        Password
      </label>
      <div className="relative">
        <input id={id} className="input pr-11" type={show ? 'text' : 'password'} autoComplete={autoComplete} required value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute inset-y-0 right-1.5 my-auto flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition hover:bg-sand hover:text-ink"
          /* Not "password" in the name: the field itself is labelled "Password". */
          aria-label={show ? 'Hide what you typed' : 'Show what you typed'}
        >
          {show ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
        </button>
      </div>
      {hint && (
        <span id={`${id}-hint`} className="mt-1.5 block text-xs text-ink-faint">
          {hint}
        </span>
      )}
    </div>
  );
}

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

  const nextQuery = router.query.next ? { next: router.query.next } : {};

  return (
    <>
      <Head>
        <title>{`${signup ? 'Get your Exam ID' : 'Sign in'} · TiEEdu Exam`}</title>
      </Head>
      <AuthLayout
        audience="candidate"
        footer={
          <>
            From a college or company?{' '}
            <Link href="/org/login" className="font-medium text-ink-soft underline decoration-rule underline-offset-2 hover:text-teal">
              Organisation sign in
            </Link>
          </>
        }
      >
        <div className="mb-7">
          <h1 className="text-[1.65rem] font-semibold leading-tight text-ink">{signup ? 'Get your Exam ID' : 'Sign in'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            {signup ? 'Free, and it takes a minute. You use the same Exam ID for every exam on TiEEdu Exam.' : 'Welcome back. Sign in to see your exams, results and certificates.'}
          </p>
        </div>
        <form onSubmit={submit} className="space-y-4">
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
          <PasswordField value={form.password} onChange={(v) => setForm({ ...form, password: v })} autoComplete={signup ? 'new-password' : 'current-password'} hint={signup ? 'At least 8 characters.' : undefined} />
          <button className="btn-primary btn-lg w-full" disabled={busy}>
            {busy && <Spinner />}
            {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
          </button>
          {signup && (
            <p className="text-center text-xs leading-relaxed text-ink-faint">
              Read how we use your data in our{' '}
              <Link href="/privacy" className="font-medium text-ink-soft underline decoration-rule underline-offset-2 hover:text-teal">
                privacy notice
              </Link>
              .
            </p>
          )}
        </form>
        <div className="mt-8 border-t border-rule/70 pt-6 text-center text-sm text-ink-soft">
          {signup ? (
            <>
              Already have an Exam ID?{' '}
              <Link href={{ pathname: '/login', query: nextQuery }} className="link">
                Sign in
              </Link>
            </>
          ) : (
            <>
              New here?{' '}
              <Link href={{ pathname: '/signup', query: nextQuery }} className="link">
                Get your Exam ID
              </Link>
            </>
          )}
        </div>
      </AuthLayout>
    </>
  );
}
