import { redirect } from 'next/navigation';
import { getAccessContext, getSession } from '@/lib/auth';
import { firstB2CRoute } from '@/lib/accessPolicy';
import PortalClient from './portal-client';

export default async function PortalPage() {
  const session = await getSession();
  if (!session) redirect('/login');
  const context = await getAccessContext(session.token);
  if (!context?.access.active) redirect('/login?error=unauthorized');
  if (context.user.mustChangePassword) redirect('/change-password');
  return <PortalClient canAccessB2B={context.access.b2b} canAccessB2C={context.access.b2c} b2cHref={firstB2CRoute(context.access)} />;
}
