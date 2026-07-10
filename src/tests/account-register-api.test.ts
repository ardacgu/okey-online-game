import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRegisterAccount = vi.hoisted(() => vi.fn());

vi.mock('@/account/server/account-registration-service', async () => {
  const actual = await vi.importActual<typeof import('@/account/server/account-registration-service')>(
    '@/account/server/account-registration-service',
  );

  return {
    ...actual,
    registerAccount: mockRegisterAccount,
  };
});

const registerRoute = await import('@/app/api/auth/register/route');

beforeEach(() => {
  vi.resetAllMocks();
  mockRegisterAccount.mockResolvedValue({ ok: true, userId: 'user-1', displayName: 'Arda123' });
});

describe('account register API', () => {
  it('rejects registration without a player name', async () => {
    const response = await registerRoute.POST(jsonRequest({ email: 'player@example.com', password: 'secret-value' }));

    expect(response.status).toBe(400);
    expect(mockRegisterAccount).not.toHaveBeenCalled();
  });

  it('rejects invalid player names before registration', async () => {
    const response = await registerRoute.POST(jsonRequest({ email: 'player@example.com', password: 'secret-value', displayName: 'Arda!' }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error.message).toBe('Registrierungsdaten sind ungültig.');
    expect(mockRegisterAccount).not.toHaveBeenCalled();
  });

  it('returns the duplicate-name message from the server registration path', async () => {
    mockRegisterAccount.mockResolvedValue({
      ok: false,
      error: 'DISPLAY_NAME_TAKEN',
      message: 'Dieser Name ist bereits vergeben.',
    });

    const response = await registerRoute.POST(jsonRequest({ email: 'player@example.com', password: 'secret-value', displayName: 'Arda' }));
    const data = await response.json();

    expect(response.status).toBe(409);
    expect(data.error.message).toBe('Dieser Name ist bereits vergeben.');
  });

  it('creates a locked profile name through the server registration path', async () => {
    const response = await registerRoute.POST(jsonRequest({ email: 'player@example.com', password: 'secret-value', displayName: 'Arda123' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      userId: 'user-1',
      displayName: 'Arda123',
      displayNameLocked: true,
    });
    expect(mockRegisterAccount).toHaveBeenCalledWith({
      email: 'player@example.com',
      password: 'secret-value',
      displayName: 'Arda123',
    });
  });
});

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
