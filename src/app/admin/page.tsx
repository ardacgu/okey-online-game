import Link from 'next/link';
import { AdminPanel } from '@/admin/client/AdminPanel';
import { AdminAuthError, requireAdminIdentity } from '@/admin/server/admin-auth';

export default async function AdminPage() {
  const access = await readAdminAccess();

  if (!access.ok) {
    return (
      <main className="okey-page okey-admin-page">
        <section className="okey-admin-access-card" aria-labelledby="admin-access-title">
          <p className="okey-home-kicker">Admin</p>
          <h1 id="admin-access-title">Kein Zugriff</h1>
          <p>{accessMessage(access.error)}</p>
          <Link className="okey-home-button okey-home-button-secondary" href="/">
            Zur Startseite
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="okey-page okey-admin-page">
      <AdminPanel />
    </main>
  );
}

async function readAdminAccess(): Promise<
  Readonly<{ ok: true } | { ok: false; error: unknown }>
> {
  try {
    await requireAdminIdentity();
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

function accessMessage(error: unknown): string {
  if (error instanceof AdminAuthError && error.code === 'ADMIN_NOT_CONFIGURED') {
    return 'Setze lokal ADMIN_USER_IDS auf deine Supabase-User-ID und starte den Dev-Server neu.';
  }

  if (error instanceof AdminAuthError && error.code === 'UNAUTHENTICATED') {
    return 'Bitte melde dich mit einem Admin-Konto an.';
  }

  return 'Dieser Bereich ist nur für konfigurierte Admins verfügbar.';
}
