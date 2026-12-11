import { NextRequest, NextResponse } from 'next/server';
import { getAccessContext, getSession } from '@/lib/auth';
import { appendAuditLog, readAdminStore, updateAdminStore } from '@/lib/adminStore';
import { readB2BAdminStore, updateB2BAdminStore } from '@/lib/b2bAdminStore';
import { revalidateMarketingFrontends } from '@/lib/revalidateFrontend';
import { hasSameOrigin } from '@/lib/requestOrigin';

type ScriptFields = { head: string; body: string; footer: string };
const emptyScripts = (): ScriptFields => ({ head: '', body: '', footer: '' });

function sanitizeScripts(input: unknown): ScriptFields {
  if (!input || typeof input !== 'object') throw new Error('Script fields are required.');
  const value = input as Record<string, unknown>;
  const scripts = emptyScripts();
  for (const key of ['head', 'body', 'footer'] as const) {
    if (typeof value[key] !== 'string') throw new Error(`Invalid ${key} script field.`);
    if (value[key].length > 60_000) throw new Error(`${key} script field exceeds the 60,000 character limit.`);
    scripts[key] = value[key];
  }
  return scripts;
}

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const context = await getAccessContext(session.token);
  const access = context?.access.marketingScriptsAccess ?? 'none';
  if (access === 'none') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const [b2b, store] = await Promise.all([readB2BAdminStore(), readAdminStore()]);
  return NextResponse.json({
    access,
    sites: {
      corporate: { head: b2b.settings.scripts.head, body: b2b.settings.scripts.body, footer: b2b.settings.scripts.footer },
      shop: { head: store.tracking.customHeadScripts, body: store.tracking.customBodyScripts, footer: store.tracking.customFooterScripts },
    },
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PUT(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const context = await getAccessContext(session.token);
  if (context?.access.marketingScriptsAccess !== 'manage') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const body = await request.json().catch(() => null) as { site?: unknown; scripts?: unknown } | null;
  if (body?.site !== 'corporate' && body?.site !== 'shop') return NextResponse.json({ error: 'Invalid site.' }, { status: 400 });
  try {
    const scripts = sanitizeScripts(body.scripts);
    if (body.site === 'corporate') {
      await updateB2BAdminStore((current) => ({
        ...current,
        settings: { ...current.settings, scripts: { ...current.settings.scripts, ...scripts } },
      }));
    } else {
      await updateAdminStore((current) => ({
        ...current,
        tracking: {
          ...current.tracking,
          customHeadScripts: scripts.head,
          customBodyScripts: scripts.body,
          customFooterScripts: scripts.footer,
        },
      }));
    }
    await appendAuditLog({
      actorEmail: context.user.email,
      action: 'marketing_custom_scripts.updated',
      target: body.site,
      details: `Updated legacy custom script fields: ${Object.keys(scripts).join(', ')}. Contents omitted from audit.`,
    });
    if (process.env.NODE_ENV === 'production') {
      const propagation = await revalidateMarketingFrontends();
      if (!propagation.success) return NextResponse.json({ success: false, saved: true, error: 'Scripts saved, but a frontend cache invalidation failed. Retry Save to propagate the change.' }, { status: 502 });
    }
    return NextResponse.json({ success: true, scripts });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save scripts.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
