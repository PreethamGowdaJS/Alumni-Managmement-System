import { createClient } from '@supabase/supabase-js';
import { mapDatabaseError, ValidationError } from '../validation/validators.mjs';

/**
 * Creates a Supabase client configured from explicit parameters or Node env vars.
 * Browser callers pass VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY with
 * persistSession: true and autoRefreshToken: true.
 */
export function createSupabaseClient({
  url,
  anonKey,
  accessToken,
  persistSession = false,
  autoRefreshToken = false,
  detectSessionInUrl = false,
} = {}) {
  const env = typeof process !== 'undefined' && process?.env ? process.env : {};
  const supabaseUrl = url ?? env.SUPABASE_URL;
  const supabaseAnonKey = anonKey ?? env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new ValidationError(
      'Missing Supabase URL or publishable/anon key configuration.',
      'env',
      'CONFIG_ERROR',
    );
  }

  const options = {
    auth: {
      persistSession,
      autoRefreshToken,
      detectSessionInUrl,
    },
  };

  if (accessToken) {
    options.global = {
      headers: { Authorization: `Bearer ${accessToken}` },
    };
  }

  return createClient(supabaseUrl, supabaseAnonKey, options);
}

/**
 * Wraps service execution with standardized validation and database error mapping.
 */
export async function executeService(fn) {
  try {
    const data = await fn();
    return { data, error: null };
  } catch (err) {
    return { data: null, error: mapDatabaseError(err) };
  }
}

export async function requireAuthenticatedUser(supabase) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) {
    const authErr = new ValidationError('Authentication required.', 'auth', 'UNAUTHORIZED');
    authErr.status = 401;
    throw authErr;
  }
  return data.user;
}
