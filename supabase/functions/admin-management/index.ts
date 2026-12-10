import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { handleCorsPreflight } from '../_shared/cors.ts';
import { AuthError, requireAdmin } from '../_shared/auth.ts';
import { isValidUuid, jsonError, jsonSuccess } from '../_shared/response.ts';

type AdminAction =
  | 'dashboard_stats'
  | 'assign_role'
  | 'moderate_job'
  | 'close_expired_jobs'
  | 'list_audit_logs'
  | 'record_attendance';

interface AdminRequestBody {
  action?: AdminAction;
  target_user_id?: string;
  new_role?: 'student' | 'alumni' | 'admin';
  job_id?: string;
  decision?: 'approved' | 'rejected' | 'closed';
  rejection_reason?: string;
  event_id?: string;
  user_id?: string;
  attendance_status?: 'attended' | 'no_show';
  limit?: number;
  offset?: number;
}

serve(async (req: Request): Promise<Response> => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonError('METHOD_NOT_ALLOWED', 'Only POST requests are supported.', 405);
  }

  try {
    const ctx = await requireAdmin(req);
    const body = (await req.json().catch(() => null)) as AdminRequestBody | null;

    if (!body || !body.action) {
      return jsonError('VALIDATION_ERROR', 'Missing required field: action.', 400);
    }

    switch (body.action) {
      case 'dashboard_stats': {
        const { data, error } = await ctx.userClient.rpc('get_admin_dashboard_stats');
        if (error) return jsonError('RPC_ERROR', error.message, 400);
        return jsonSuccess(data);
      }

      case 'assign_role': {
        if (!isValidUuid(body.target_user_id)) {
          return jsonError('VALIDATION_ERROR', 'Valid target_user_id UUID is required.', 400);
        }
        if (!body.new_role || !['student', 'alumni', 'admin'].includes(body.new_role)) {
          return jsonError('VALIDATION_ERROR', 'new_role must be student, alumni, or admin.', 400);
        }

        const { data, error } = await ctx.userClient.rpc('assign_user_role', {
          p_target_user_id: body.target_user_id,
          p_new_role: body.new_role,
        });
        if (error) return jsonError('ROLE_UPDATE_FAILED', error.message, 400);
        return jsonSuccess(data);
      }

      case 'moderate_job': {
        if (!isValidUuid(body.job_id)) {
          return jsonError('VALIDATION_ERROR', 'Valid job_id UUID is required.', 400);
        }
        if (!body.decision || !['approved', 'rejected', 'closed'].includes(body.decision)) {
          return jsonError('VALIDATION_ERROR', 'decision must be approved, rejected, or closed.', 400);
        }
        if (body.decision === 'rejected' && (!body.rejection_reason || body.rejection_reason.trim().length < 5)) {
          return jsonError('VALIDATION_ERROR', 'rejection_reason (min 5 chars) is required when rejecting.', 400);
        }

        const { data, error } = await ctx.userClient.rpc('moderate_job_post', {
          p_job_id: body.job_id,
          p_decision: body.decision,
          p_rejection_reason: body.rejection_reason ?? null,
        });
        if (error) return jsonError('JOB_MODERATION_FAILED', error.message, 400);
        return jsonSuccess(data);
      }

      case 'close_expired_jobs': {
        const { data, error } = await ctx.userClient.rpc('close_expired_jobs');
        if (error) return jsonError('RPC_ERROR', error.message, 400);
        return jsonSuccess({ closed_count: data });
      }

      case 'record_attendance': {
        if (!isValidUuid(body.event_id) || !isValidUuid(body.user_id)) {
          return jsonError('VALIDATION_ERROR', 'Valid event_id and user_id UUIDs are required.', 400);
        }
        if (!body.attendance_status || !['attended', 'no_show'].includes(body.attendance_status)) {
          return jsonError('VALIDATION_ERROR', 'attendance_status must be attended or no_show.', 400);
        }

        const { data, error } = await ctx.userClient.rpc('record_event_attendance', {
          p_event_id: body.event_id,
          p_user_id: body.user_id,
          p_status: body.attendance_status,
        });
        if (error) return jsonError('ATTENDANCE_UPDATE_FAILED', error.message, 400);
        return jsonSuccess(data);
      }

      case 'list_audit_logs': {
        const limit = Math.min(Math.max(Number(body.limit ?? 50), 1), 200);
        const offset = Math.max(Number(body.offset ?? 0), 0);

        const { data, error, count } = await ctx.userClient
          .from('audit_logs')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (error) return jsonError('QUERY_ERROR', error.message, 400);
        return jsonSuccess(data, 200, { count, limit, offset });
      }

      default:
        return jsonError('INVALID_ACTION', `Unsupported admin action: ${String(body.action)}`, 400);
    }
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonError(err.code, err.message, err.status);
    }
    console.error('admin-management unexpected error:', err);
    return jsonError('INTERNAL_ERROR', 'An unexpected server error occurred.', 500);
  }
});
