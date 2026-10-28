import { cookies } from 'next/headers';
import { cache } from 'react';
import { readAdminStore } from './adminStore';
import { resolvePermissions } from './accessPolicy';

const WP_API_URL = process.env.NEXT_PUBLIC_WP_API_URL || 'https://central.prag.global/wp-json';

export async function login(username: string, password: string) {
  const res = await fetch(`${WP_API_URL}/jwt-auth/v1/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }), cache: 'no-store',
  });
  return res.ok ? res.json() : null;
}

export const getCurrentWpUser = cache(async (token: string): Promise<{
  id: number; email: string; roles: string[]; name: string; mustChangePassword: boolean;
} | null> => {
  try {
    const res = await fetch(`${WP_API_URL}/wp/v2/users/me?context=edit`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Number.isInteger(data.id) || data.id <= 0) return null;
    return { id: data.id, email: data.email ?? '', name: data.name ?? '',
      roles: Array.isArray(data.roles) ? data.roles : [],
      mustChangePassword: data.prag_must_change_password === true };
  } catch { return null; }
});

export const getAccessContext = cache(async (token: string) => {
  const user = await getCurrentWpUser(token);
  if (!user) return null;
  const store = await readAdminStore(token);
  return { user, access: resolvePermissions(user.id, user.roles, store) };
});

export async function getSession() {
  const token = (await cookies()).get('admin_token')?.value;
  if (!token) return null;
  // The unsigned admin_user cookie is display data, never an authorization source.
  const current = await getCurrentWpUser(token);
  if (!current) return null;
  return { token, user: { id: current.id, roles: current.roles,
    user_email: current.email, user_display_name: current.name,
    mustChangePassword: current.mustChangePassword } };
}

export async function isAdmin(token: string) {
  const context = await getAccessContext(token);
  return context?.access.active ?? false;
}

export async function isSuperAdmin(token: string) {
  const context = await getAccessContext(token);
  return Boolean(context?.access.active && context.access.superAdmin);
}

export async function hasPortalAccess(token: string, portal: 'b2c' | 'b2b') {
  const context = await getAccessContext(token);
  return context?.access[portal] ?? false;
}

export async function getB2BAllowedSections(token: string): Promise<string[] | null> {
  const context = await getAccessContext(token);
  if (!context?.access.b2b) return [];
  return context.access.superAdmin ? null : context.access.sections;
}
