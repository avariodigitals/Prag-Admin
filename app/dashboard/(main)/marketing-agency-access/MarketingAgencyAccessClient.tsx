'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, MailPlus, ShieldCheck, XCircle } from 'lucide-react';

type Invite = { userId: number; email: string; expiresAt: string; invitedBy: string; active: boolean; expired: boolean; emailSent: boolean };

function dateInput(daysFromNow: number) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function expiryDate(value: string) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function MarketingAgencyAccessClient() {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [expiresAt, setExpiresAt] = useState(dateInput(7));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);

  async function loadInvites() {
    try {
      const response = await fetch('/api/admin/marketing-agency-invites', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load agency access.');
      setInvites(data.invites ?? []);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Could not load agency access.');
      setError(true);
    } finally { setLoading(false); }
  }

  useEffect(() => { void Promise.resolve().then(loadInvites); }, []);

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true); setMessage(''); setError(false);
    try {
      const response = await fetch('/api/admin/marketing-agency-invites', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name, expiresAt }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not send the invitation.');
      setMessage(data.message || 'Invitation created.');
      setEmail(''); setName(''); setExpiresAt(dateInput(7));
      await loadInvites();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Could not send the invitation.');
      setError(true);
    } finally { setSaving(false); }
  }

  async function updateInvite(invite: Invite, active: boolean, newExpiry?: string) {
    setSaving(true); setMessage(''); setError(false);
    try {
      const response = await fetch('/api/admin/marketing-agency-invites', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: invite.userId, active, ...(newExpiry ? { expiresAt: newExpiry } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update agency access.');
      setMessage(active ? 'Agency access updated.' : 'Agency access revoked.');
      await loadInvites();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Could not update agency access.');
      setError(true);
    } finally { setSaving(false); }
  }

  async function resendInvite(invite: Invite) {
    setSaving(true); setMessage(''); setError(false);
    try {
      const response = await fetch('/api/admin/marketing-agency-invites', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: invite.userId, resend: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not resend the invitation.');
      setMessage(data.message || 'Agency invitation email sent.');
      await loadInvites();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Could not resend the invitation.');
      setError(true);
    } finally { setSaving(false); }
  }

  return <div className="max-w-5xl space-y-6">
    <header>
      <h1 className="text-2xl font-bold text-gray-900">Temporary Integration Access</h1>
      <p className="mt-1 max-w-3xl text-sm text-gray-600">Invite an agency contact or another individual to manage only Marketing Integrations and the existing corporate/shop head, body, and footer script fields. They receive no blog, user, product, order, or site-settings access. Access expires automatically and can be revoked at any time.</p>
    </header>

    <form onSubmit={(event) => void invite(event)} className="grid gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:grid-cols-2">
      <label className="space-y-1 text-sm font-medium text-gray-700">Invitee name
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} className="w-full rounded-lg border border-gray-200 p-2.5" autoComplete="name" />
      </label>
      <label className="space-y-1 text-sm font-medium text-gray-700">Invitee email
        <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border border-gray-200 p-2.5" autoComplete="email" />
      </label>
      <label className="space-y-1 text-sm font-medium text-gray-700">Access expires
        <input type="date" required min={dateInput(1)} max={dateInput(90)} value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className="w-full rounded-lg border border-gray-200 p-2.5" />
        <span className="block text-xs font-normal text-gray-500">Choose a date within 90 days. Default: 7 days.</span>
      </label>
      <div className="flex items-end">
        <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-sky-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <MailPlus size={16} />} Send scoped invite
        </button>
      </div>
    </form>

    {message && <p role="status" className={`flex items-center gap-2 text-sm ${error ? 'text-rose-700' : 'text-emerald-700'}`}><AlertCircle size={16} />{message}</p>}

    <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2"><ShieldCheck className="text-sky-700" size={18} /><h2 className="font-semibold text-gray-900">Invited accounts</h2></div>
      {loading ? <p className="text-sm text-gray-500">Loading invitations…</p> : invites.length === 0 ? <p className="text-sm text-gray-500">No agency invitations yet.</p> : <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead><tr className="border-b text-xs uppercase text-gray-500"><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">Invited by</th><th className="py-2 pr-3">Expires</th><th className="py-2 pr-3">Email status</th><th className="py-2">Access</th></tr></thead>
          <tbody>{invites.map((invite) => {
            const currentlyActive = invite.active && !invite.expired;
            return <tr key={invite.userId} className="border-b last:border-0">
              <td className="py-3 pr-3 font-medium text-gray-900">{invite.email}</td>
              <td className="py-3 pr-3 text-gray-600">{invite.invitedBy || '—'}</td>
              <td className="py-3 pr-3 text-gray-600">{expiryDate(invite.expiresAt)}</td>
              <td className="py-3 pr-3 text-gray-600">{invite.emailSent ? 'Sent' : 'Not confirmed'}</td>
              <td className="py-3">
                {currentlyActive ? <button type="button" disabled={saving} onClick={() => void updateInvite(invite, false)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 disabled:opacity-50"><XCircle size={14} />Revoke</button>
                  : <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500">{invite.expired ? 'Expired' : invite.emailSent ? 'Revoked' : 'Inactive'}</span>
                    {!invite.emailSent && <button type="button" disabled={saving} onClick={() => void resendInvite(invite)} className="rounded-lg border border-amber-200 px-3 py-1.5 text-xs font-medium text-amber-700 disabled:opacity-50">Resend invite</button>}
                    {invite.emailSent && <button type="button" disabled={saving} onClick={() => void updateInvite(invite, true, dateInput(7))} className="rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-medium text-sky-700 disabled:opacity-50">Reactivate 7 days</button>}
                  </div>}
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </section>
  </div>;
}
