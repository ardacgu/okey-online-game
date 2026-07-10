import { registerAccount, validateAccountRegistrationRequest } from '@/account/server/account-registration-service';

export async function POST(request: Request): Promise<Response> {
  const registrationRequest = validateAccountRegistrationRequest(await readJson(request));

  if (!registrationRequest) {
    return registrationErrorResponse('INVALID_REQUEST', 'Registrierungsdaten sind ungültig.', 400);
  }

  const result = await registerAccount(registrationRequest);

  if (!result.ok) {
    return registrationErrorResponse(result.error, result.message, statusForRegistrationError(result.error));
  }

  return Response.json({
    ok: true,
    userId: result.userId,
    displayName: result.displayName,
    displayNameLocked: true,
  });
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function registrationErrorResponse(code: string, message: string, status: number): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

function statusForRegistrationError(error: string): number {
  switch (error) {
    case 'INVALID_REQUEST':
      return 400;
    case 'DISPLAY_NAME_TAKEN':
    case 'EMAIL_ALREADY_REGISTERED':
      return 409;
    default:
      return 500;
  }
}
