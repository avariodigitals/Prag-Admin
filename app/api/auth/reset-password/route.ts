import { NextRequest, NextResponse } from 'next/server';
import { hasSameOrigin } from '@/lib/requestOrigin';

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const body = await request.json().catch(() => null) as { login?: unknown; key?: unknown; password?: unknown } | null;
  const login = typeof body?.login === 'string' ? body.login.trim() : '';
  const key = typeof body?.key === 'string' ? body.key.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!login || login.length > 100 || !key || key.length > 256 || password.length < 12 || password.length > 256) {
    return NextResponse.json({ error: 'This password setup link is invalid or expired. Request a new invitation.' }, { status: 400 });
  }
  try {
    const response = await fetch(`${WP_API_URL}/prag-core/v1/portal/reset-password`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, key, password }), cache: 'no-store', signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return NextResponse.json({ error: 'This password setup link is invalid or expired. Ask the PRAG portal administrator to resend your invitation.' }, { status: response.status >= 500 ? 502 : 400 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Password setup is temporarily unavailable. Please try again.' }, { status: 502 });
  }
}
