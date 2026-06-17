export type OnlineRepositoryMode = 'memory' | 'supabase' | 'auto';

export type SupabasePublicConfig = Readonly<{
  url: string;
  publishableKey: string;
}>;

export type SupabaseAdminConfig = SupabasePublicConfig &
  Readonly<{
    secretKey: string;
  }>;

export function getOnlineRepositoryMode(): OnlineRepositoryMode {
  const value = process.env.ONLINE_REPOSITORY_MODE ?? 'memory';

  if (value === 'memory' || value === 'supabase' || value === 'auto') {
    return value;
  }

  throw new Error('ONLINE_REPOSITORY_MODE must be "memory", "supabase", or "auto".');
}

export function hasSupabasePublicConfig(): boolean {
  return Boolean(readSupabaseUrl() && readSupabasePublishableKey());
}

export function hasSupabaseAdminConfig(): boolean {
  return Boolean(readSupabaseUrl() && readSupabasePublishableKey() && readSupabaseSecretKey());
}

export function shouldUseSupabaseRepository(): boolean {
  const mode = getOnlineRepositoryMode();

  if (mode === 'memory') {
    return false;
  }

  if (mode === 'supabase') {
    return true;
  }

  if (hasSupabaseAdminConfig()) {
    return true;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('ONLINE_REPOSITORY_MODE=auto requires Supabase configuration in production.');
  }

  return false;
}

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = readSupabaseUrl();
  const publishableKey = readSupabasePublishableKey();

  if (!url || !publishableKey) {
    throw new Error('Supabase public configuration is missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.');
  }

  return { url, publishableKey };
}

export function getSupabaseAdminConfig(): SupabaseAdminConfig {
  const publicConfig = getSupabasePublicConfig();
  const secretKey = readSupabaseSecretKey();

  if (!secretKey) {
    throw new Error('Supabase server configuration is missing. Set SUPABASE_SECRET_KEY.');
  }

  return { ...publicConfig, secretKey };
}

function readSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '';
}

function readSupabasePublishableKey(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
}

function readSupabaseSecretKey(): string {
  return process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
}
