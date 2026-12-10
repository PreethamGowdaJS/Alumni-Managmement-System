import { assertEnum, assertUuid, validateEventInput } from '../validation/validators.mjs';
import { executeService, requireAuthenticatedUser } from './supabaseClient.mjs';

export function createEvent(supabase, payload) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const validated = validateEventInput(payload);

    const { data, error } = await supabase
      .from('events')
      .insert({ ...validated, organizer_id: user.id })
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function getPublishedEvents(supabase, { upcomingOnly = false, limit = 20, offset = 0 } = {}) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const safeLimit = Math.min(Math.max(Number(limit), 1), 100);
    const safeOffset = Math.max(Number(offset), 0);

    let query = supabase
      .from('published_events_summary')
      .select('*', { count: 'exact' })
      .order('start_date', { ascending: true })
      .range(safeOffset, safeOffset + safeLimit - 1);

    if (upcomingOnly) {
      query = query.gte('end_date', new Date().toISOString());
    }

    const { data, error, count } = await query;
    if (error) throw error;
    return { items: data, count };
  });
}

export function getEventById(supabase, eventId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(eventId, 'eventId');
    const { data, error } = await supabase
      .from('published_events_summary')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  });
}

export function updateEvent(supabase, eventId, payload) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(eventId, 'eventId');
    const validated = validateEventInput(payload);
    const { data, error } = await supabase
      .from('events')
      .update(validated)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function deleteEvent(supabase, eventId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(eventId, 'eventId');
    const { error } = await supabase.from('events').delete().eq('id', id);
    if (error) throw error;
    return { deleted: true, id };
  });
}

export function registerForEvent(supabase, eventId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(eventId, 'eventId');
    const { data, error } = await supabase.rpc('register_for_event', { p_event_id: id });
    if (error) throw error;
    return data;
  });
}

export function cancelEventRegistration(supabase, eventId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(eventId, 'eventId');
    const { data, error } = await supabase.rpc('cancel_event_registration', { p_event_id: id });
    if (error) throw error;
    return data;
  });
}

export function getEventParticipants(supabase, eventId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(eventId, 'eventId');
    const { data, error } = await supabase.rpc('get_event_participants', { p_event_id: id });
    if (error) throw error;
    return data;
  });
}

export function trackAttendance(supabase, { eventId, userId, status = 'attended' }) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const cleanEventId = assertUuid(eventId, 'eventId');
    const cleanUserId = assertUuid(userId, 'userId');
    const cleanStatus = assertEnum(status, ['attended', 'no_show'], 'status');

    const { data, error } = await supabase.rpc('record_event_attendance', {
      p_event_id: cleanEventId,
      p_user_id: cleanUserId,
      p_status: cleanStatus,
    });
    if (error) throw error;
    return data;
  });
}
