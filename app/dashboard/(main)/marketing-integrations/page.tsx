import MarketingIntegrationsClient from './MarketingIntegrationsClient';
import { notFound } from 'next/navigation';
import { getAccessContext, getSession } from '@/lib/auth';

export default async function MarketingIntegrationsPage() {
  const session = await getSession();
  const context = session ? await getAccessContext(session.token) : null;
  if (!context || (context.access.marketingIntegrationsAccess === 'none' && context.access.marketingScriptsAccess === 'none')) notFound();
  return <MarketingIntegrationsClient />;
}
