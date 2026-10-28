import { hasSameOrigin } from '@/lib/requestOrigin';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/apiAccess';
import { getSession } from '@/lib/auth';
import { appendAuditLog } from '@/lib/adminStore';

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!hasSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const denied = await authorizeApi('superAdmin');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id)) return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
  let res: Response;
  try {
    res = await fetch(`${WP_API_URL}/prag-core/v1/users/${id}/resend-welcome`, {
      method: 'POST', headers: { Authorization: `Bearer ${session.token}` }, cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ error: 'Could not confirm the reset or email status. Refresh the user list before retrying.' }, { status: 502 });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) return NextResponse.json({ error: res.status === 404
    ? 'Install the updated Prag Core plugin on Central before resending access emails. No password was changed by this request.'
    : data?.message || 'The email could not be confirmed. Check the account and mail settings before retrying.' }, { status: res.status });
  try {
    await appendAuditLog({ actorEmail: session.user.user_email, action: 'user.access-email.resent', target: `user:${id}`, details: 'Replaced temporary password and sent account access email.' });
  } catch {
    // Do not report a mail failure after the password and mail operation succeeded.
  }
  return NextResponse.json({ success: true, message: data.message });
}
