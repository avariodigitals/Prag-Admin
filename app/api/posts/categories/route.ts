import { authorizeApi } from '@/lib/apiAccess';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { appendAuditLog } from '@/lib/adminStore';

const WP = `${process.env.NEXT_PUBLIC_WP_API_URL ?? 'https://central.prag.global/wp-json'}/wp/v2`;

export async function GET() {
  const denied = await authorizeApi('blog');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const res = await fetch(`${WP}/categories?per_page=100&hide_empty=false&orderby=name&order=asc`, {
    headers: { Authorization: `Bearer ${session.token}` },
    cache: 'no-store',
  });
  if (!res.ok) return NextResponse.json({ error: 'WP category fetch failed' }, { status: res.status });
  return NextResponse.json(await res.json());
}

export async function POST(req: NextRequest) {
  const denied = await authorizeApi('blog');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const payload = await req.json();
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  if (!name) return NextResponse.json({ error: 'Category name is required' }, { status: 400 });

  const res = await fetch(`${WP}/categories`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    return NextResponse.json(
      { error: error?.message ?? 'WP category create failed' },
      { status: res.status },
    );
  }
  const created = await res.json();
  await appendAuditLog({
    actorEmail: session.user?.user_email ?? 'unknown',
    action: 'post.category.created',
    target: `category:${created.id}`,
    details: `Created blog category ${created.name}`,
  });
  return NextResponse.json(created);
}
