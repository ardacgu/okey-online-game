import { AuthForm } from '@/components/auth/AuthForm';

export default async function AuthPage({ searchParams }: { searchParams: Promise<{ mode?: string; next?: string }> }) {
  const { mode } = await searchParams;

  return (
    <main className="okey-page okey-auth-page">
      <AuthForm initialMode={mode === 'register' ? 'register' : 'login'} nextPath="/online" />
    </main>
  );
}
