// De Supabase-client wordt pas geladen als iemand inlogt of al ingelogd is; anders kost hij niets.
import type { SupabaseClient } from '@supabase/supabase-js';
import { AUTH_STORAGE_KEY, SUPABASE_KEY, SUPABASE_URL } from './config';

let client: Promise<SupabaseClient> | undefined;

export function getClient(): Promise<SupabaseClient> {
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storageKey: AUTH_STORAGE_KEY, flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  }));
  return client;
}

/** Staat er een sessie in deze browser? (Zonder de bibliotheek te laden.) */
export function hasSession() {
  try {
    return !!localStorage.getItem(AUTH_STORAGE_KEY);
  } catch {
    return false;
  }
}

/** Alleen voor tests: een nagebootste client. */
export function useClientForTests(fake: unknown) {
  client = Promise.resolve(fake as SupabaseClient);
}
