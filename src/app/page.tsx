import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth-guard';
import { WorkspaceShell } from '@/components/WorkspaceShell';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  return <WorkspaceShell />;
}
