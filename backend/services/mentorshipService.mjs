import {
  assertOptionalString,
  assertRequiredString,
  assertUuid,
} from '../validation/validators.mjs';
import { executeService, requireAuthenticatedUser } from './supabaseClient.mjs';

export function createMentorshipRequest(supabase, { alumniUserId, subject, message }) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const cleanAlumniId = assertUuid(alumniUserId, 'alumniUserId');
    const cleanSubject = assertRequiredString(subject, 'subject', 3, 150);
    const cleanMessage = assertRequiredString(message, 'message', 10, 2000);

    const { data, error } = await supabase.rpc('create_mentorship_request', {
      p_alumni_user_id: cleanAlumniId,
      p_subject: cleanSubject,
      p_message: cleanMessage,
    });
    if (error) throw error;
    return data;
  });
}

export function getIncomingRequests(supabase) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const { data, error } = await supabase
      .from('mentorship_requests')
      .select('*')
      .eq('alumni_id', user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  });
}

export function getOutgoingRequests(supabase) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const { data, error } = await supabase
      .from('mentorship_requests')
      .select('*')
      .eq('student_id', user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  });
}

export function acceptMentorshipRequest(supabase, requestId, responseNote = null) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(requestId, 'requestId');
    const note = assertOptionalString(responseNote, 'responseNote', 1, 1000);

    const { data, error } = await supabase.rpc('respond_to_mentorship_request', {
      p_request_id: id,
      p_decision: 'accepted',
      p_response_note: note,
    });
    if (error) throw error;
    return data;
  });
}

export function rejectMentorshipRequest(supabase, requestId, responseNote = null) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(requestId, 'requestId');
    const note = assertOptionalString(responseNote, 'responseNote', 1, 1000);

    const { data, error } = await supabase.rpc('respond_to_mentorship_request', {
      p_request_id: id,
      p_decision: 'rejected',
      p_response_note: note,
    });
    if (error) throw error;
    return data;
  });
}

export function cancelMentorshipRequest(supabase, requestId, responseNote = null) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(requestId, 'requestId');
    const note = assertOptionalString(responseNote, 'responseNote', 1, 1000);

    const { data, error } = await supabase.rpc('respond_to_mentorship_request', {
      p_request_id: id,
      p_decision: 'cancelled',
      p_response_note: note,
    });
    if (error) throw error;
    return data;
  });
}

export function completeMentorship(supabase, requestId, responseNote = null) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(requestId, 'requestId');
    const note = assertOptionalString(responseNote, 'responseNote', 1, 1000);

    const { data, error } = await supabase.rpc('respond_to_mentorship_request', {
      p_request_id: id,
      p_decision: 'completed',
      p_response_note: note,
    });
    if (error) throw error;
    return data;
  });
}
