import { createClient } from '@supabase/supabase-js';
import { mapDatabaseError, ValidationError } from '../validation/validators.mjs';

/**
 * Creates an anon-scoped Supabase client configured from environment variables.
 * Optional accessToken attaches a user JWT so RLS enforces caller identity.
 */
export function createSupabaseClient({ url, anonKey, accessToken } = {}) {
  const supabaseUrl = url ?? process.env.SUPABASE_URL;
  const supabaseAnonKey = anonKey ?? process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new ValidationError(
      'Missing SUPABASE_URL or SUPABASE_ANON_KEY environment configuration.',
      'env',
      'CONFIG_ERROR',
    );
  }

  const options = {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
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
