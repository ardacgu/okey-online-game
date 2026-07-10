import { adminErrorResponse, readAdminJson } from '@/admin/server/admin-api';
import { requireAdminIdentity } from '@/admin/server/admin-auth';
import { banAdminUser, validateAdminBanRequest } from '@/admin/server/admin-ban-service';

export async function POST(request: Request): Promise<Response> {
  try {
    const admin = await requireAdminIdentity();
    const banRequest = validateAdminBanRequest(await readAdminJson(request));

    if (!banRequest) {
      return adminBanErrorResponse('INVALID_REQUEST');
    }

    const result = await banAdminUser(admin.userId, banRequest);

    if (!result.ok) {
      return adminBanErrorResponse(result.error);
    }

    return Response.json({ ok: true, ban: result });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

function adminBanErrorResponse(error: string): Response {
  return Response.json(
    {
      ok: false,
      error: {
        code: error,
        message: messageForBanError(error),
      },
    },
    { status: statusForBanError(error) },
  );
}

function statusForBanError(error: string): number {
  switch (error) {
    case 'INVALID_REQUEST':
      return 400;
    case 'USER_NOT_FOUND':
    case 'ADMIN_NOT_FOUND':
      return 404;
    case 'SELF_BAN_NOT_ALLOWED':
      return 409;
    default:
      return 500;
  }
}

function messageForBanError(error: string): string {
  switch (error) {
    case 'SELF_BAN_NOT_ALLOWED':
      return 'Admins können sich nicht selbst sperren.';
    case 'USER_NOT_FOUND':
      return 'Der Spieler wurde nicht gefunden.';
    case 'ADMIN_NOT_FOUND':
      return 'Das Admin-Profil wurde nicht gefunden.';
    case 'INVALID_REQUEST':
      return 'Bitte Spieler, Dauer und Sperrgrund prüfen.';
    default:
      return 'Der Spieler konnte nicht gesperrt werden.';
  }
}
