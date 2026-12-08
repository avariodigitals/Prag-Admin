import { authorizeApi } from '@/lib/apiAccess';
import { NextResponse } from 'next/server';
import { getSession, isAdmin } from '@/lib/auth';
import { appendB2BAuditLog, readB2BAdminStore, updateB2BAdminStore } from '@/lib/b2bAdminStore';

function popupValidationError(value: unknown, site: string): string | null {
  if (!value || typeof value !== 'object') return null;
  const popup = value as Record<string, unknown>;
  if (popup.enabled !== true) return null;

  const href = typeof popup.ctaHref === 'string' ? popup.ctaHref.trim() : '';
  const validHref = (href.startsWith('/') && !href.startsWith('//'))
    || /^(https?:|mailto:|tel:)/i.test(href);
  const hasTargetPages = Array.isArray(popup.targetPages)
    && popup.targetPages.some((route) => typeof route === 'string' && route.startsWith('/'));
  const hasFlyerImage = [popup.imageUrl, popup.mobileImageUrl]
    .some((image) => typeof image === 'string' && image.trim());

  if (!hasFlyerImage || !validHref || !hasTargetPages) {
    return `${site} popup needs a flyer image, valid destination URL, and at least one target page before it can be enabled.`;
  }
  return null;
}

export async function GET() {
  const denied = await authorizeApi('superAdmin');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!(await isAdmin(session.token))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const store = await readB2BAdminStore();
  return NextResponse.json({ settings: store.settings });
}

export async function PUT(req: Request) {
  const denied = await authorizeApi('superAdmin');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!(await isAdmin(session.token))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await req.json();
  const settings = body?.settings ?? body;
  const validationError = popupValidationError(settings?.popup, 'Prag B2B')
    ?? popupValidationError(settings?.b2cPopup, 'Prag main site');
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });

  const store = await updateB2BAdminStore((current) => ({
    ...current,
    settings: {
      ...current.settings,
      ...settings,
    },
  }));

  await appendB2BAuditLog({
    actor: session.user?.user_email ?? 'admin',
    action: 'update',
    target: 'b2b settings',
    details: 'Updated b2b settings from admin workspace',
  });

  return NextResponse.json({ settings: store.settings });
}
