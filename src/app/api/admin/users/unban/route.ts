import { adminErrorResponse, readAdminJson } from '@/admin/server/admin-api';
import { requireAdminIdentity } from '@/admin/server/admin-auth';
import { unbanAdminUser, validateAdminUnbanRequest } from '@/admin/server/admin-ban-service';

export async function POST(request: Request): Promise<Response> {
  try {
    const admin = await requireAdminIdentity();
    const unbanRequest = validateAdminUnbanRequest(await readAdminJson(request));

    if (!unbanRequest) {
      return adminUnbanErrorResponse('INVALID_REQUEST');
    }

    const result = await unbanAdminUser(admin.userId, unbanRequest);

    if (!result.ok) {
      return adminUnbanErrorResponse(result.error);
    }

    return Response.json({ ok: true, unban: result });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

function adminUnbanErrorResponse(error: string): Response {
  return Response.json(
    {
      ok: false,
      error: {
        code: error,
        message: messageForUnbanError(error),
      },
    },
    { status: statusForUnbanError(error) },
  );
}

function statusForUnbanError(error: string): number {
  switch (error) {
    case 'INVALID_REQUEST':
      return 400;
    case 'USER_NOT_FOUND':
    case 'ADMIN_NOT_FOUND':
      return 404;
    default:
      return 500;
  }
}

function messageForUnbanError(error: string): string {
  switch (error) {
    case 'USER_NOT_FOUND':
      return 'Der Spieler wurde nicht gefunden.';
    case 'ADMIN_NOT_FOUND':
      return 'Das Admin-Profil wurde nicht gefunden.';
    case 'INVALID_REQUEST':
      return 'Bitte Spieler und Entsperrgrund prüfen.';
    default:
      return 'Der Spieler konnte nicht entsperrt werden.';
  }
}
