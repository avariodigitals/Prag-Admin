'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function ResetPasswordPage() {
  const [login, setLogin] = useState('');
  const [key, setKey] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [complete, setComplete] = useState(false);
  const [saving, setSaving] = useState(false);
  const linkValid = Boolean(login && key);

  useEffect(() => {
    void Promise.resolve().then(() => {
      const params = new URLSearchParams(window.location.search);
      setLogin(params.get('login') ?? '');
      setKey(params.get('key') ?? '');
      window.history.replaceState(null, '', window.location.pathname);
    });
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    if (password.length < 12) { setMessage('Choose a password with at least 12 characters.'); return; }
    if (password !== confirmation) { setMessage('The passwords do not match.'); return; }
    setSaving(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, key, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not set your password.');
      setComplete(true);
      setPassword(''); setConfirmation('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not set your password.');
    } finally { setSaving(false); }
  }

  return <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
    <div className="w-full max-w-md">
      <div className="flex justify-center mb-8">
        <Image src="/prag-logo.png" alt="PRAG" width={192} height={65} priority referrerPolicy="no-referrer" className="h-16 w-48 object-contain" />
      </div>
      <section className="rounded-2xl border border-gray-100 bg-white p-8 shadow-sm">
        {complete ? <>
          <h1 className="mb-3 text-xl font-bold text-gray-900">Password set</h1>
          <p className="mb-6 text-sm leading-6 text-gray-600">Your portal password is ready. Sign in to continue.</p>
          <Link href="/login" className="flex h-12 items-center justify-center rounded-xl bg-sky-700 font-semibold text-white hover:bg-sky-800">Continue to sign in</Link>
        </> : <>
          <h1 className="mb-2 text-xl font-bold text-gray-900">Set your portal password</h1>
          <p className="mb-6 text-sm leading-6 text-gray-600">Choose a password to finish setting up your PRAG portal access.</p>
          {!linkValid ? <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">This password setup link is missing or invalid. Ask the portal administrator to resend your invitation.</p> : <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <label className="block text-sm font-medium text-gray-700">New password
              <input type="password" required minLength={12} maxLength={256} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-gray-200 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </label>
            <label className="block text-sm font-medium text-gray-700">Confirm password
              <input type="password" required minLength={12} maxLength={256} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-gray-200 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </label>
            {message && <p role="alert" className="text-sm text-rose-700">{message}</p>}
            <button type="submit" disabled={saving} className="h-12 w-full rounded-xl bg-sky-700 font-semibold text-white hover:bg-sky-800 disabled:opacity-60">{saving ? 'Saving password…' : 'Set password'}</button>
          </form>}
        </>}
      </section>
      <p className="mt-6 text-center text-xs text-gray-400">PRAG Technologies</p>
    </div>
  </main>;
}
