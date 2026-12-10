import { createSupabaseClient } from '../../backend/services/supabaseClient.mjs';
import { mapDatabaseError } from '../../backend/validation/validators.mjs';

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

const supabaseUrl = (env.VITE_SUPABASE_URL ?? '').trim();
const supabasePublishableKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

const isPlaceholder = (val) =>
  !val ||
  val.includes('your-project-ref') ||
  val.includes('your-supabase-publishable');

export const isSupabaseConfigured =
  !isPlaceholder(supabaseUrl) &&
  !isPlaceholder(supabasePublishableKey) &&
  /^https?:\/\//i.test(supabaseUrl);

export const supabase = isSupabaseConfigured
  ? createSupabaseClient({
      url: supabaseUrl,
      anonKey: supabasePublishableKey,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    })
  : null;

export function getConfigWarning() {
  if (isSupabaseConfigured) return null;
  return (
    'Supabase is not configured. Copy .env.example to .env.local and set ' +
    'VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to connect to your project.'
  );
}

/**
 * Invokes a Supabase Edge Function using the authenticated browser session JWT.
 * Privileged administrative operations run server-side through Edge Functions.
 */
export async function invokeEdgeFunction(functionName, { method = 'POST', body = undefined } = {}) {
  if (!supabase) {
    return {
      data: null,
      error: { code: 'CONFIG_ERROR', message: getConfigWarning(), status: 500 },
    };
  }

  try {
    const { data, error } = await supabase.functions.invoke(functionName, {
      method,
      ...(body !== undefined ? { body } : {}),
    });

    if (error) {
      let message = error.message || 'Edge Function request failed.';
      let code = 'EDGE_FUNCTION_ERROR';
      if (error.context && typeof error.context.json === 'function') {
        try {
          const payload = await error.context.json();
          if (payload?.error?.message) message = payload.error.message;
          if (payload?.error?.code) code = payload.error.code;
        } catch {
          // keep default message if response body is not JSON
        }
      }
      return { data: null, error: { code, message, status: error.status ?? 400 } };
    }

    if (data && data.success === false && data.error) {
      return { data: null, error: data.error };
    }

    return { data: data?.data ?? data, error: null, meta: data?.meta };
  } catch (err) {
    return { data: null, error: mapDatabaseError(err) };
  }
}
