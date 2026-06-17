'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/types/supabase';

export function canCreateBrowserSupabaseClient(): boolean {
  return Boolean(readBrowserSupabaseUrl() && readBrowserSupabasePublishableKey());
}

export function createBrowserSupabaseClient() {
  const url = readBrowserSupabaseUrl();
  const publishableKey = readBrowserSupabasePublishableKey();

  if (!url || !publishableKey) {
    throw new Error('Supabase public browser configuration is missing.');
  }

  return createBrowserClient<Database>(url, publishableKey);
}

function readBrowserSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
}

function readBrowserSupabasePublishableKey(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
}
