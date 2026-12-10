import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { handleCorsPreflight } from '../_shared/cors.ts';
import { AuthError, requireAdmin } from '../_shared/auth.ts';
import { isValidUuid, jsonError, jsonSuccess } from '../_shared/response.ts';

interface VerificationPayload {
  action?: 'list_pending' | 'verify';
  alumni_profile_id?: string;
  decision?: 'approved' | 'rejected';
  rejection_reason?: string;
  limit?: number;
  offset?: number;
}

serve(async (req: Request): Promise<Response> => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST' && req.method !== 'GET') {
    return jsonError('METHOD_NOT_ALLOWED', 'Only GET and POST requests are supported.', 405);
  }

  try {
    const ctx = await requireAdmin(req);

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 25), 1), 100);
      const offset = Math.max(Number(url.searchParams.get('offset') ?? 0), 0);

      const { data, error, count } = await ctx.userClient
        .from('alumni_profiles')
        .select(
          `
          id, user_id, registration_number, degree, graduation_year,
          current_company, job_title, industry, verification_status, created_at,
          profiles!alumni_profiles_user_id_fkey(full_name, email, city, country),
          departments(department_name, department_code)
          `,
          { count: 'exact' },
        )
        .eq('verification_status', 'pending')
        .order('created_at', { ascending: true })
        .range(offset, offset + limit - 1);

      if (error) return jsonError('QUERY_ERROR', error.message, 400);
      return jsonSuccess(data, 200, { count, limit, offset });
    }

    const body = (await req.json().catch(() => null)) as VerificationPayload | null;
    if (!body) {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    if (body.action === 'list_pending') {
      const limit = Math.min(Math.max(Number(body.limit ?? 25), 1), 100);
      const offset = Math.max(Number(body.offset ?? 0), 0);

      const { data, error, count } = await ctx.userClient
        .from('alumni_profiles')
        .select(
          `
          id, user_id, registration_number, degree, graduation_year,
          current_company, job_title, industry, verification_status, created_at,
          profiles!alumni_profiles_user_id_fkey(full_name, email, city, country),
          departments(department_name, department_code)
          `,
          { count: 'exact' },
        )
        .eq('verification_status', 'pending')
        .order('created_at', { ascending: true })
        .range(offset, offset + limit - 1);

      if (error) return jsonError('QUERY_ERROR', error.message, 400);
      return jsonSuccess(data, 200, { count, limit, offset });
    }

    if (!isValidUuid(body.alumni_profile_id)) {
      return jsonError('VALIDATION_ERROR', 'Valid alumni_profile_id UUID is required.', 400);
    }
    if (!body.decision || !['approved', 'rejected'].includes(body.decision)) {
      return jsonError('VALIDATION_ERROR', 'decision must be approved or rejected.', 400);
    }
    if (body.decision === 'rejected' && (!body.rejection_reason || body.rejection_reason.trim().length < 5)) {
      return jsonError(
        'VALIDATION_ERROR',
        'A rejection_reason of at least 5 characters is required when rejecting an alumni profile.',
        400,
      );
    }

    const { data, error } = await ctx.userClient.rpc('verify_alumni_application', {
      p_alumni_profile_id: body.alumni_profile_id,
      p_decision: body.decision,
      p_rejection_reason: body.rejection_reason ?? null,
    });

    if (error) {
      return jsonError('VERIFICATION_FAILED', error.message, 400);
    }

    return jsonSuccess({
      alumni_profile: data,
      verified_by: ctx.user.id,
      decision: body.decision,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonError(err.code, err.message, err.status);
    }
    console.error('alumni-verification unexpected error:', err);
    return jsonError('INTERNAL_ERROR', 'An unexpected server error occurred.', 500);
  }
});
