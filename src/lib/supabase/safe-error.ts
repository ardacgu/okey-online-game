export type SafeSupabaseErrorDetails = Readonly<{
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}>;

export function toSafeSupabaseErrorDetails(error: unknown): SafeSupabaseErrorDetails {
  if (!error || typeof error !== 'object') {
    return {};
  }

  const candidate = error as Record<string, unknown>;

  return {
    code: readSafeString(candidate.code),
    message: readSafeString(candidate.message),
    details: readSafeString(candidate.details),
    hint: readSafeString(candidate.hint),
  };
}

export function logSafeSupabaseError(label: string, error: unknown): SafeSupabaseErrorDetails {
  const safeError = toSafeSupabaseErrorDetails(error);

  if (process.env.NODE_ENV !== 'production') {
    console.error(label, safeError);
  }

  return safeError;
}

function readSafeString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}
