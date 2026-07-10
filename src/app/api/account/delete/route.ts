import { deleteOwnAccount, validateSelfAccountDeleteRequest } from '@/account/server/account-deletion-service';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: Request): Promise<Response> {
  const supabase = await createCookieSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const user = data.user;

  if (error || !user) {
    return Response.json({ ok: false, error: { code: 'UNAUTHENTICATED', message: 'Bitte melde dich an.' } }, { status: 401 });
  }

  if (user.is_anonymous !== false) {
    return Response.json({ ok: false, error: { code: 'GUEST_NOT_ALLOWED', message: 'Gäste können keinen Account löschen.' } }, { status: 403 });
  }

  const deleteRequest = validateSelfAccountDeleteRequest(await readJson(request));

  if (!deleteRequest) {
    return Response.json({ ok: false, error: { code: 'INVALID_REQUEST', message: 'Bitte bestätige die Löschung mit LÖSCHEN.' } }, { status: 400 });
  }

  const result = await deleteOwnAccount(user.id, deleteRequest);

  if (!result.ok) {
    return Response.json({ ok: false, error: { code: result.error, message: messageForDeleteError(result.error) } }, { status: statusForDeleteError(result.error) });
  }

  await supabase.auth.signOut();

  return Response.json({ ok: true });
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function statusForDeleteError(error: string): number {
  return error === 'USER_NOT_FOUND' ? 404 : 400;
}

function messageForDeleteError(error: string): string {
  if (error === 'USER_NOT_FOUND') {
    return 'Der Account wurde nicht gefunden.';
  }

  return 'Der Account konnte nicht gelöscht werden.';
}
