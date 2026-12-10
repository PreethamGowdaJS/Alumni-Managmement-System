import {
  assertOptionalString,
  assertRequiredString,
  assertSafeStoragePath,
  assertUuid,
  validateJobPostInput,
} from '../validation/validators.mjs';
import { executeService, requireAuthenticatedUser } from './supabaseClient.mjs';

export function createJobPosting(supabase, payload) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const validated = validateJobPostInput(payload);

    const { data, error } = await supabase
      .from('job_posts')
      .insert({
        ...validated,
        posted_by: user.id,
        status: 'pending',
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function getApprovedJobListings(supabase, { limit = 20, offset = 0 } = {}) {
  return searchJobs(supabase, { limit, offset });
}

export function searchJobs(
  supabase,
  {
    search = null,
    company = null,
    location = null,
    employmentType = null,
    limit = 20,
    offset = 0,
  } = {},
) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const { data, error } = await supabase.rpc('search_jobs', {
      p_search: search,
      p_company: company,
      p_location: location,
      p_employment_type: employmentType,
      p_limit: Math.min(Math.max(Number(limit), 1), 100),
      p_offset: Math.max(Number(offset), 0),
    });
    if (error) throw error;
    return data;
  });
}

export function approveJob(supabase, jobId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(jobId, 'jobId');
    const { data, error } = await supabase.rpc('moderate_job_post', {
      p_job_id: id,
      p_decision: 'approved',
      p_rejection_reason: null,
    });
    if (error) throw error;
    return data;
  });
}

export function rejectJob(supabase, jobId, rejectionReason) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(jobId, 'jobId');
    const reason = assertRequiredString(rejectionReason, 'rejection_reason', 5, 500);
    const { data, error } = await supabase.rpc('moderate_job_post', {
      p_job_id: id,
      p_decision: 'rejected',
      p_rejection_reason: reason,
    });
    if (error) throw error;
    return data;
  });
}

export function closeJob(supabase, jobId) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const id = assertUuid(jobId, 'jobId');
    const { data: roleRow } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    if (roleRow?.role === 'admin') {
      const { data, error } = await supabase.rpc('moderate_job_post', {
        p_job_id: id,
        p_decision: 'closed',
        p_rejection_reason: null,
      });
      if (error) throw error;
      return data;
    }

    const { data, error } = await supabase
      .from('job_posts')
      .update({ status: 'closed' })
      .eq('id', id)
      .eq('posted_by', user.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function submitJobApplication(supabase, { jobId, resumePath = null, coverLetter = null }) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const cleanJobId = assertUuid(jobId, 'jobId');
    const cleanResume = assertSafeStoragePath(resumePath, 'resume_path');
    const cleanCover = assertOptionalString(coverLetter, 'cover_letter', 1, 4000);

    const { data, error } = await supabase.rpc('submit_job_application', {
      p_job_id: cleanJobId,
      p_resume_path: cleanResume,
      p_cover_letter: cleanCover,
    });
    if (error) throw error;
    return data;
  });
}

export function getUserApplications(supabase) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const { data, error } = await supabase
      .from('job_applications')
      .select('*, job_posts(id, company_name, job_title, location, employment_type, status)')
      .eq('applicant_id', user.id)
      .order('applied_at', { ascending: false });
    if (error) throw error;
    return data;
  });
}
