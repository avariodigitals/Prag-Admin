import { notFound } from 'next/navigation';
import { getAccessContext, getSession } from '@/lib/auth';
import MarketingAgencyAccessClient from './MarketingAgencyAccessClient';

export default async function MarketingAgencyAccessPage() {
  const session = await getSession();
  const context = session ? await getAccessContext(session.token) : null;
  if (!context?.access.active || !context.access.modules.includes('blog')) notFound();
  return <MarketingAgencyAccessClient />;
}
