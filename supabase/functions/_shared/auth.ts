import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

export type AppRole = 'student' | 'alumni' | 'admin';

export interface AuthContext {
  user: User;
  role: AppRole;
  userClient: SupabaseClient;
  adminClient: SupabaseClient;
}

export class AuthError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function authenticateRequest(req: Request): Promise<AuthContext> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    throw new AuthError('SERVER_MISCONFIGURED', 'Required Supabase environment variables are missing.', 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthError('UNAUTHORIZED', 'Missing or malformed Authorization header.', 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser();

  if (userError || !user) {
    throw new AuthError('UNAUTHORIZED', 'Invalid or expired authentication token.', 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: roleRow, error: roleError } = await adminClient
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .single();

  if (roleError || !roleRow) {
    throw new AuthError('FORBIDDEN', 'User role record not found.', 403);
  }

  return {
    user,
    role: roleRow.role as AppRole,
    userClient,
    adminClient,
  };
}

export async function requireAdmin(req: Request): Promise<AuthContext> {
  const ctx = await authenticateRequest(req);
  if (ctx.role !== 'admin') {
    throw new AuthError('FORBIDDEN', 'Administrator privileges are required for this operation.', 403);
  }
  return ctx;
}