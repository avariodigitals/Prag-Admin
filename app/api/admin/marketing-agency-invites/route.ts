import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAccessContext, getSession } from '@/lib/auth';
import { appendAuditLog, readAdminStore, updateAdminStore } from '@/lib/adminStore';
import { hasSameOrigin } from '@/lib/requestOrigin';

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';
const MAX_INVITE_DAYS = 90;

function serviceAuthorization() {
  const username = process.env.WP_APP_USER;
  const password = process.env.WP_APP_PASSWORD;
  if (!username || !password) return null;
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
}

function validExpiry(value: unknown) {
  if (typeof value !== 'string') return null;
  const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T23:59:59.999Z` : value;
  const timestamp = Date.parse(dateValue);
  const now = Date.now();
  const max = now + MAX_INVITE_DAYS * 24 * 60 * 60 * 1000;
  if (!Number.isFinite(timestamp) || timestamp <= now || timestamp > max) return null;
  return new Date(timestamp).toISOString();
}

async function getInviter() {
  const session = await getSession();
  if (!session) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const context = await getAccessContext(session.token);
  if (!context?.access.active || !context.access.modules.includes('blog')) {
    return { response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }
  return { session, context };
}

export async function GET() {
  const auth = await getInviter();
  if (auth.response) return auth.response;
  const store = await readAdminStore();
  const invites = Object.entries(store.users).flatMap(([id, state]) => state.marketingAgencyInvite ? [{
    userId: Number(id),
    email: state.marketingAgencyInviteEmail ?? '',
    expiresAt: state.marketingAgencyInviteExpiresAt ?? '',
    invitedBy: state.marketingAgencyInvitedBy ?? '',
    active: state.marketingAgencyInviteActive === true && state.active,
    expired: !state.marketingAgencyInviteExpiresAt || !Number.isFinite(Date.parse(state.marketingAgencyInviteExpiresAt)) || Date.parse(state.marketingAgencyInviteExpiresAt) <= Date.now(),
    emailSent: state.marketingAgencyInviteEmailSent === true,
  }] : []);
  return NextResponse.json({ invites }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const auth = await getInviter();
  if (auth.response) return auth.response;
  const authorization = serviceAuthorization();
  if (!authorization) return NextResponse.json({ error: 'Portal account creation is not configured. Set the WordPress service account before sending integration invites.' }, { status: 503 });

  const body = await request.json().catch(() => null) as { email?: unknown; name?: unknown; expiresAt?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid agency email address.' }, { status: 400 });
  const expiresAt = validExpiry(body?.expiresAt);
  if (!expiresAt) return NextResponse.json({ error: `Choose an expiry date within the next ${MAX_INVITE_DAYS} days.` }, { status: 400 });

  try {
    const lookup = await fetch(`${WP_API_URL}/wp/v2/users?search=${encodeURIComponent(email)}&per_page=100&context=edit`, {
      headers: { Authorization: authorization }, cache: 'no-store', signal: AbortSignal.timeout(10_000),
    });
    if (!lookup.ok) return NextResponse.json({ error: 'Could not check whether this email already has a portal account.' }, { status: 502 });
    const existing = await lookup.json() as Array<{ id: number; email?: string }>;
    const existingUser = existing.find((user) => user.email?.toLowerCase() === email);
    if (existingUser) {
      const state = (await readAdminStore()).users[String(existingUser.id)];
      if (state?.marketingAgencyInvite) return NextResponse.json({ error: 'This agency account already exists. Update or revoke its access in the invitation list.' }, { status: 409 });
      return NextResponse.json({ error: 'This email already has a PRAG portal account. Ask a PRAG administrator to grant the agency scope to that existing account.' }, { status: 409 });
    }

    const localPart = email.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24) || 'agency';
    const create = await fetch(`${WP_API_URL}/wp/v2/users`, {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: `${localPart}-agency-${randomBytes(3).toString('hex')}`,
        name: typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : 'Agency user',
        email,
        password: randomBytes(24).toString('base64url'),
        roles: ['subscriber'],
        prag_marketing_invite: true,
        prag_marketing_invite_expires_at: expiresAt,
        prag_marketing_invite_sent_by: auth.context.user.email,
      }),
      cache: 'no-store', signal: AbortSignal.timeout(10_000),
    });
    const created = await create.json().catch(() => null) as { id?: number; email?: string; prag_welcome_email_status?: string; message?: string } | null;
    if (!create.ok || !created?.id) return NextResponse.json({ error: created?.message || 'Could not create the scoped agency account.' }, { status: create.status || 502 });

    const emailSent = created.prag_welcome_email_status === 'sent';
    const invitedBy = auth.context.user.email;
    await updateAdminStore((current) => ({
      ...current,
      users: {
        ...current.users,
        [String(created.id)]: {
          active: true,
          portals: ['b2c'],
          b2cModules: ['marketingIntegrations'],
          marketingIntegrationsAccess: 'manage',
          marketingScriptsAccess: 'manage',
          marketingAgencyInvite: true,
          marketingAgencyInviteActive: emailSent,
          marketingAgencyInviteEmail: email,
          marketingAgencyInviteExpiresAt: expiresAt,
          marketingAgencyInvitedBy: invitedBy,
          marketingAgencyInviteEmailSent: emailSent,
        },
      },
    }));
    await appendAuditLog({
      actorEmail: invitedBy,
      action: 'marketing_agency.invited',
      target: email,
      details: `Created scoped agency portal access through ${expiresAt}; email ${emailSent ? 'sent' : 'not confirmed'}.`,
    });
    return NextResponse.json({ success: true, email, expiresAt, emailSent, active: emailSent,
      message: emailSent ? 'Integration invitation sent with Marketing Integrations and existing custom-script access.' : 'Account created but the invitation email was not confirmed; access remains inactive. Check portal email settings before activating it.' });
  } catch {
    return NextResponse.json({ error: 'The invite could not be completed. Refresh the invitation list before retrying.' }, { status: 502 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const auth = await getInviter();
  if (auth.response) return auth.response;
  const body = await request.json().catch(() => null) as { userId?: unknown; active?: unknown; expiresAt?: unknown; resend?: unknown } | null;
  const userId = Number(body?.userId);
  if (!Number.isInteger(userId) || userId <= 0) return NextResponse.json({ error: 'Invalid agency account.' }, { status: 400 });
  const current = await readAdminStore();
  const state = current.users[String(userId)];
  if (!state?.marketingAgencyInvite) return NextResponse.json({ error: 'Agency invitation not found.' }, { status: 404 });
  if (body?.resend === true) {
    const authorization = serviceAuthorization();
    if (!authorization) return NextResponse.json({ error: 'Portal email delivery is not configured.' }, { status: 503 });
    try {
      const response = await fetch(`${WP_API_URL}/prag-core/v1/users/${userId}/resend-welcome`, {
        method: 'POST', headers: { Authorization: authorization }, cache: 'no-store', signal: AbortSignal.timeout(10_000),
      });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) return NextResponse.json({ error: result?.message || 'Could not confirm the agency access email.' }, { status: response.status });
      const updated = await updateAdminStore((value) => ({
        ...value,
        users: { ...value.users, [String(userId)]: { ...state, marketingAgencyInviteActive: true, marketingAgencyInviteEmailSent: true } },
      }));
      const email = updated.users[String(userId)]?.marketingAgencyInviteEmail ?? 'agency account';
      await appendAuditLog({ actorEmail: auth.context.user.email, action: 'marketing_agency.invite.resent', target: email, details: 'Reset the temporary password and resent the scoped agency access email.' });
      return NextResponse.json({ success: true, active: true, message: result?.message || 'Agency invitation email sent.' });
    } catch {
      return NextResponse.json({ error: 'Could not confirm email delivery. Refresh the invitation list before retrying.' }, { status: 502 });
    }
  }
  const expiresAt = body?.expiresAt === undefined ? state.marketingAgencyInviteExpiresAt : validExpiry(body.expiresAt);
  if (!expiresAt) return NextResponse.json({ error: `Choose an expiry date within the next ${MAX_INVITE_DAYS} days.` }, { status: 400 });
  const active = typeof body?.active === 'boolean' ? body.active : state.marketingAgencyInviteActive === true;
  if (active && !state.marketingAgencyInviteEmailSent) return NextResponse.json({ error: 'Access cannot be activated until the welcome email has been confirmed.' }, { status: 409 });
  const updated = await updateAdminStore((value) => ({
    ...value,
    users: {
      ...value.users,
      [String(userId)]: { ...state, marketingAgencyInviteActive: active, marketingAgencyInviteExpiresAt: expiresAt },
    },
  }));
  const email = updated.users[String(userId)]?.marketingAgencyInviteEmail ?? 'agency account';
  await appendAuditLog({
    actorEmail: auth.context.user.email,
    action: active ? 'marketing_agency.access.updated' : 'marketing_agency.access.revoked',
    target: email,
    details: `Agency portal access ${active ? 'active' : 'revoked'}; expiry ${expiresAt}.`,
  });
  return NextResponse.json({ success: true, active, expiresAt });
}
