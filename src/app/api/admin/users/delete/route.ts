import { adminErrorResponse, readAdminJson } from '@/admin/server/admin-api';
import { requireAdminIdentity } from '@/admin/server/admin-auth';
import { deleteUserAccountByAdmin, validateAccountDeleteRequest } from '@/account/server/account-deletion-service';

export async function POST(request: Request): Promise<Response> {
  try {
    const admin = await requireAdminIdentity();
    const deleteRequest = validateAccountDeleteRequest(await readAdminJson(request));

    if (!deleteRequest) {
      return deleteErrorResponse('INVALID_REQUEST');
    }

    const result = await deleteUserAccountByAdmin(admin.userId, deleteRequest);

    if (!result.ok) {
      return deleteErrorResponse(result.error);
    }

    return Response.json({ ok: true, targetUserId: result.targetUserId });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

function deleteErrorResponse(error: string): Response {
  return Response.json(
    {
      ok: false,
      error: {
        code: error,
        message: messageForDeleteError(error),
      },
    },
    { status: statusForDeleteError(error) },
  );
}

function statusForDeleteError(error: string): number {
  switch (error) {
    case 'INVALID_REQUEST':
      return 400;
    case 'USER_NOT_FOUND':
      return 404;
    case 'SELF_DELETE_NOT_ALLOWED':
      return 409;
    default:
      return 500;
  }
}

function messageForDeleteError(error: string): string {
  switch (error) {
    case 'SELF_DELETE_NOT_ALLOWED':
      return 'Admins können sich nicht selbst löschen.';
    case 'USER_NOT_FOUND':
      return 'Der Spieler wurde nicht gefunden.';
    case 'INVALID_REQUEST':
      return 'Bitte Spieler, Grund und Bestätigung prüfen.';
    default:
      return 'Der Spieler konnte nicht gelöscht werden.';
  }
}
