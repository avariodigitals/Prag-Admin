import { redirect } from 'next/navigation';
import { getAccessContext, getSession, isAdmin, isSuperAdmin } from '@/lib/auth';
import DashboardShell from '@/components/DashboardShell';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');

  const admin = await isAdmin(session.token);
  if (!admin) redirect('/login?error=unauthorized');
  const superAdmin = await isSuperAdmin(session.token);

  const context = await getAccessContext(session.token);
  if (!context?.access.active) redirect('/login?error=unauthorized');
  if (context.user.mustChangePassword) redirect('/change-password');
  const allowedModules = context.access.b2c ? context.access.modules : [];
  const allowedB2BSections = context.access.b2b ? context.access.sections ?? undefined : [];

  return (
    <DashboardShell
      displayName={session.user?.user_display_name ?? 'Admin'}
      email={session.user?.user_email ?? ''}
      canManageAccess={superAdmin}
      allowedModules={allowedModules}
      allowedB2BSections={allowedB2BSections}
    >
      {children}
    </DashboardShell>
  );
}
