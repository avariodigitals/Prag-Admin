'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';

export default function ChangePasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  return <main className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
    <form className="w-full max-w-md space-y-5 rounded-2xl bg-white p-8 shadow-sm" onSubmit={async event => {
      event.preventDefault();
      if (password !== confirmation) { setError('Passwords must match.'); return; }
      setSaving(true); setError('');
      try {
        const res = await fetch('/api/auth/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        router.replace('/login?password=changed'); router.refresh();
      } catch (error) { setError(error instanceof Error ? error.message : 'Could not change password.'); }
      finally { setSaving(false); }
    }}>
      <h1 className="text-2xl font-semibold">Choose your password</h1>
      <p className="text-sm text-gray-600">Replace your temporary password to access your assigned portal areas. Use at least 12 characters.</p>
      <label className="block text-sm">New password<div className="relative mt-2"><input className="w-full rounded-lg border p-3 pr-14" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={12} required value={password} onChange={e => setPassword(e.target.value)} /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide new password' : 'Show new password'} aria-pressed={showPassword} className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-sky-500">{showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}</button></div></label>
      <label className="block text-sm">Confirm password<div className="relative mt-2"><input className="w-full rounded-lg border p-3 pr-14" type={showConfirmation ? 'text' : 'password'} autoComplete="new-password" minLength={12} required value={confirmation} onChange={e => setConfirmation(e.target.value)} /><button type="button" onClick={() => setShowConfirmation(value => !value)} aria-label={showConfirmation ? 'Hide password confirmation' : 'Show password confirmation'} aria-pressed={showConfirmation} className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-sky-500">{showConfirmation ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}</button></div></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="w-full rounded-lg bg-sky-700 p-3 text-white disabled:opacity-50" disabled={saving}>{saving ? 'Saving…' : 'Save password and sign in'}</button>
    </form>
  </main>;
}
