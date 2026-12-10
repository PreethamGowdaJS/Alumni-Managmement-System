import { assertUuid, validateAnnouncementInput } from '../validation/validators.mjs';
import { executeService, requireAuthenticatedUser } from './supabaseClient.mjs';

export function createAnnouncement(supabase, payload) {
  return executeService(async () => {
    const user = await requireAuthenticatedUser(supabase);
    const validated = validateAnnouncementInput(payload);

    const { data, error } = await supabase
      .from('announcements')
      .insert({ ...validated, published_by: user.id })
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function publishAnnouncement(supabase, announcementId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(announcementId, 'announcementId');

    const { data, error } = await supabase
      .from('announcements')
      .update({
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function updateAnnouncement(supabase, announcementId, payload) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(announcementId, 'announcementId');
    const validated = validateAnnouncementInput(payload);

    const { data, error } = await supabase
      .from('announcements')
      .update(validated)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  });
}

export function deleteAnnouncement(supabase, announcementId) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const id = assertUuid(announcementId, 'announcementId');

    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) throw error;
    return { deleted: true, id };
  });
}

export function getActiveAnnouncements(supabase, { limit = 20, offset = 0 } = {}) {
  return executeService(async () => {
    await requireAuthenticatedUser(supabase);
    const safeLimit = Math.min(Math.max(Number(limit), 1), 100);
    const safeOffset = Math.max(Number(offset), 0);

    const { data, error, count } = await supabase
      .from('announcements')
      .select('id, title, content, announcement_type, published_at, expires_at, status, created_at', {
        count: 'exact',
      })
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .range(safeOffset, safeOffset + safeLimit - 1);
    if (error) throw error;
    return { items: data, count };
  });
}
