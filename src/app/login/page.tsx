import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession, sanitizeRedirectPath } from '@/lib/auth-guard';
import { getRuntimeEnvVar } from '@/lib/kv-storage';
import { LoginScreen } from '@/components/auth/LoginScreen';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Entrar · JVRG Infinite Sky',
  description: 'Acesso privado ao workspace JVRG Infinite Sky.',
  robots: {
    index: false,
    follow: false,
  },
};

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolvedSearchParams = await searchParams;
  const rawNext = resolvedSearchParams.next;
  const nextCandidate = Array.isArray(rawNext) ? rawNext[0] : rawNext;
  const safeNext = sanitizeRedirectPath(nextCandidate);

  const session = await getServerSession();
  if (session) {
    redirect(safeNext);
  }

  const turnstileSiteKey = await getRuntimeEnvVar('TURNSTILE_SITE_KEY');

  return (
    <LoginScreen
      nextPath={safeNext}
      turnstileSiteKey={turnstileSiteKey}
    />
  );
}
