import { AdminAuthError } from './admin-auth';

export function adminErrorResponse(error: unknown): Response {
  if (error instanceof AdminAuthError) {
    return Response.json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: error.status },
    );
  }

  return Response.json(
    {
      ok: false,
      error: {
        code: 'ADMIN_REQUEST_FAILED',
        message: 'Die Admin-Aktion konnte nicht ausgeführt werden.',
      },
    },
    { status: 500 },
  );
}

export async function readAdminJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
