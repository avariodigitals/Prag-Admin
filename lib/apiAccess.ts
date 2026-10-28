import { NextResponse } from 'next/server';
import { getAccessContext, getSession } from './auth';
import { canUseModule, canUseSection } from './accessPolicy';
import type { AdminModuleKey } from './adminStore';

// Every protected route invokes this inside its handler as well as page routing.
type ApiPermission = AdminModuleKey | `b2b:${string}` | 'staff' | 'superAdmin';

export async function authorizeApi(permission: ApiPermission | ApiPermission[]) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const context = await getAccessContext(session.token);
  if (!context?.access.active) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (context.user.mustChangePassword) return NextResponse.json({ error: 'Change your temporary password first.', redirect: '/change-password' }, { status: 403 });
  const access = context.access;
  const permissions = Array.isArray(permission) ? permission : [permission];
  const allowed = permissions.some(key => key === 'superAdmin' ? access.superAdmin
    : key === 'staff' ? access.b2c || access.b2b
    : key.startsWith('b2b:') ? canUseSection(access, key.slice(4))
    : canUseModule(access, key as AdminModuleKey));
  return allowed ? null : NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}
