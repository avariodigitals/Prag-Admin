import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import ChangePasswordForm from './password-form';

export default async function ChangePasswordPage() {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!session.user.mustChangePassword) redirect('/portal');
  return <ChangePasswordForm />;
}
