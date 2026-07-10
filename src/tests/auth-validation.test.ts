import { describe, expect, it } from 'vitest';
import { validateLoginCredentials, validateRegistrationCredentials } from '@/lib/auth/validation';

describe('auth validation', () => {
  it('normalizes login email without changing the password', () => {
    expect(validateLoginCredentials('  PLAYER@Example.COM ', 'secret-value')).toEqual({
      email: 'player@example.com',
      password: 'secret-value',
    });
  });

  it('normalizes the fixed display name used by profiles', () => {
    expect(validateRegistrationCredentials('player@example.com', 'secret-value', '  Ada42  ')).toEqual({
      email: 'player@example.com',
      password: 'secret-value',
      displayName: 'Ada42',
    });
  });

  it('rejects malformed credentials before a request is sent', () => {
    expect(() => validateLoginCredentials('invalid', 'secret')).toThrow('gültige E-Mail-Adresse');
    expect(() => validateRegistrationCredentials('player@example.com', '12345', 'Ada')).toThrow('mindestens sechs Zeichen');
    expect(() => validateRegistrationCredentials('player@example.com', 'secret-value', 'A')).toThrow('3 bis 16 Zeichen');
    expect(() => validateRegistrationCredentials('player@example.com', 'secret-value', 'Ada Lovelace')).toThrow('Nur Buchstaben und Zahlen');
  });
});
