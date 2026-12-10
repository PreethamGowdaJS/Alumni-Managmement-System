import {
  ALLOWED_ROLES,
  assertEnum,
  assertUuid,
  validateDepartmentInput,
} from '../validation/validators.mjs';
import { executeService, requireAuthenticatedUser } from './supabaseClient.mjs';

export function getDashboardStats(supabase) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const { data, error } = await supabase.rpc('get_admin_dashboard_stats');
    if (error) throw error;
    return data;
  });
}

export async function getTotalUsers(supabase) {
  const res = await getDashboardStats(supabase);
  return res.error ? res : { data: res.data.users, error: null };
}

export async function getTotalAlumni(supabase) {
  const res = await getDashboardStats(supabase);
  return res.error ? res : { data: res.data.alumni_verifications, error: null };
}

export function getPendingAlumniVerifications(supabase, { limit = 25, offset = 0 } = {}) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const safeLimit = Math.min(Math.max(Number(limit), 1), 100);
    const safeOffset = Math.max(Number(offset), 0);

    const { data, error, count } = await supabase
      .from('alumni_profiles')
      .select('*, profiles!alumni_profiles_user_id_fkey(full_name, email, city, country), departments(department_name, department_code)', {
        count: 'exact',
      })
      .eq('verification_status', 'pending')
      .order('created_at', { ascending: true })
      .range(safeOffset, safeOffset + safeLimit - 1);
    if (error) throw error;
    return { items: data, count };
  });
}

export async function getTotalEvents(supabase) {
  const res = await getDashboardStats(supabase);
  return res.error ? res : { data: res.data.events, error: null };
}

export function getEventRegistrationStatistics(supabase, eventId = null) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    if (eventId) assertUuid(eventId, 'eventId');
    const { data, error } = await supabase.rpc('get_event_statistics', { p_event_id: eventId });
    if (error) throw error;
    return data;
  });
}

export async function getTotalJobPostings(supabase) {
  const res = await getDashboardStats(supabase);
  return res.error ? res : { data: res.data.jobs, error: null };
}

export function getPendingJobApprovals(supabase, { limit = 25, offset = 0 } = {}) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const safeLimit = Math.min(Math.max(Number(limit), 1), 100);
    const safeOffset = Math.max(Number(offset), 0);

    const { data, error, count } = await supabase
      .from('job_posts')
      .select('*, profiles!job_posts_posted_by_fkey(full_name, email)', { count: 'exact' })
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .range(safeOffset, safeOffset + safeLimit - 1);
    if (error) throw error;
    return { items: data, count };
  });
}

export async function getMentorshipStatistics(supabase) {
  const res = await getDashboardStats(supabase);
  return res.error ? res : { data: res.data.mentorship, error: null };
}

export function manageUserRole(supabase, { targetUserId, newRole }) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const cleanTargetId = assertUuid(targetUserId, 'targetUserId');
    const cleanRole = assertEnum(newRole, ALLOWED_ROLES, 'newRole');

    const { data, error } = await supabase.rpc('assign_user_role', {
      p_target_user_id: cleanTargetId,
      p_new_role: cleanRole,
    });
    if (error) throw error;
    return data;
  });
}

export function getAuditLogs(supabase, { limit = 50, offset = 0, tableName = null } = {}) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const safeLimit = Math.min(Math.max(Number(limit), 1), 200);
    const safeOffset = Math.max(Number(offset), 0);

    let query = supabase
      .from('audit_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(safeOffset, safeOffset + safeLimit - 1);

    if (tableName) {
      query = query.eq('table_name', tableName);
    }

    const { data, error, count } = await query;
    if (error) throw error;
    return { items: data, count };
  });
}

export function listDepartments(supabase) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const { data, error } = await supabase
      .from('departments')
      .select('*')
      .order('department_name', { ascending: true });
    if (error) throw error;
    return data;
  });
}

export function createDepartment(supabase, payload) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const validated = validateDepartmentInput(payload);
    const { data, error } = await supabase.from('departments').insert(validated).select().single();
    if (error) throw error;
    return data;
  });
}

export function updateDepartment(supabase, departmentId, payload) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(departmentId, 'departmentId');
    const validated = validateDepartmentInput(payload);
    const { data, error } = await supabase
      .from('departments')
      .update(validated)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function deleteDepartment(supabase, departmentId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(departmentId, 'departmentId');
    const { error } = await supabase.from('departments').delete().eq('id', id);
    if (error) throw error;
    return { deleted: true, id };
  });
}
