import { randomBytes } from 'node:crypto';
import { authorizeApi } from '@/lib/apiAccess';
import { NextRequest, NextResponse } from 'next/server';
import { getSession, getCurrentWpUser, isSuperAdmin } from '@/lib/auth';
import { ADMIN_MODULE_KEYS, appendAuditLog, B2B_SECTION_KEYS, readAdminStore, updateAdminStore } from '@/lib/adminStore';

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';

const ROLE_OPTIONS = [
  'administrator',
  'shop_manager',
  'editor',
  'author',
  'contributor',
  'subscriber',
  'customer',
] as const;

interface WpUserRecord {
  id: number;
  name: string;
  slug: string;
  username?: string;
  email: string;
  roles?: string[];
}

async function fetchAllWpUsers(token: string): Promise<WpUserRecord[]> {
  const users: WpUserRecord[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const wpRes = await fetch(`${WP_API_URL}/wp/v2/users?per_page=100&page=${page}&context=edit`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });

    if (!wpRes.ok) {
      throw new Error(String(wpRes.status));
    }

    const pageUsers = (await wpRes.json()) as WpUserRecord[];
    users.push(...pageUsers);

    const totalHeader = Number(wpRes.headers.get('X-WP-TotalPages') ?? '1');
    totalPages = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : 1;
    page += 1;
  }

  return users;
}

function sanitizeRole(role: string) {
  return ROLE_OPTIONS.includes(role as (typeof ROLE_OPTIONS)[number]) ? role : 'customer';
}

function sanitizeB2BSections(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  const next = value
    .map((entry) => String(entry))
    .filter((entry): entry is (typeof B2B_SECTION_KEYS)[number] =>
      (B2B_SECTION_KEYS as readonly string[]).includes(entry)
    );
  return Array.from(new Set(next));
}

function sanitizeB2CModules(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  const next = value
    .map((entry) => String(entry))
    .filter((entry): entry is (typeof ADMIN_MODULE_KEYS)[number] =>
      (ADMIN_MODULE_KEYS as readonly string[]).includes(entry)
    );
  return Array.from(new Set(next));
}

export async function GET() {
  const denied = await authorizeApi('superAdmin');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const ok = await isSuperAdmin(session.token);
  if (!ok) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  let wpUsers: WpUserRecord[] = [];
  try {
    wpUsers = await fetchAllWpUsers(session.token);
  } catch (error) {
    const status = Number((error as Error).message);
    return NextResponse.json({ error: 'Failed to fetch users from WordPress.' }, { status: Number.isFinite(status) ? status : 500 });
  }
  const store = await readAdminStore();

  const users = wpUsers.map((user) => {
    const state = store.users[String(user.id)] ?? { active: true, portals: ['b2c'] };
    return {
      id: user.id,
      name: user.name,
      username: user.username || user.slug,
      email: user.email,
      roles: Array.isArray(user.roles) ? user.roles : [],
      active: state.active,
      portals: state.portals,
      b2bSections: Array.isArray(state.b2bSections) ? state.b2bSections : [],
      b2cModules: Array.isArray(state.b2cModules) ? state.b2cModules : [],
      marketingIntegrationsAccess: state.marketingIntegrationsAccess ?? 'role',
    };
  });

  return NextResponse.json({
    users,
    roles: ROLE_OPTIONS,
  });
}

export async function POST(req: NextRequest) {
  const denied = await authorizeApi('superAdmin');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const ok = await isSuperAdmin(session.token);
  if (!ok) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await req.json();
  const payload = {
    username: String(body.username ?? '').trim(),
    name: String(body.name ?? '').trim(),
    email: String(body.email ?? '').trim(),
    password: typeof body.password === 'string' && body.password ? body.password : randomBytes(18).toString('base64url'),
    roles: [sanitizeRole(String(body.role ?? 'customer'))],
  };

  if (!payload.username || !payload.email) {
    return NextResponse.json({ error: 'Username and email are required.' }, { status: 400 });
  }

  if (payload.password.length < 12) return NextResponse.json({ error: 'Temporary password must be at least 12 characters, or leave it blank to generate one.' }, { status: 400 });

  const wpRes = await fetch(`${WP_API_URL}/wp/v2/users`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!wpRes.ok) {
    const err = await wpRes.text();
    return NextResponse.json({ error: err || 'Failed to create user.' }, { status: wpRes.status });
  }

  const created = await wpRes.json();
  let accessSaveFailed = false;
  try {
    await updateAdminStore((current) => ({
      ...current,
      users: {
        ...current.users,
        [String(created.id)]: {
          active: true,
          portals: Array.isArray(body.portals) ? body.portals.filter((portal: unknown) => portal === 'b2c' || portal === 'b2b') : ['b2c'],
          b2bSections: sanitizeB2BSections(body.b2bSections),
          b2cModules: sanitizeB2CModules(body.b2cModules),
          marketingIntegrationsAccess: ['none', 'view', 'manage'].includes(body.marketingIntegrationsAccess) ? body.marketingIntegrationsAccess : undefined,
        },
      },
    }));

    const actor = await getCurrentWpUser(session.token);
    await appendAuditLog({
      actorEmail: actor?.email ?? session.user?.user_email ?? 'unknown',
      action: 'user.created',
      target: `user:${created.id}`,
      details: `Created ${created.email} with role ${payload.roles[0]}.`,
    });
  } catch {
    accessSaveFailed = true;
  }

  const welcomeEmailSent = created.prag_welcome_email_status === 'sent';
  return NextResponse.json({ success: true, user: created, welcomeEmailSent, accessSaveFailed,
    message: accessSaveFailed ? 'User created, but portal access or the audit record could not be saved. Refresh the user list and update the existing account; do not create it again.'
      : welcomeEmailSent ? 'User created. Welcome email sent with their sign-in details.'
      : 'User created, but the welcome email was not confirmed. Check the Prag Core plugin and mail settings; do not create the account again.' });
}

export async function PUT(req: NextRequest) {
  const denied = await authorizeApi('superAdmin');
  if (denied) return denied;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const ok = await isSuperAdmin(session.token);
  if (!ok) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await req.json();
  const userIds = Array.isArray(body.userIds)
    ? body.userIds.map((value: unknown) => Number(value)).filter((value: number) => Number.isFinite(value) && value > 0)
    : [];
  const singleUserId = Number(body.userId);
  const targetIds = userIds.length > 0
    ? Array.from(new Set(userIds))
    : (Number.isFinite(singleUserId) && singleUserId > 0 ? [singleUserId] : []);

  if (targetIds.length === 0) {
    return NextResponse.json({ error: 'Missing userId or userIds.' }, { status: 400 });
  }

  const nextPassword = typeof body.password === 'string' ? body.password.trim() : '';
  if (nextPassword && nextPassword.length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
  }

  if ((typeof body.role === 'string' || Boolean(nextPassword)) && targetIds.length === 1) {
    const wpUpdatePayload: { roles?: string[]; password?: string } = {};
    if (typeof body.role === 'string') {
      wpUpdatePayload.roles = [sanitizeRole(body.role)];
    }
    if (nextPassword) {
      wpUpdatePayload.password = nextPassword;
    }

    const wpRes = await fetch(`${WP_API_URL}/wp/v2/users/${targetIds[0]}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(wpUpdatePayload),
    });

    if (!wpRes.ok) {
      const err = await wpRes.text();
      return NextResponse.json({ error: err || 'Failed to update user.' }, { status: wpRes.status });
    }
  }

  const updatedStore = await updateAdminStore((current) => {
    const users = { ...current.users };

    for (const userId of targetIds) {
      const existing = users[String(userId)] ?? { active: true, portals: ['b2c'] as ('b2c' | 'b2b')[] };
      const nextPortals = Array.isArray(body.portals)
        ? body.portals
            .filter((portal: unknown): portal is 'b2c' | 'b2b' => portal === 'b2c' || portal === 'b2b')
        : existing.portals;
      users[String(userId)] = {
        ...existing,
        active: typeof body.active === 'boolean' ? body.active : existing.active,
        portals: nextPortals,
        b2bSections: sanitizeB2BSections(body.b2bSections) ?? existing.b2bSections,
        b2cModules: sanitizeB2CModules(body.b2cModules) ?? existing.b2cModules,
        marketingIntegrationsAccess: body.marketingIntegrationsAccess === 'role' ? undefined
          : ['none', 'view', 'manage'].includes(body.marketingIntegrationsAccess) ? body.marketingIntegrationsAccess : existing.marketingIntegrationsAccess,
      };
    }

    return {
      ...current,
      users,
    };
  });

  const actor = await getCurrentWpUser(session.token);
  await appendAuditLog({
    actorEmail: actor?.email ?? session.user?.user_email ?? 'unknown',
    action: targetIds.length > 1 ? 'user.bulk.updated' : 'user.updated',
    target: targetIds.length > 1 ? `users:${targetIds.join(',')}` : `user:${targetIds[0]}`,
    details: `Updated access state. active=${typeof body.active === 'boolean' ? (body.active ? 'yes' : 'no') : 'unchanged'}. password=${nextPassword ? 'reset' : 'unchanged'}.`,
  });

  return NextResponse.json({
    success: true,
    updated: targetIds.map((id) => ({
      userId: id,
      active: updatedStore.users[String(id)]?.active ?? true,
      portals: updatedStore.users[String(id)]?.portals ?? ['b2c'],
      b2bSections: updatedStore.users[String(id)]?.b2bSections ?? [],
      b2cModules: updatedStore.users[String(id)]?.b2cModules ?? [],
      marketingIntegrationsAccess: updatedStore.users[String(id)]?.marketingIntegrationsAccess ?? 'none',
    })),
  });
}
