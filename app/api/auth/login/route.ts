import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getAccessContext } from '@/lib/auth';

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';

export async function POST(req: NextRequest) {
  const { username, password } = await req.json();

  const wpRes = await fetch(`${WP_API_URL}/jwt-auth/v1/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({ username, password }),
  });

  if (!wpRes.ok) return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });

  const data = await wpRes.json();

  const context = await getAccessContext(data.token);
  if (!context?.access.active || (!context.access.b2c && !context.access.b2b)) {
    return NextResponse.json({ error: 'This account has no active portal permissions. Contact an administrator.' }, { status: 403 });
  }
  const userData = context.user;
  const cookieStore = await cookies();
  const opts = { httpOnly: true, secure: process.env.NODE_ENV === 'production', path: '/', sameSite: 'lax' as const, maxAge: 60 * 60 * 24 * 7 };
  cookieStore.set('admin_token', data.token, opts);
  cookieStore.set('admin_user', JSON.stringify({
    id: userData.id,
    user_display_name: data.user_display_name,
    user_email: data.user_email,
    isAdmin: true,
    roles: Array.isArray(userData.roles) ? userData.roles : [],
    portals: [ ...(context.access.b2c ? ['b2c'] : []), ...(context.access.b2b ? ['b2b'] : []) ],
  }), opts);

  return NextResponse.json({ success: true, redirect: userData.mustChangePassword ? '/change-password' : '/portal' });
}
