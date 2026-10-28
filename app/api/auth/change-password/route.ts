import { hasSameOrigin } from '@/lib/requestOrigin';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSession } from '@/lib/auth';

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';

export async function POST(req: NextRequest) {
  if (!hasSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { password } = await req.json();
  if (typeof password !== 'string' || password.length < 12) return NextResponse.json({ error: 'Use at least 12 characters.' }, { status: 400 });
  const res = await fetch(`${WP_API_URL}/prag-core/v1/change-temporary-password`, {
    method: 'POST', headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }), cache: 'no-store',
  });
  if (!res.ok) return NextResponse.json({ error: 'Could not change password. Try again or use the reset link in your welcome email.' }, { status: res.status });
  const cookieStore = await cookies();
  cookieStore.delete('admin_token');
  cookieStore.delete('admin_user');
  return NextResponse.json({ success: true });
}
