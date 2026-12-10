import {
  assertRequiredString,
  assertUuid,
  validateAlumniSubmission,
} from '../validation/validators.mjs';
import { executeService, requireAuthenticatedUser } from './supabaseClient.mjs';

export function submitAlumniRegistration(supabase, payload) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const validated = validateAlumniSubmission(payload);

    const { data, error } = await supabase
      .from('alumni_profiles')
      .insert({
        user_id: user.id,
        ...validated,
        verification_status: 'pending',
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function getAlumniProfile(supabase, userId = null) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const targetUserId = userId ? assertUuid(userId, 'user_id') : user.id;

    if (targetUserId === user.id) {
      const { data, error } = await supabase
        .from('alumni_profiles')
        .select('*, departments(department_name, department_code)')
        .eq('user_id', targetUserId)
        .single();
      if (error) throw error;
      return data;
    }

    // For other users, query the privacy-safe directory view (omits email/phone/registration_number)
    const { data, error } = await supabase
      .from('approved_alumni_directory')
      .select('*')
      .eq('user_id', targetUserId)
      .single();
    if (error) throw error;
    return data;
  });
}

export function updateAlumniProfile(supabase, payload) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const validated = validateAlumniSubmission(payload);

    const { data, error } = await supabase
      .from('alumni_profiles')
      .update(validated)
      .eq('user_id', user.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function getApprovedAlumniDirectory(supabase, { limit = 20, offset = 0 } = {}) {
  return searchAlumni(supabase, { limit, offset });
}

export function searchAlumni(
  supabase,
  {
    search = null,
    departmentId = null,
    graduationYear = null,
    company = null,
    city = null,
    limit = 20,
    offset = 0,
  } = {},
) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    if (departmentId) assertUuid(departmentId, 'departmentId');

    const { data, error } = await supabase.rpc('search_alumni', {
      p_search: search,
      p_department_id: departmentId,
      p_graduation_year: graduationYear ? Number(graduationYear) : null,
      p_company: company,
      p_city: city,
      p_limit: Math.min(Math.max(Number(limit), 1), 100),
      p_offset: Math.max(Number(offset), 0),
    });
    if (error) throw error;
    return data;
  });
}

export function verifyAlumni(supabase, alumniProfileId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(alumniProfileId, 'alumniProfileId');
    const { data, error } = await supabase.rpc('verify_alumni_application', {
      p_alumni_profile_id: id,
      p_decision: 'approved',
      p_rejection_reason: null,
    });
    if (error) throw error;
    return data;
  });
}

export function rejectAlumniApplication(supabase, alumniProfileId, rejectionReason) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(alumniProfileId, 'alumniProfileId');
    const reason = assertRequiredString(rejectionReason, 'rejection_reason', 5, 500);
    const { data, error } = await supabase.rpc('verify_alumni_application', {
      p_alumni_profile_id: id,
      p_decision: 'rejected',
      p_rejection_reason: reason,
    });
    if (error) throw error;
    return data;
  });
}
