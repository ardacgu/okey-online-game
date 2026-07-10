export type LoginCredentials = Readonly<{
  email: string;
  password: string;
}>;

export type RegistrationCredentials = LoginCredentials &
  Readonly<{
    displayName: string;
  }>;

export function validateLoginCredentials(email: string, password: string): LoginCredentials {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Bitte gib eine gültige E-Mail-Adresse ein.');
  }

  if (!password) {
    throw new Error('Bitte gib dein Passwort ein.');
  }

  return { email: normalizedEmail, password };
}

export function validateRegistrationCredentials(email: string, password: string, displayName: string): RegistrationCredentials {
  const credentials = validateLoginCredentials(email, password);
  const normalizedDisplayName = validateDisplayName(displayName);

  if (password.length < 6) {
    throw new Error('Das Passwort muss mindestens sechs Zeichen lang sein.');
  }

  return { ...credentials, displayName: normalizedDisplayName };
}

export function validateDisplayName(displayName: string): string {
  const normalizedDisplayName = displayName.trim();
  const length = Array.from(normalizedDisplayName).length;

  if (length < 3 || length > 16) {
    throw new Error('Der Spielername muss 3 bis 16 Zeichen lang sein.');
  }

  if (!/^[\p{L}\p{N}]+$/u.test(normalizedDisplayName)) {
    throw new Error('Nur Buchstaben und Zahlen sind erlaubt.');
  }

  return normalizedDisplayName;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
